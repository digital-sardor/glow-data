begin;

do $$ begin
  if not exists (select from pg_roles where rolname = 'glow_admin') then
    create role glow_admin login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
end $$;
create schema if not exists admin;
create schema if not exists admin_crypto;
create extension if not exists pgcrypto with schema admin_crypto;
-- В Supabase pgcrypto уже установлен в другой схеме (extensions), и строка выше ничего не делает.
-- Тогда четыре нужные функции создаются в admin_crypto как тонкие обёртки над установленными.
do $$
declare home text;
begin
  select n.nspname into home from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto';
  if home is distinct from 'admin_crypto' then
    execute format('create or replace function admin_crypto.hmac(bytea, bytea, text) returns bytea language sql immutable strict set search_path = pg_catalog as %L',
      format('select %I.hmac($1, $2, $3)', home));
    execute format('create or replace function admin_crypto.crypt(text, text) returns text language sql stable strict set search_path = pg_catalog as %L',
      format('select %I.crypt($1, $2)', home));
    execute format('create or replace function admin_crypto.gen_salt(text, integer) returns text language sql volatile strict set search_path = pg_catalog as %L',
      format('select %I.gen_salt($1, $2)', home));
    execute format('create or replace function admin_crypto.gen_random_bytes(integer) returns bytea language sql volatile strict set search_path = pg_catalog as %L',
      format('select %I.gen_random_bytes($1)', home));
  end if;
end $$;
revoke all on schema admin, admin_crypto from public;
grant usage on schema admin to glow_admin;
alter default privileges in schema admin revoke execute on functions from public;

create table if not exists admin.owners (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email=lower(email) and length(email) between 3 and 254),
  password_hash text, setup_digest text unique, setup_until timestamptz,
  attempts int not null default 0, attempt_start timestamptz
);
create table if not exists admin.sessions (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  owner_id uuid not null references admin.owners on delete cascade,
  expires_at timestamptz not null
);
alter table admin.owners add column if not exists otp_secret bytea check(octet_length(otp_secret)=20);
alter table admin.owners add column if not exists otp_last_step bigint;
alter table admin.sessions add column if not exists public_id uuid not null default gen_random_uuid();
alter table admin.sessions add column if not exists started_at timestamptz not null default now();
create unique index if not exists admin_session_public_id on admin.sessions(public_id);

create table if not exists admin.journal (
  id bigint generated always as identity primary key,
  actor text not null, action text not null, target text, cabinet_id uuid,
  occurred_at timestamptz not null default clock_timestamp(), details jsonb not null default '{}'
);
create index if not exists admin_journal_cabinet on admin.journal(cabinet_id,occurred_at desc);
create or replace function admin.immutable() returns trigger language plpgsql as $$
begin raise exception 'Запись неизменяема' using errcode='55000'; end $$;
create or replace trigger journal_immutable before update or delete or truncate on admin.journal
  for each statement execute function admin.immutable();

-- A transaction-local session digest is set only by the owner's server entry point.
create or replace function admin.identity() returns text language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select o.email from admin.sessions s join admin.owners o on o.id=s.owner_id
  where s.digest=current_setting('admin.session_digest',true) and s.expires_at>statement_timestamp()
$$;
create or replace function admin.require_owner() returns text language plpgsql stable
set search_path=pg_catalog,pg_temp as $$
declare actor text:=admin.identity();
begin
  if actor is null then raise exception 'Требуется вход владельца' using errcode='42501'; end if;
  return actor;
end $$;

-- Only the local maintenance command may issue a setup link. Renewal invalidates older links.
create or replace function admin.issue_setup(address text, token_hash text) returns void language plpgsql
set search_path=pg_catalog,pg_temp as $$
begin
  insert into admin.owners(email,setup_digest,setup_until) values(lower(trim(address)),token_hash,now()+interval '30 minutes')
  on conflict(email) do update set setup_digest=excluded.setup_digest,setup_until=excluded.setup_until;
  insert into admin.journal(actor,action,target) values('local','owner.invite',lower(trim(address)));
end $$;
-- RFC 6238, SHA-1, 30 seconds, six digits. The accepted time step is consumed once.
create or replace function admin.otp_code(secret bytea, step bigint) returns text language plpgsql immutable
set search_path=pg_catalog,pg_temp as $$
declare value bytea:=admin_crypto.hmac(int8send(step),secret,'sha1'); pos int:=get_byte(value,19)&15;
begin
  return lpad(((((get_byte(value,pos)&127)<<24)+(get_byte(value,pos+1)<<16)
    +(get_byte(value,pos+2)<<8)+get_byte(value,pos+3)) % 1000000)::text,6,'0');
end $$;

create or replace function admin.otp_match(secret bytea, code text, last_step bigint) returns bigint language sql volatile
set search_path=pg_catalog,pg_temp as $$
  select max(step)
  from generate_series(floor(extract(epoch from clock_timestamp())/30)::bigint-1,
    floor(extract(epoch from clock_timestamp())/30)::bigint+1) step
  where code ~ '^[0-9]{6}$' and step>coalesce(last_step,-1) and admin.otp_code(secret,step)=code
$$;

create or replace function admin.setup(token_hash text, secret text, session_hash text, code text) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare account admin.owners; next_step bigint;
begin
  if secret is null or secret !~ '^[0-9a-f]{64}$' or token_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  select * into account from admin.owners where setup_digest=token_hash and setup_until>clock_timestamp() for update;
  if not found then return false; end if;
  if account.otp_secret is not null then
    if account.attempt_start is not null and account.attempt_start>now()-interval '15 minutes' and account.attempts>=5 then
      return false;
    end if;
    next_step:=admin.otp_match(account.otp_secret,code,account.otp_last_step);
    if next_step is null then
      if nullif(code,'') is not null then
        update admin.owners set attempts=case when account.attempt_start>now()-interval '15 minutes'
          then attempts+1 else 1 end,attempt_start=case when account.attempt_start>now()-interval '15 minutes'
          then attempt_start else now() end where id=account.id;
      end if;
      return false;
    end if;
  end if;
  update admin.owners set password_hash=admin_crypto.crypt(secret,admin_crypto.gen_salt('bf',12)),
    setup_digest=null,setup_until=null,attempts=0,attempt_start=null,otp_last_step=next_step where id=account.id;
  delete from admin.sessions where owner_id=account.id;
  insert into admin.sessions(digest,owner_id,expires_at) values(session_hash,account.id,now()+interval '12 hours');
  insert into admin.journal(actor,action,target) values(account.email,'owner.password',account.email);
  return true;
end $$;
create or replace function admin.setup(token_hash text, secret text, session_hash text) returns boolean
language sql security definer set search_path=pg_catalog,pg_temp as $$
  select admin.setup(token_hash,secret,session_hash,null)
$$;
create table if not exists admin.login_attempts (
  source text not null,
  address text not null,
  started_at timestamptz not null,
  attempts integer not null,
  primary key(source,address)
);
create index if not exists owner_attempt_age on admin.login_attempts(started_at);
create index if not exists owner_session_expiry on admin.sessions(expires_at);

create or replace function admin.count_login(source_key text, address_key text, max_count integer) returns boolean
language sql set search_path=pg_catalog,pg_temp as $$
  insert into admin.login_attempts as a(source,address,started_at,attempts)
    values(source_key,address_key,now(),1)
    on conflict(source,address) do update set
      attempts=case when a.started_at<=now()-make_interval(mins=>case source_key when ':email-password' then 60 else 15 end)
        then 1 else least(a.attempts+1,max_count+1) end,
      started_at=case when a.started_at<=now()-make_interval(mins=>case source_key when ':email-password' then 60 else 15 end)
        then now() else a.started_at end
    returning attempts<=max_count
$$;

create or replace function admin.sign_in(address text, secret text, session_hash text, code text, source_key text) returns text
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare account admin.owners; next_step bigint; normalized text := lower(trim(address));
begin
  delete from admin.login_attempts where started_at<now()-interval '7 days';
  delete from admin.sessions where expires_at<now()-interval '1 day';
  if not admin.count_login(source_key,'',25) then return 'limited'; end if;
  if not admin.count_login(source_key,normalized,5) then return 'limited'; end if;
  if not admin.count_login(':email-password',normalized,30) then return 'limited_account'; end if;
  select * into account from admin.owners where email=normalized for update;
  if not found or account.password_hash is null or secret !~ '^[0-9a-f]{64}$' then return 'invalid'; end if;
  if secret is null or admin_crypto.crypt(secret,account.password_hash) is distinct from account.password_hash then
    return 'invalid';
  end if;
  update admin.login_attempts set attempts=attempts-1
    where source=':email-password' and admin.login_attempts.address=normalized;
  if account.otp_secret is not null then
    if exists(select from admin.login_attempts
      where source=':email-otp' and admin.login_attempts.address=normalized
        and started_at>now()-interval '15 minutes' and attempts>=5) then
      return 'limited_otp';
    end if;
    if nullif(code,'') is null then
      -- Opening the code step need not consume a password failure.
      update admin.login_attempts set attempts=attempts-1
        where source=source_key and admin.login_attempts.address=normalized;
      return 'otp';
    end if;
    next_step:=admin.otp_match(account.otp_secret,code,account.otp_last_step);
    if next_step is null then
      perform admin.count_login(':email-otp',normalized,5);
      return 'otp_invalid';
    end if;
  end if;
  update admin.owners set otp_last_step=next_step where id=account.id;
  delete from admin.login_attempts where source=source_key and admin.login_attempts.address=normalized;
  delete from admin.sessions where owner_id=account.id and expires_at<=now();
  insert into admin.sessions(digest,owner_id,expires_at) values(session_hash,account.id,now()+interval '12 hours');
  insert into admin.journal(actor,action) values(account.email,'owner.login');
  return 'ok';
end $$;
create or replace function admin.sign_in(address text, secret text, session_hash text, code text) returns text
language sql security definer set search_path=pg_catalog,pg_temp as $$
  select admin.sign_in(address,secret,session_hash,code,'sql')
$$;
create or replace function admin.sign_in(address text, secret text, session_hash text) returns text
language sql security definer set search_path=pg_catalog,pg_temp as $$
  select admin.sign_in(address,secret,session_hash,null)
$$;
create or replace function admin.sign_out() returns void language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare actor text:=admin.require_owner();
begin
  delete from admin.sessions where digest=current_setting('admin.session_digest');
  insert into admin.journal(actor,action) values(actor,'owner.logout');
end $$;

create or replace function admin.configure_otp(password_digest text, new_secret text, code text) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare actor text:=admin.require_owner(); account admin.owners; proposed bytea; next_step bigint;
begin
  select * into strict account from admin.owners where email=actor for update;
  if account.attempt_start is null or account.attempt_start<=now()-interval '15 minutes' then
    account.attempts:=0;
    update admin.owners set attempts=0,attempt_start=now() where id=account.id;
  end if;
  if account.attempts>=5 then return false; end if;
  if password_digest is null or password_digest !~ '^[0-9a-f]{64}$' or
    admin_crypto.crypt(password_digest,account.password_hash) is distinct from account.password_hash
    or account.password_hash is null then
    update admin.owners set attempts=attempts+1 where id=account.id;
    return false;
  end if;
  if account.otp_secret is not null then
    if new_secret is not null then return false; end if;
    next_step:=admin.otp_match(account.otp_secret,code,account.otp_last_step);
  elsif new_secret ~ '^[0-9a-f]{40}$' then
    proposed:=decode(new_secret,'hex');
    next_step:=admin.otp_match(proposed,code,null);
  end if;
  if next_step is null then
    update admin.owners set attempts=attempts+1 where id=account.id;
    return false;
  end if;
  update admin.owners set otp_secret=proposed,otp_last_step=case when proposed is not null then next_step end,
    attempts=0,attempt_start=null where id=account.id;
  delete from admin.sessions where owner_id=account.id and digest<>current_setting('admin.session_digest');
  insert into admin.journal(actor,action,details) values(actor,'owner.otp',jsonb_build_object('enabled',proposed is not null));
  return true;
end $$;
grant execute on function admin.configure_otp(text,text,text),admin.sign_in(text,text,text,text,text),admin.sign_in(text,text,text,text),admin.setup(text,text,text,text) to glow_admin;

revoke all on all functions in schema admin from public;
grant execute on function admin.identity(),admin.setup(text,text,text),admin.sign_in(text,text,text),admin.sign_out() to glow_admin;

-- Old registrations did not record their date. Keep it unknown instead of ageing them all today.
alter table glow.cabinets add column if not exists registered_at timestamptz;
alter table glow.cabinets alter column registered_at set default now();
alter table glow.profiles add column if not exists named_at timestamptz;
create or replace function admin.profile_named() returns trigger language plpgsql as $$
begin
  if nullif(btrim(new.cabinet_title),'') is not null and new.named_at is null then
    if tg_op='INSERT' or nullif(btrim(old.cabinet_title),'') is null then new.named_at:=now(); end if;
  end if;
  return new;
end $$;
create or replace trigger admin_profile_named before insert or update of cabinet_title on glow.profiles
for each row execute function admin.profile_named();

create table if not exists admin.tariffs (
  tier text primary key check(tier in ('basic','pro')),
  price_sum bigint check(price_sum>=0), period_months int not null default 1 check(period_months between 1 and 24),
  trial_days int not null default 14 check(trial_days between 0 and 180)
);
insert into admin.tariffs(tier) values ('basic'),('pro') on conflict do nothing;
create table if not exists admin.subscriptions (
  cabinet_id uuid primary key references glow.cabinets on delete cascade, tier text not null references admin.tariffs,
  status text not null check(status in ('trial','active','overdue','cancelled')),
  paid_until date, trial_until date, agreed_price_sum bigint check(agreed_price_sum>=0),
  updated_at timestamptz not null default now()
);
create table if not exists admin.payments (
  id uuid primary key, cabinet_id uuid not null references glow.cabinets,
  amount_sum bigint not null, method text not null check(method in ('cash','transfer','payme','click')),
  paid_on date not null, reversal_of uuid unique references admin.payments,
  check((reversal_of is null and amount_sum>0) or (reversal_of is not null and amount_sum<0))
);
create index if not exists admin_payments_dates on admin.payments(paid_on,cabinet_id);
create or replace trigger payment_immutable before update or delete or truncate on admin.payments
  for each statement execute function admin.immutable();
create table if not exists admin.leads (
  id uuid primary key, name text not null check(length(btrim(name)) between 1 and 120),
  contact text not null check(length(btrim(contact)) between 1 and 200), source text not null default '',
  stage text not null default 'new' check(stage in ('new','demo','trial','paid','lost')),
  next_action text not null default '', due_on date, note text not null default '',
  cabinet_id uuid unique references glow.cabinets on delete set null, created_at timestamptz not null default now()
);
create table if not exists admin.invitations (
  id uuid primary key, code text not null unique default encode(admin_crypto.gen_random_bytes(18),'hex'),
  tier text not null references admin.tariffs, trial_days int not null check(trial_days between 0 and 180),
  lead_id uuid references admin.leads, created_at timestamptz not null default now(), valid_until date not null,
  used_by uuid unique references glow.cabinets, used_at timestamptz
);
create table if not exists admin.cabinet_notes (
  cabinet_id uuid primary key references glow.cabinets on delete cascade, note text not null default '',
  source text not null default '', contact text not null default '', next_action text not null default '', due_on date
);
create table if not exists admin.blocks (
  cabinet_id uuid primary key references glow.cabinets on delete cascade, blocked boolean not null
);
create table if not exists admin.news (
  id uuid primary key, title text not null check(length(btrim(title)) between 1 and 160),
  body text not null check(length(btrim(body)) between 1 and 5000), published boolean not null default false,
  published_at timestamptz, updated_at timestamptz not null default now()
);
create table if not exists admin.inbox_states (
  cabinet_id uuid not null, id uuid not null,
  status text not null check(status in ('new','working','resolved')), note text not null default '',
  primary key(cabinet_id,id), foreign key(cabinet_id,id) references glow.developer_feedback on delete cascade
);
create table if not exists admin.flags (
  id uuid primary key default gen_random_uuid(), cabinet_id uuid references glow.cabinets on delete cascade,
  feature text not null check(feature ~ '^[a-z][A-Za-z0-9]{0,60}$'),
  enabled boolean, tier text references admin.tariffs,
  unique nulls not distinct(cabinet_id,feature), check(enabled is not null or tier is not null)
);
create table if not exists admin.settings (
  id boolean primary key default true check(id),
  invite_only boolean not null default false, self_tier boolean not null default true,
  downgrade_expired boolean not null default false, announcement text not null default '' check(length(announcement)<=500)
);
alter table admin.settings add column if not exists show_internal boolean not null default false;
alter table admin.owners add column if not exists display_name text not null default 'Сардор'
  check(length(btrim(display_name)) between 1 and 80);
insert into admin.settings default values on conflict do nothing;
create table if not exists admin.saved_filters (
  id uuid primary key, owner_email text not null, name text not null check(length(btrim(name)) between 1 and 80),
  filters jsonb not null check(jsonb_typeof(filters)='object' and octet_length(filters::text)<=4000)
);
-- Гистограмма за 30 календарных дней. Никаких текстов, адресов и идентификаторов.
create table if not exists admin.runtime_counts (
  day date not null,
  operation text not null check(operation in ('navigation','list','search','more','filter','save','script','offline')),
  bucket integer not null check(bucket in (-1,0) or (bucket between 25 and 5000 and bucket%25=0)),
  hits bigint not null check(hits>0),
  primary key(day,operation,bucket)
);
revoke all on admin.runtime_counts from public,glow_app,glow_admin;
create or replace function glow.record_runtime(events jsonb) returns void language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare stamp date:=(now() at time zone 'Asia/Tashkent')::date;
begin
  if glow.current_cabinet() is null or jsonb_typeof(events)<>'array' or jsonb_array_length(events)>20 then return; end if;
  insert into admin.runtime_counts(day,operation,bucket,hits)
    select stamp,op,ms,count(*) from jsonb_to_recordset(events) as e(op text,ms int)
    group by op,ms order by op,ms
    on conflict(day,operation,bucket) do update set hits=admin.runtime_counts.hits+excluded.hits;
  delete from admin.runtime_counts where day<stamp-29;
end $$;
revoke all on function glow.record_runtime(jsonb) from public;
grant execute on function glow.record_runtime(jsonb) to glow_app;

create table if not exists admin.server_errors (
  id bigint generated always as identity primary key, occurred_at timestamptz not null default now(),
  area text not null check(area in ('cabinet','admin')), code text not null check(code in ('render','database','storage'))
);

-- Triggers capture each changed business row, including non-UI writes. Only already-public business
-- fields reach the journal; invitations, notes, messages, credentials and sessions are never copied.
alter table admin.settings add column if not exists service_name text not null default 'Glow Data' check(length(btrim(service_name)) between 1 and 120);
alter table admin.settings add column if not exists owner_contact text not null default '' check(length(owner_contact)<=250);
alter table admin.settings add column if not exists invoice_details text not null default '' check(length(invoice_details)<=3000);
alter table admin.leads add column if not exists loss_reason text not null default '' check(length(loss_reason)<=500);
alter table admin.leads add column if not exists due_time time;
alter table admin.cabinet_notes add column if not exists tag text not null default '' check(length(tag)<=80);
alter table admin.inbox_states add column if not exists tag text not null default '' check(length(tag)<=80);
alter table admin.tariffs add column if not exists annual_price_sum bigint check(annual_price_sum>=0);
alter table admin.subscriptions add column if not exists billing_months int check(billing_months between 1 and 24);
alter table admin.subscriptions add column if not exists cancelled_at timestamptz;
create or replace function admin.track_cancellation() returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if new.status='cancelled' then
    if tg_op='INSERT' then new.cancelled_at:=now();
    elsif old.status<>'cancelled' then new.cancelled_at:=now(); end if;
  else new.cancelled_at:=null;
  end if;
  return new;
end $$;
create or replace trigger admin_track_cancellation before insert or update of status on admin.subscriptions
for each row execute function admin.track_cancellation();

create table if not exists admin.month_goals (
  month date primary key check(extract(day from month)=1),
  cabinet_goal int not null check(cabinet_goal>=0), income_goal_sum bigint not null check(income_goal_sum>=0)
);
create table if not exists admin.task_states (
  owner_email text not null references admin.owners(email) on delete cascade,
  kind text not null check(kind in ('lead','cabinet','trial','overdue','message')),
  id uuid not null, source_day date not null, done boolean not null default false, snooze_until date,
  primary key(owner_email,kind,id,source_day)
);
create table if not exists admin.touches (
  id uuid primary key, cabinet_id uuid references glow.cabinets on delete cascade,
  lead_id uuid references admin.leads on delete cascade,
  medium text not null check(medium in ('telegram','whatsapp','call','email','other')),
  note text not null check(length(note) between 1 and 1000), created_at timestamptz not null default now(),
  check(num_nonnulls(cabinet_id,lead_id)=1)
);
create table if not exists admin.bulk_requests (
  id uuid primary key, request jsonb not null
);
create table if not exists admin.service_expenses (
  id uuid primary key, title text not null check(length(btrim(title)) between 1 and 160),
  category text not null check(category in ('hosting','ads','other')), incurred_on date not null,
  amount_sum bigint not null check(amount_sum>0)
);
create table if not exists admin.promotions (
  id uuid primary key, code text not null unique check(code ~ '^[A-Z0-9_-]{3,32}$'),
  discount int not null check(discount between 1 and 100), valid_until date not null, enabled boolean not null default true
);
create table if not exists admin.ideas (
  id uuid primary key, title text not null check(length(btrim(title)) between 1 and 200),
  status text not null check(status in ('new','next','doing','done','declined')),
  note text not null default '' check(length(note)<=1500),
  updated_at timestamptz not null default now()
);
create table if not exists admin.ops_observations (
  id boolean primary key default true check(id),
  deployed_at timestamptz, deployed_version text check(length(deployed_version)<=100),
  backup_at timestamptz, vercel_requests int check(vercel_requests>=0),
  vercel_transfer_mb bigint check(vercel_transfer_mb>=0), measured_on date
);
insert into admin.ops_observations default values on conflict do nothing;

create or replace function admin.audit_fields(row_data jsonb) returns jsonb
language sql immutable set search_path=pg_catalog,pg_temp as $$
  select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(row_data)
  where key in ('tier','status','blocked','stage','amount_sum','price_sum','agreed_price_sum','period_months','trial_days',
    'paid_until','trial_until','paid_on','method','feature','enabled','published','title','reversal_of',
    'due_on','invite_only','self_tier','downgrade_expired','show_internal','tag','billing_months',
    'annual_price_sum','loss_reason','due_time','category','incurred_on','discount','valid_until','medium','done',
    'snooze_until','cabinet_goal','income_goal_sum','month','service_name','deployed_at','deployed_version','backup_at',
    'vercel_requests','vercel_transfer_mb','measured_on','effective_mrr')
$$;
create or replace function admin.audit_change() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare r jsonb; prev jsonb; summary jsonb; actor text;
begin
  if tg_op='DELETE' then r:=to_jsonb(old); else r:=to_jsonb(new); end if;
  if tg_op='UPDATE' then prev:=to_jsonb(old); if prev=r then return null; end if; end if;
  if current_setting('admin.training_seed',true)='on' and session_user <> 'glow_admin' then return null; end if;
  actor:=coalesce(admin.identity(),session_user::text);
  if tg_table_name='subscriptions' and tg_op='INSERT' and admin.identity() is not null then
    select jsonb_build_object('tier',value) into prev from glow.cabinet_prefs
    where cabinet_id=(r->>'cabinet_id')::uuid and key='cabinet-tier';
  end if;
  summary:=jsonb_strip_nulls(jsonb_build_object('tier',r->'tier','previous_tier',prev->'tier',
    'status',r->'status','blocked',r->'blocked','stage',r->'stage','amount_sum',r->'amount_sum',
    'feature',r->'feature','enabled',r->'enabled','published',r->'published','reversal_of',r->'reversal_of'));
  if tg_table_name='subscriptions' and tg_op<>'DELETE' then
    r:=r||jsonb_build_object('effective_mrr',case when r->>'status'='active' then
      (select coalesce((r->>'agreed_price_sum')::numeric,t.price_sum)/coalesce((r->>'billing_months')::int,t.period_months)
        from admin.tariffs t where t.tier=r->>'tier') end);
  end if;
  summary:=summary || jsonb_build_object('before',admin.audit_fields(prev),
    'after',admin.audit_fields(case when tg_op='DELETE' then null else r end));
  insert into admin.journal(actor,action,target,cabinet_id,details)
    values(actor,tg_table_name||'.'||lower(tg_op),coalesce(r->>'id',r->>'cabinet_id',r->>'tier'),
      (r->>'cabinet_id')::uuid,summary);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['tariffs','subscriptions','payments','leads','invitations','cabinet_notes','blocks','news',
                            'inbox_states','flags','settings','saved_filters',
                            'month_goals','task_states','touches','service_expenses','promotions','ideas','ops_observations'] loop
    execute format('create or replace trigger admin_audit after insert or update or delete on admin.%I
                    for each row execute function admin.audit_change()',t);
  end loop;
end $$;

-- Parameter names are the table's English column names. Monetary ids are stable request ids.
create or replace function admin.change(op text, p jsonb) returns uuid language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare actor text:=admin.require_owner(); item uuid:=(p->>'id')::uuid; cab uuid:=(p->>'cabinet_id')::uuid;
  original admin.payments; posted admin.payments; result uuid; entry admin.payments;
  candidate uuid; coupon admin.promotions; charge bigint; duration int; until_date date;
  period_price bigint; discount_pct int; registered_on date;
begin
  if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>12000 then raise exception 'Неподходящие данные'; end if;
  case op
    when 'tariff' then
      update admin.tariffs set price_sum=(p->>'price_sum')::bigint,period_months=(p->>'period_months')::int,
        trial_days=(p->>'trial_days')::int,
        annual_price_sum=case when p ? 'annual_price_sum' then (p->>'annual_price_sum')::bigint else annual_price_sum end where tier=p->>'tier';
      if not found then raise exception 'Тариф не найден'; end if;
    when 'subscription' then
      perform from glow.cabinets where id=cab for update;
      if p ? 'revision' and (p->>'revision') is distinct from
        coalesce((select extract(epoch from updated_at)::text from admin.subscriptions where cabinet_id=cab),'none')
      then raise exception 'Подписка изменилась'; end if;
      if p->>'grant_access'='pro' then
        if exists(select from admin.blocks where cabinet_id=cab and blocked) then raise exception 'Кабинет недоступен'; end if;
        if coalesce(case p->>'status' when 'active' then (p->>'paid_until')::date
            when 'trial' then (p->>'trial_until')::date end,'-infinity'::date)<glow.business_date()
        then raise exception 'Укажите срок Pro'; end if;
      end if;
      insert into admin.subscriptions(cabinet_id,tier,status,paid_until,trial_until,agreed_price_sum,billing_months)
      values(cab,p->>'tier',p->>'status',(p->>'paid_until')::date,(p->>'trial_until')::date,
        (p->>'agreed_price_sum')::bigint,(p->>'billing_months')::int)
      on conflict(cabinet_id) do update set tier=excluded.tier,status=excluded.status,paid_until=excluded.paid_until,
        trial_until=excluded.trial_until,agreed_price_sum=case
          -- Older forms echoed the previous tariff's price even on a tier change.
          when excluded.tier<>admin.subscriptions.tier and not (p ? 'billing_months')
            and (p->>'price_tier') is distinct from excluded.tier
            and excluded.agreed_price_sum is not distinct from admin.subscriptions.agreed_price_sum then null
          when p ? 'agreed_price_sum' then excluded.agreed_price_sum
          when excluded.tier<>admin.subscriptions.tier then null else admin.subscriptions.agreed_price_sum end,
        billing_months=case when p ? 'billing_months' then excluded.billing_months
          when excluded.tier<>admin.subscriptions.tier or (p ? 'agreed_price_sum' and excluded.agreed_price_sum is null) then null
          else admin.subscriptions.billing_months end,updated_at=clock_timestamp();
    when 'payment','reverse_payment' then
      if item is null then raise exception 'Нужен идентификатор платежа'; end if;
      entry.id:=item; entry.paid_on:=coalesce((p->>'paid_on')::date,glow.business_date());
      if not isfinite(entry.paid_on) then raise exception 'Недопустимая дата оплаты'; end if;
      if entry.paid_on>glow.business_date() then raise exception 'Дата оплаты в будущем'; end if;
      if op='reverse_payment' then
        select pmt.* into original from admin.payments pmt join admin.visible_cabinets c on c.id=pmt.cabinet_id
        where pmt.id=(p->>'reversal_of')::uuid and pmt.reversal_of is null;
        if not found then raise exception 'Платёж недоступен'; end if;
        entry.cabinet_id:=original.cabinet_id; entry.method:=original.method;
        entry.reversal_of:=original.id; entry.amount_sum:=-original.amount_sum;
        if entry.paid_on<original.paid_on then raise exception 'Дата исправления раньше оплаты'; end if;
      else
        entry.cabinet_id:=cab; entry.amount_sum:=(p->>'amount_sum')::bigint; entry.method:=p->>'method';
        select (c.registered_at at time zone 'Asia/Tashkent')::date into registered_on
          from glow.cabinets c where c.id=cab and exists(select from admin.visible_cabinets where id=cab)
          for update;
        if not found then raise exception 'Кабинет недоступен'; end if;
        if not exists(select from admin.payments where id=item) then
          if entry.amount_sum is null or entry.amount_sum not between 1 and 1000000000 then
            raise exception 'Недопустимая сумма оплаты';
          end if;
          if entry.paid_on<registered_on then raise exception 'Дата оплаты раньше регистрации кабинета'; end if;
        end if;
      end if;
      insert into admin.payments select entry.* on conflict(id) do nothing;
      select * into strict posted from admin.payments where id=item;
      if posted is distinct from entry then raise exception 'Номер платежа уже использован'; end if;
    when 'payment_renew' then
      perform from glow.cabinets where id=cab for update;
      if not found or not exists(select from admin.visible_cabinets where id=cab) then
        raise exception 'Кабинет недоступен';
      end if;
      select * into posted from admin.payments where id=item;
      if posted.id is not null then
        if posted.cabinet_id is distinct from cab or posted.reversal_of is not null then
          raise exception 'Номер платежа уже использован';
        end if;
        if not exists(select from admin.bulk_requests where id=item and request=p) then
          raise exception 'Номер платежа уже использован';
        end if;
        return item;
      end if;
      if p ? 'revision' and (p->>'revision') is distinct from
        coalesce((select extract(epoch from updated_at)::text from admin.subscriptions where cabinet_id=cab),'none')
      then raise exception 'Подписка изменилась'; end if;
      until_date:=(p->>'paid_until')::date;
      if p ? 'apply_terms' then
        select case when p->>'apply_terms'='annual' then annual_price_sum else price_sum end,
          case when p->>'apply_terms'='annual' then 12 else period_months end
        into period_price,duration from admin.tariffs where tier=p->>'tier';
        if period_price is null or p->>'apply_terms' not in ('annual','standard') then raise exception 'Цена тарифа не задана'; end if;
        discount_pct:=coalesce((p->>'discount_pct')::int,0);
        if discount_pct not between 0 and 99 then raise exception 'Скидка должна быть от 0 до 99 процентов'; end if;
        if nullif(p->>'promo_code','') is not null then
          if discount_pct<>0 then raise exception 'Выберите скидку или промокод'; end if;
          select * into coupon from admin.promotions where code=upper(p->>'promo_code') and enabled and valid_until>=glow.business_date();
          if not found then raise exception 'Промокод не действует'; end if;
          discount_pct:=coupon.discount;
        end if;
        charge:=round(period_price::numeric*(100-discount_pct)/100);
        if charge<=0 then raise exception 'Бесплатный период оформляется в подписке'; end if;
        if (p->>'amount_sum')::bigint is distinct from charge then
          raise exception 'Сумма должна совпасть с ценой после скидки';
        end if;
        until_date:=(greatest(glow.business_date(),(select paid_until from admin.subscriptions where cabinet_id=cab))
          + make_interval(months=>duration))::date;
      end if;
      if until_date is null or until_date<glow.business_date() then raise exception 'Укажите новое окончание подписки'; end if;
      perform admin.change('payment',p);
      insert into admin.bulk_requests(id,request) values(item,p);
      if duration is not null then
        p:=p||jsonb_build_object('billing_months',duration,'agreed_price_sum',period_price);
      end if;
      perform admin.change('subscription',p||jsonb_build_object('status','active','paid_until',
        greatest(until_date,(select paid_until from admin.subscriptions where cabinet_id=cab))));
    when 'block' then
      perform from glow.cabinets where id=cab for update;
      insert into admin.blocks values(cab,(p->>'blocked')::boolean)
      on conflict(cabinet_id) do update set blocked=excluded.blocked;
      if (p->>'blocked')::boolean then
        delete from glow.sessions where account_id in(select id from glow.accounts where cabinet_id=cab);
      end if;
    when 'cabinet_note' then
      insert into admin.cabinet_notes(cabinet_id,note,source,contact,next_action,due_on) values(cab,coalesce(p->>'note',''),coalesce(p->>'source',''),
        coalesce(p->>'contact',''),coalesce(p->>'next_action',''),(p->>'due_on')::date)
      on conflict(cabinet_id) do update set note=excluded.note,source=excluded.source,contact=excluded.contact,
        next_action=excluded.next_action,due_on=excluded.due_on;
    when 'lead' then
      insert into admin.leads(id,name,contact,source,stage,next_action,due_on,note,loss_reason,due_time)
      values(item,p->>'name',p->>'contact',coalesce(p->>'source',''),p->>'stage',coalesce(p->>'next_action',''),
        (p->>'due_on')::date,coalesce(p->>'note',''),coalesce(p->>'loss_reason',''),(p->>'due_time')::time)
      on conflict(id) do update set name=excluded.name,contact=excluded.contact,source=excluded.source,
        stage=excluded.stage,next_action=excluded.next_action,due_on=excluded.due_on,note=excluded.note,
        loss_reason=case when p ? 'loss_reason' then excluded.loss_reason else admin.leads.loss_reason end,
        due_time=case when p ? 'due_time' then excluded.due_time else admin.leads.due_time end;
    when 'invitation' then
      insert into admin.invitations(id,tier,trial_days,lead_id,valid_until)
      values(item,p->>'tier',(p->>'trial_days')::int,(p->>'lead_id')::uuid,(p->>'valid_until')::date);
    when 'news' then
      insert into admin.news(id,title,body,published,published_at) values(item,p->>'title',p->>'body',
        (p->>'published')::boolean,case when (p->>'published')::boolean then now() end)
      on conflict(id) do update set title=excluded.title,body=excluded.body,published=excluded.published,
        published_at=case when excluded.published then coalesce(admin.news.published_at,now()) end,updated_at=now();
    when 'inbox' then
      insert into admin.inbox_states(cabinet_id,id,status,note,tag)
      values(cab,item,p->>'status',coalesce(p->>'note',''),coalesce(p->>'tag',''))
      on conflict(cabinet_id,id) do update set status=excluded.status,note=excluded.note,
        tag=case when p ? 'tag' then excluded.tag else admin.inbox_states.tag end;
    when 'flag' then
      if p->>'feature' in ('publicBooking','publicReview') and (p->>'enabled')::boolean then
        raise exception 'Для страниц без входа нужно отдельное решение';
      end if;
      if p->>'enabled' is null and p->>'tier' is null then
        delete from admin.flags where cabinet_id is not distinct from cab and feature=p->>'feature';
      else
        insert into admin.flags(cabinet_id,feature,enabled,tier) values(cab,p->>'feature',(p->>'enabled')::boolean,p->>'tier')
        on conflict(cabinet_id,feature) do update set enabled=excluded.enabled,tier=excluded.tier returning id into result;
      end if;
    when 'settings' then
      update admin.settings set service_name=coalesce(p->>'service_name',service_name),owner_contact=coalesce(p->>'owner_contact',owner_contact),
        invoice_details=coalesce(p->>'invoice_details',invoice_details),show_internal=coalesce((p->>'show_internal')::boolean,show_internal),
        invite_only=coalesce((p->>'invite_only')::boolean,invite_only),
        self_tier=coalesce((p->>'self_tier')::boolean,self_tier),
        downgrade_expired=coalesce((p->>'downgrade_expired')::boolean,downgrade_expired),
        announcement=coalesce(p->>'announcement',announcement);
    when 'filter' then
      insert into admin.saved_filters values(item,actor,p->>'name',p->'filters')
      on conflict(id) do update set name=excluded.name,filters=excluded.filters where admin.saved_filters.owner_email=actor;
      if not found then raise exception 'Набор не найден'; end if;
    when 'goal' then
      insert into admin.month_goals values(date_trunc('month',glow.business_date())::date,
        (p->>'cabinet_goal')::int,(p->>'income_goal_sum')::bigint)
      on conflict(month) do update set cabinet_goal=excluded.cabinet_goal,income_goal_sum=excluded.income_goal_sum;
    when 'grant_pro' then
      perform from glow.cabinets where id=cab for update;
      if p ? 'revision' and (p->>'revision') is distinct from
        coalesce((select extract(epoch from updated_at)::text from admin.subscriptions where cabinet_id=cab),'none')
      then raise exception 'Подписка изменилась'; end if;
      if not found or not exists(select from admin.visible_cabinets where id=cab)
        or exists(select from admin.blocks where cabinet_id=cab and blocked) then raise exception 'Кабинет недоступен'; end if;
      if not exists(select from admin.subscriptions where cabinet_id=cab) then
        insert into admin.subscriptions(cabinet_id,tier,status,trial_until)
          select cab,'pro','trial',glow.business_date()+trial_days from admin.tariffs where tier='pro';
      else
        if exists(select 1 from admin.subscriptions where cabinet_id=cab and
          (status not in ('active','trial') or case when status='trial' then trial_until else paid_until end < glow.business_date()
           or case when status='trial' then trial_until else paid_until end is null)) then
          raise exception 'Укажите срок Pro';
        end if;
        update admin.subscriptions set tier='pro', agreed_price_sum=null,billing_months=null,updated_at=clock_timestamp()
          where cabinet_id=cab and tier<>'pro';
      end if;
    when 'task' then
      insert into admin.task_states(owner_email,kind,id,source_day,done,snooze_until)
        values(actor,p->>'kind',item,(p->>'source_day')::date,coalesce((p->>'done')::boolean,false),
          case when (p->>'done')::boolean is false then glow.business_date()+1 end)
      on conflict(owner_email,kind,id,source_day) do update set done=excluded.done,snooze_until=excluded.snooze_until;
    when 'touch' then
      insert into admin.touches(id,cabinet_id,lead_id,medium,note)
        values(item,cab,(p->>'lead_id')::uuid,p->>'medium',p->>'note') on conflict(id) do nothing;
    when 'bulk_trial','bulk_tag' then
      if jsonb_typeof(p->'ids') is distinct from 'array' or jsonb_array_length(p->'ids') not between 1 and 100 then
        raise exception 'Выберите от одного до ста кабинетов';
      end if;
      insert into admin.bulk_requests values(item,p) on conflict(id) do nothing;
      if not found then
        if not exists(select from admin.bulk_requests where id=item and request=p) then raise exception 'Номер уже использован'; end if;
        return item;
      end if;
      for candidate in select distinct value::uuid from jsonb_array_elements_text(p->'ids') order by 1 loop
        if not exists(select from admin.visible_cabinets where id=candidate) then raise exception 'Кабинет не найден'; end if;
        if op='bulk_trial' then
          update admin.subscriptions set trial_until=greatest(trial_until,glow.business_date())+7,updated_at=now()
            where cabinet_id=candidate and status='trial' and not exists(select from admin.blocks where cabinet_id=candidate and blocked);
          if not found then raise exception 'Список для продления изменился'; end if;
        else
          insert into admin.cabinet_notes(cabinet_id,tag) values(candidate,coalesce(p->>'tag',''))
          on conflict(cabinet_id) do update set tag=excluded.tag;
        end if;
      end loop;
    when 'lead_import' then
      if jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') not between 1 and 40 then
        raise exception 'Добавьте до 40 лидов';
      end if;
      insert into admin.bulk_requests values(item,p) on conflict(id) do nothing;
      if not found then
        if not exists(select from admin.bulk_requests where id=item and request=p) then raise exception 'Номер уже использован'; end if;
        return item;
      end if;
      insert into admin.leads(id,name,contact,source)
        select gen_random_uuid(),btrim(row->>'name'),btrim(row->>'contact'),coalesce(btrim(row->>'source'),'')
        from jsonb_array_elements(p->'rows') row;
    when 'expense' then
      if (p->>'incurred_on')::date>glow.business_date() then raise exception 'Дата расхода в будущем'; end if;
      insert into admin.service_expenses values(item,p->>'title',p->>'category',(p->>'incurred_on')::date,
        (p->>'amount_sum')::bigint) on conflict(id) do nothing;
    when 'promotion' then
      insert into admin.promotions values(item,upper(p->>'code'),(p->>'discount')::int,(p->>'valid_until')::date,
        (p->>'enabled')::boolean) on conflict(id) do update set discount=excluded.discount,valid_until=excluded.valid_until,enabled=excluded.enabled;
    when 'idea' then
      insert into admin.ideas(id,title,status,note) values(item,p->>'title',p->>'status',coalesce(p->>'note',''))
      on conflict(id) do update set title=excluded.title,status=excluded.status,note=excluded.note,updated_at=now();
    when 'ops_observation' then
      update admin.ops_observations set deployed_at=(p->>'deployed_at')::timestamp at time zone 'Asia/Tashkent',deployed_version=p->>'deployed_version',
        backup_at=(p->>'backup_at')::timestamp at time zone 'Asia/Tashkent',vercel_requests=(p->>'vercel_requests')::int,
        vercel_transfer_mb=(p->>'vercel_transfer_mb')::bigint,measured_on=(p->>'measured_on')::date;
    when 'sessions_end' then
      perform from admin.owners where email=actor for update;
      delete from admin.sessions where owner_id=(select id from admin.owners where email=actor)
        and (item is null or public_id=item);
      insert into admin.journal(actor,action,target) values(actor,'owner.sessions_end',item::text);
    when 'owner_profile' then
      update admin.owners set display_name=p->>'display_name' where email=actor;
      insert into admin.journal(actor,action) values(actor,'owner.profile');

    when 'remove_filter' then delete from admin.saved_filters where id=item and owner_email=actor;
    else raise exception 'Неизвестное действие';
  end case;
  return coalesce(result,item,cab);
end $$;
revoke all on all functions in schema admin from public;
grant execute on function admin.change(text,jsonb) to glow_admin;

-- Private projections. Sessions record their issue time implicitly (seven-day lifetime).
alter table glow.cabinets add column if not exists panel_kind text not null default 'customer'
  check(panel_kind in ('customer','internal','training'));

-- Test helpers and old fixtures share reserved fictional address patterns.
create or replace function admin.fixture_kind(address text) returns text language sql immutable
set search_path=pg_catalog,pg_temp as $$
  select case when address like '%@aa-demo.example.test' then 'training'
    when address ~ '^(test-|ab-|aa-|[dg]-empty-|t2-|t3-sveta-|day-u-|perf-|control[.@-])' and address like '%@example.test'
    then 'internal' else 'customer' end
$$;
update glow.cabinets c set panel_kind=admin.fixture_kind(a.email)
from glow.accounts a where a.cabinet_id=c.id and c.panel_kind='customer' and admin.fixture_kind(a.email)<>'customer';
create or replace function admin.mark_fixture() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
begin
  update glow.cabinets set panel_kind=admin.fixture_kind(new.email)
  where id=new.cabinet_id and panel_kind='customer' and admin.fixture_kind(new.email)<>'customer';
  return null;
end $$;
create or replace trigger admin_mark_fixture after insert on glow.accounts
for each row execute function admin.mark_fixture();

create or replace view admin.visible_cabinets as
select c.* from glow.cabinets c cross join admin.settings s
where c.panel_kind<>'internal' or s.show_internal;

create or replace function admin.owner_name() returns text language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select display_name from admin.owners where email=admin.require_owner()
$$;
grant execute on function admin.owner_name() to glow_admin;

create or replace view admin.activity_days as
select cabinet_id, day from (
  select cabinet_id,created_on as day from glow.clients
  union all select cabinet_id,visited_on from glow.visits
  union all select cabinet_id,(created_at at time zone 'Asia/Tashkent')::date from glow.appointments
  union all select cabinet_id,(uploaded_at at time zone 'Asia/Tashkent')::date from glow.photos
  union all select cabinet_id,(submitted_at at time zone 'Asia/Tashkent')::date from glow.developer_feedback
  union all select a.cabinet_id,((s.expires_at-interval '7 days') at time zone 'Asia/Tashkent')::date
    from glow.sessions s join glow.accounts a on a.id=s.account_id
) d where cabinet_id in(select id from admin.visible_cabinets) and day<=glow.business_date() group by cabinet_id,day;

-- The cabinet and the owner see the same effective tier, including the explicit expiry policy.
create or replace function admin.effective_tier(tier text,status text,paid date,trial date,downgrade boolean,legacy text)
returns text language sql stable set search_path=pg_catalog,pg_temp as $$
  select case when status='cancelled' and coalesce(paid,trial,'-infinity'::date)<glow.business_date() then 'basic'
    when downgrade and (status='overdue' or status='trial' and trial<glow.business_date()
    or status='active' and paid<glow.business_date()) then 'basic'
    else coalesce(tier,case when legacy='basic' then 'basic' else 'pro' end) end
$$;

create or replace view admin.directory as
with clients as (
  select cabinet_id,count(*) clients,min(created_on) first_client from glow.clients group by cabinet_id
), visits as (
  select cabinet_id,count(*) visits,min(visited_on) first_visit,
    count(*) filter(where visited_on between glow.business_date()-29 and glow.business_date()) visits_30d
  from glow.visits group by cabinet_id
), photos as (
  select cabinet_id,count(*) photos,coalesce(sum(byte_size),0) storage_bytes from glow.photos
  where uploaded_at is not null group by cabinet_id
), activity as (
  select d.cabinet_id,max(day) last_active,min(day) filter(where day between
    (c.registered_at at time zone 'Asia/Tashkent')::date+7 and (c.registered_at at time zone 'Asia/Tashkent')::date+13) second_week
  from admin.activity_days d join glow.cabinets c on c.id=d.cabinet_id group by d.cabinet_id
)
select c.id cabinet_id,a.email,p.owner_name,p.cabinet_title,c.registered_at,p.named_at,x.last_active,
  cl.first_client,v.first_visit,x.second_week,coalesce(cl.clients,0) clients,coalesce(v.visits,0) visits,
  coalesce(v.visits_30d,0) visits_30d,coalesce(ph.photos,0) photos,coalesce(ph.storage_bytes,0) storage_bytes,
  admin.effective_tier(s.tier,s.status,s.paid_until,s.trial_until,st.downgrade_expired,pref.value) tier,
  case when s.status='active' and s.paid_until<glow.business_date()
    then 'overdue' else coalesce(s.status,'none') end status,
  s.paid_until,s.trial_until,coalesce(s.agreed_price_sum,t.price_sum) price_sum,coalesce(s.billing_months,t.period_months) period_months,
  coalesce(b.blocked,false) blocked,n.note,n.contact,n.next_action,n.due_on,coalesce(nullif(n.source,''),l.source) source,
  case when x.last_active>=glow.business_date()-6 then 'active' when x.last_active is null then 'new'
    when x.last_active<glow.business_date()-29 then 'silent' else 'at_risk' end health,
  s.agreed_price_sum,coalesce(s.tier,case when pref.value='basic' then 'basic' else 'pro' end) assigned_tier,c.panel_kind,coalesce(n.tag,'') tag,
  coalesce(extract(epoch from s.updated_at)::text,'none') as revision
from admin.visible_cabinets c join glow.accounts a on a.cabinet_id=c.id left join glow.profiles p on p.cabinet_id=c.id
left join clients cl on cl.cabinet_id=c.id left join visits v on v.cabinet_id=c.id left join photos ph on ph.cabinet_id=c.id
left join activity x on x.cabinet_id=c.id left join admin.subscriptions s on s.cabinet_id=c.id
left join glow.cabinet_prefs pref on pref.cabinet_id=c.id and pref.key='cabinet-tier'
left join admin.tariffs t on t.tier=s.tier left join admin.blocks b on b.cabinet_id=c.id
left join admin.cabinet_notes n on n.cabinet_id=c.id left join admin.leads l on l.cabinet_id=c.id cross join admin.settings st;

create or replace view admin.inbox as
select f.cabinet_id,f.id,f.body,f.submitted_at,coalesce(i.status,'new') status,coalesce(i.note,'') note,coalesce(i.tag,'') tag
from glow.developer_feedback f left join admin.inbox_states i using(cabinet_id,id)
where f.cabinet_id in(select id from admin.visible_cabinets);

-- Each measurable signal represents a dated, saved business operation. No page-view telemetry.
create or replace view admin.feature_signals as
select distinct feature,cabinet_id from (
  select 'healthForm' feature,cabinet_id,reviewed_on as day from glow.medical_health
  union all select 'procedurePassport',m.cabinet_id,v.visited_on from glow.medical_passport_entries m join glow.visits v on v.id=m.visit_id
  union all select 'growthTools',cabinet_id,(submitted_at at time zone 'Asia/Tashkent')::date from glow.developer_feedback
  union all select 'services',cabinet_id,(created_at at time zone 'Asia/Tashkent')::date from glow.appointments where service_id is not null
  union all select 'schedule',cabinet_id,(created_at at time zone 'Asia/Tashkent')::date from glow.appointments
  union all select 'faceMap',m.cabinet_id,a.scheduled_on from glow.medical_face_maps m
    join glow.appointments a on a.cabinet_id=m.cabinet_id and a.id=m.appointment_id
  union all select 'plannedPrices',cabinet_id,effective_on from glow.service_prices
  union all select 'incomeGoal',cabinet_id,greatest(month,glow.business_date()-29) from glow.profit_goals
    where (month+interval '1 month' - interval '1 day')::date>=glow.business_date()-29
  union all select 'stockMovements',cabinet_id,recorded_on from glow.stock_movements
  union all select 'stock2',cabinet_id,recorded_on from glow.stock_movements where in_thousandths
  union all select 'openVials',cabinet_id,opened_on from glow.stock2_vials
  union all select 'inventory',cabinet_id,recorded_on from glow.stock2_counts
  union all select 'batchReactions',cabinet_id,observed_on from glow.stock2_reactions
  union all select 'waitlist',cabinet_id,(added_at at time zone 'Asia/Tashkent')::date from glow.schedule_waitlist
  union all select 'courseBooking',cabinet_id,(created_at at time zone 'Asia/Tashkent')::date from glow.schedule_courses
  union all select 'calendar',cabinet_id,(created_at at time zone 'Asia/Tashkent')::date from glow.schedule_calendar_tokens
  union all select 'visitNotes',cabinet_id,visited_on from glow.visits where nullif(notes,'') is not null
  union all select 'discounts',cabinet_id,recorded_on from glow.charges where discount_sum>0
  union all select 'protocols',r.cabinet_id,v.visited_on from glow.service_protocol_results r join glow.visits v on v.id=r.visit_id
  union all select 'courses',r.cabinet_id,p.recorded_on from glow.service_courses r join glow.payments p on p.id=r.payment_id
  union all select 'retention',cabinet_id,(sent_at at time zone 'Asia/Tashkent')::date from glow.retention_touches
  union all select 'campaigns',cabinet_id,created_on from glow.retention_campaigns
  union all select 'expenses',cabinet_id,recorded_on from glow.expenses
  union all select 'cashCheck',cabinet_id,checked_on from glow.cash_checks
  union all select 'paymentPromises',r.cabinet_id,p.recorded_on from glow.due_receipts r join glow.payments p on p.id=r.payment_id
  union all select 'usdPurchases',cabinet_id,purchased_on from glow.usd_purchases
  union all select 'bookingDeposits',r.cabinet_id,p.recorded_on from glow.booking_deposits r join glow.payments p on p.id=r.payment_id
) e where cabinet_id in(select id from admin.visible_cabinets) and day between glow.business_date()-29 and glow.business_date();
create or replace view admin.feature_counts as
select key feature,count(s.cabinet_id) cabinets from unnest(array['healthForm','procedurePassport','growthTools',
 'stockMovements','stock2','openVials','inventory','batchReactions','waitlist','courseBooking','calendar','visitNotes',
 'services','schedule','faceMap','plannedPrices','incomeGoal','discounts','protocols','courses','retention','campaigns','expenses','cashCheck','paymentPromises','usdPurchases','bookingDeposits']) key
left join admin.feature_signals s on s.feature=key group by key;

create or replace function admin.weekly(cab uuid) returns jsonb language sql stable
set search_path=pg_catalog,pg_temp as $$
with weeks as (
 select (date_trunc('week',glow.business_date())::date-7*i)::date as week from generate_series(0,25)i
), registrations as (
 select date_trunc('week',registered_at at time zone 'Asia/Tashkent')::date as week,count(*) registered
 from admin.visible_cabinets where cab is null or id=cab group by 1
), active as (
 select date_trunc('week',day)::date as week,count(distinct cabinet_id) active from admin.activity_days
 where cab is null or cabinet_id=cab group by 1
), visits as (
 select date_trunc('week',visited_on)::date as week,count(*) visits from glow.visits where cabinet_id in(select id from admin.visible_cabinets) and (cab is null or cabinet_id=cab) group by 1
) select jsonb_agg(to_jsonb(t) order by week) from
 (select w.week,coalesce(r.registered,0) registrations,coalesce(a.active,0) active,coalesce(v.visits,0) visits
 from weeks w left join registrations r using(week) left join active a using(week) left join visits v using(week)) t
$$;
create or replace function admin.cohorts() returns jsonb language sql stable
set search_path=pg_catalog,pg_temp as $$
with members as (
 select id,(registered_at at time zone 'Asia/Tashkent')::date registered,
 date_trunc('week',registered_at at time zone 'Asia/Tashkent')::date cohort from admin.visible_cabinets where registered_at is not null
), sizes as (select cohort,count(*) size from members group by cohort),
retained as (
 select m.cohort,(d.day-m.registered)/7 age,count(distinct m.id) active
 from members m join admin.activity_days d on d.cabinet_id=m.id and d.day>=m.registered group by 1,2
)
select coalesce(jsonb_agg(to_jsonb(t) order by cohort,age),'[]') from (
 select s.cohort,s.size,i age,coalesce(r.active,0) active,
   s.cohort+6+7*i+6>glow.business_date() incomplete
 from sizes s cross join generate_series(0,25)i left join retained r on r.cohort=s.cohort and r.age=i
 where s.cohort+7*i<=glow.business_date() and s.cohort>=date_trunc('week',glow.business_date())::date-175
) t
$$;
create or replace function admin.income() returns jsonb language sql stable set search_path=pg_catalog,pg_temp as $$
with months as (
 select (date_trunc('month',glow.business_date())-make_interval(months=>i))::date as month from generate_series(0,11)i
), totals as (
 select date_trunc('month',paid_on)::date as month,sum(amount_sum) income_sum from admin.payments where cabinet_id in(select id from admin.visible_cabinets) group by 1
) select jsonb_agg(to_jsonb(t) order by month) from (
 select m.month,coalesce(t.income_sum,0) income_sum from months m left join totals t using(month)) t
$$;

create or replace function admin.service_churn() returns jsonb language sql stable
set search_path=pg_catalog,pg_temp as $$
with bounds as (
  select date_trunc('month',glow.business_date())::date as month
), terms as (
  select s.status,(s.cancelled_at at time zone 'Asia/Tashkent')::date changed,
    (select min(p.paid_on) from admin.payments p where p.cabinet_id=s.cabinet_id and p.reversal_of is null
      and not exists(select from admin.payments r where r.reversal_of=p.id)) started
  from admin.subscriptions s join admin.visible_cabinets c on c.id=s.cabinet_id
)
select jsonb_build_object('cancelled',count(*) filter(where status='cancelled' and changed>=month and started<month),
  'base',count(*) filter(where started<month and (status<>'cancelled' or changed>=month)),
  'lifetime_days',round(avg(changed-started) filter(where status='cancelled' and changed>=started)))
from terms cross join bounds
$$;

-- No dynamic SQL, SQL expression, arbitrary date range or client identifier enters the reporting API.
create or replace function admin.report(section text, cab uuid default null) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp set jit=off as $$
declare actor text:=admin.require_owner(); result jsonb; today date:=glow.business_date();
begin
  case section
  when 'overview' then
    with directory as materialized (select * from admin.directory),
    last_terms as (
      select distinct on (j.cabinet_id) j.cabinet_id,j.details->'after' changes
      from admin.journal j join directory d using (cabinet_id) where j.action like 'subscriptions.%'
        and (j.occurred_at at time zone 'Asia/Tashkent')::date < date_trunc('month',today)::date
      order by j.cabinet_id,j.id desc
    ), metrics as (
      select count(*) cabinets,count(*) filter(where last_active>=today-6) active_7d,
        count(*) filter(where last_active>=today-29) active_30d,
        (select count(distinct cabinet_id) from admin.activity_days where day between today-13 and today-7) previous_active_7d,
        count(*) filter(where (registered_at at time zone 'Asia/Tashkent')::date between today-29 and today) new_30d,
        count(*) filter(where (registered_at at time zone 'Asia/Tashkent')::date between today-59 and today-30) previous_new_30d,
        (select count(*) from admin.directory d where (d.registered_at at time zone 'Asia/Tashkent')::date=today-1) registered_yesterday,
        count(*) filter(where (registered_at at time zone 'Asia/Tashkent')::date>=date_trunc('month',today)::date) new_month,
        count(*) filter(where tier='basic') basic,count(*) filter(where tier='pro') pro,
        count(*) filter(where tier='pro' and (registered_at at time zone 'Asia/Tashkent')::date between today-29 and today) new_pro_30d,
        (select case when count(*)>0 and bool_and(coalesce(changes ? 'effective_mrr',false)) then
          round(coalesce(sum((changes->>'effective_mrr')::numeric) filter(where (changes->>'paid_until')::date>=date_trunc('month',today)::date),0))
          end from last_terms) mrr_previous,
        coalesce(round(sum(price_sum::numeric/period_months) filter(where status='active')),0) mrr_sum,
        count(*) filter(where status='overdue') overdue,
        coalesce(sum(price_sum) filter(where status='overdue'),0) overdue_period_sum,
        count(*) filter(where status in ('overdue','active') and price_sum is null) unpriced,
        (select coalesce(sum(amount_sum),0) from admin.payments where cabinet_id in(select id from admin.visible_cabinets) and paid_on between date_trunc('month',today)::date and today) income_sum
      from directory
    ), funnel as (
      select count(*) registered,count(*) filter(where nullif(cabinet_title,'') is not null) named,
        count(*) filter(where clients>0) first_client,
        count(*) filter(where clients>0 and visits>0) first_visit,
        count(*) filter(where clients>0 and visits>0 and second_week is not null) returned_week_two
      from directory
    ), pending as (
      select 'lead' kind,id target,id,concat_ws(' · ',nullif(next_action,''),to_char(due_time,'HH24:MI')) label,due_on as source_day
      from admin.leads
        where due_on<=today+7 and stage not in ('paid','lost')
          and (cabinet_id is null or cabinet_id in(select id from admin.visible_cabinets))
      union all select 'cabinet',cabinet_id,cabinet_id,next_action,due_on from directory where due_on<=today+7
      union all select 'trial',cabinet_id,cabinet_id,coalesce(cabinet_title,owner_name),trial_until from directory
        where status='trial' and trial_until between today and today+7
      union all select 'overdue',cabinet_id,cabinet_id,coalesce(cabinet_title,owner_name),
        coalesce(directory.paid_until,directory.trial_until,(updated_at at time zone 'Asia/Tashkent')::date)
        from directory join admin.subscriptions using(cabinet_id) where directory.status='overdue'
      union all select 'message',cabinet_id,id,'Новое сообщение',(submitted_at at time zone 'Asia/Tashkent')::date
        from admin.inbox where status='new'
    ), todo as (
      select p.*,greatest(p.source_day,t.snooze_until) as day from pending p
      left join admin.task_states t on (t.kind,t.id,t.source_day,t.owner_email)=(p.kind,p.id,p.source_day,actor)
      where not coalesce(t.done,false)
    ) select jsonb_build_object('metrics',(select to_jsonb(m) from metrics m),'funnel',(select to_jsonb(f) from funnel f),
      'goals',(select to_jsonb(g) from admin.month_goals g where month=date_trunc('month',today)::date),
      'unread',(select count(*) from admin.inbox where status='new'),
      'weekly',admin.weekly(null),'todo',coalesce((select jsonb_agg(to_jsonb(t) order by day,kind,target) from todo t),'[]'),
      'risk',coalesce((select jsonb_agg(to_jsonb(t) order by last_active) from
        (select cabinet_id,email,cabinet_title,last_active from directory where health in ('silent','at_risk')) t),'[]')) into result;
  when 'cabinets' then
    select coalesce(jsonb_agg(to_jsonb(d) order by registered_at desc nulls last,email),'[]') into result from admin.directory d;
  when 'cabinet' then
    select to_jsonb(d)||jsonb_build_object('weekly',admin.weekly(cab),
      'touches',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from admin.touches t where cabinet_id=cab),'[]'),
      'features',coalesce((select jsonb_agg(feature order by feature) from admin.feature_signals where cabinet_id=cab),'[]'),
      'payments',coalesce((select jsonb_agg(to_jsonb(p) order by paid_on desc,id) from admin.payments p where cabinet_id=cab),'[]'),
      'messages',coalesce((select jsonb_agg(to_jsonb(m) order by submitted_at desc) from admin.inbox m where cabinet_id=cab),'[]'))
    into result from admin.directory d where cabinet_id=cab;
  when 'lead' then
    select to_jsonb(l)||jsonb_build_object('touches',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc)
      from admin.touches t where t.lead_id=cab),'[]'),
      'history',coalesce((select jsonb_agg(jsonb_build_object('action',events.action,'when',events.happened_at,'stage',events.stage)
        order by happened_at desc) from (
          select j.action,j.occurred_at as happened_at,j.details->>'stage' stage from admin.journal j
            where j.action='leads.update' and j.target=cab::text and j.actor<>'postgres'
          union all select 'leads.created',l.created_at,null
          union all select 'invitations.created',i.created_at,null from admin.invitations i where i.lead_id=cab
          union all select 'invitations.used',i.used_at,null from admin.invitations i where i.lead_id=cab and i.used_at is not null
        ) events),'[]'))
    into result from admin.leads l where l.id=cab
      and (l.cabinet_id is null or l.cabinet_id in(select id from admin.visible_cabinets));
  when 'sales' then
    with visible_leads as (
      select * from admin.leads l where l.cabinet_id is null or l.cabinet_id in(select id from admin.visible_cabinets)
    ),stage_rank(stage,rank) as (values('new',1),('demo',2),('trial',3),('paid',4)),
    progress as (
      select l.id,greatest(coalesce(r.rank,1),coalesce(max(h.rank),1)) reached
      from visible_leads l left join stage_rank r on r.stage=l.stage
      left join admin.journal j on j.target=l.id::text and j.action like 'leads.%'
      left join stage_rank h on h.stage=j.details->>'stage' or h.stage=j.details->'before'->>'stage'
      group by l.id,r.rank
    )
    select jsonb_build_object('funnel',(select jsonb_object_agg(r.stage,
      (select count(*) from progress p where p.reached>=r.rank)) from stage_rank r),'leads',coalesce((select jsonb_agg(to_jsonb(l) order by created_at desc) from visible_leads l),'[]'),
      'invitations',coalesce((select jsonb_agg(to_jsonb(i) order by created_at desc) from admin.invitations i
        where (i.used_by is null or i.used_by in(select id from admin.visible_cabinets))
          and (i.lead_id is null or i.lead_id in(select id from visible_leads))),'[]'),
      'invite_only',(select invite_only from admin.settings)) into result;
  when 'payments' then
    select jsonb_build_object('monthly',admin.income(),
      'expenses',coalesce((select jsonb_agg(to_jsonb(e) order by incurred_on desc,id) from admin.service_expenses e),'[]'),
      'promotions',coalesce((select jsonb_agg(to_jsonb(p) order by code) from admin.promotions p),'[]'),
      'churn',admin.service_churn(),'tariffs',(select jsonb_agg(to_jsonb(t) order by tier) from admin.tariffs t),
      'payments',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_strip_nulls(jsonb_build_object('promo_code',r.request->>'promo_code',
        'discount_pct',(r.request->>'discount_pct')::int)) order by p.paid_on desc,p.id)
        from admin.payments p left join admin.bulk_requests r on r.id=p.id
        where p.cabinet_id in(select id from admin.visible_cabinets)),'[]'),
      'subscriptions',coalesce((select jsonb_agg(to_jsonb(s)) from (select cabinet_id,email,cabinet_title,owner_name,tier,status,paid_until,trial_until,price_sum,period_months from admin.directory) s),'[]')) into result;
  when 'messages' then
    select jsonb_build_object('inbox',coalesce((select jsonb_agg(to_jsonb(i) order by submitted_at desc) from admin.inbox i),'[]'),
      'news',coalesce((select jsonb_agg(to_jsonb(n) order by updated_at desc) from admin.news n),'[]'),
      'announcement',(select announcement from admin.settings)) into result;
  when 'product' then
    -- Владелец получает только агрегаты. Дата регистрации и календарные дни в Ташкенте.
    with members as materialized (
      select id,(registered_at at time zone 'Asia/Tashkent')::date joined
      from admin.visible_cabinets where registered_at is not null and registered_at<=now()
    ), booked as (
      select a.cabinet_id,min((a.created_at at time zone 'Asia/Tashkent')::date) first_day
      from glow.appointments a join members m on m.id=a.cabinet_id
      where (a.created_at at time zone 'Asia/Tashkent')::date between m.joined and today group by 1
    ), visits as (
      select v.cabinet_id,min((v.created_at at time zone 'Asia/Tashkent')::date) first_day
      from glow.visits v join members m on m.id=v.cabinet_id
      where (v.created_at at time zone 'Asia/Tashkent')::date between m.joined and today group by 1
    ), days as materialized (
      select cabinet_id,day from admin.activity_days
    ), stages as (
      select m.id,m.joined,b.first_day booked,v.first_day finished,
        bool_or(d.day>v.first_day) repeated,
        bool_or(d.day=m.joined+1) d1,bool_or(d.day=m.joined+7) d7,bool_or(d.day=m.joined+30) d30
      from members m left join booked b on b.cabinet_id=m.id left join visits v on v.cabinet_id=m.id
      left join days d on d.cabinet_id=m.id group by m.id,m.joined,b.first_day,v.first_day
    ), trials as (
      select cabinet_id,min(started) started from (
        select used_by cabinet_id,(used_at at time zone 'Asia/Tashkent')::date started
          from admin.invitations where trial_days>0 and used_at is not null
        union all select cabinet_id,(occurred_at at time zone 'Asia/Tashkent')::date
          from admin.journal where action like 'subscriptions.%' and details->>'status'='trial'
      ) t join members m on m.id=t.cabinet_id where started between m.joined and today group by 1
    ), converted as (
      select t.cabinet_id,exists(select from admin.payments p where p.cabinet_id=t.cabinet_id
        and p.paid_on between t.started and t.started+29 and p.reversal_of is null
        and not exists(select from admin.payments r where r.reversal_of=p.id)) paid
      from trials t where t.started+29<today
    ), journey as (
      select count(*) registered,
        (select count(distinct c.cabinet_id) from glow.clients c join members m on m.id=c.cabinet_id) first_clients,
        count(booked) bookings,count(finished) completed,
        count(*) filter(where repeated) repeated,
        percentile_disc(0.5) within group(order by finished-joined) median_days,
        count(*) filter(where joined+1<today) base1,count(*) filter(where joined+1<today and d1) day1,
        count(*) filter(where joined+7<today) base7,count(*) filter(where joined+7<today and d7) day7,
        count(*) filter(where joined+30<today) base30,count(*) filter(where joined+30<today and d30) day30,
        (select count(*) from converted) trials,(select count(*) from converted where paid) converted,
        (select count(distinct j.cabinet_id) from admin.journal j join members m on m.id=j.cabinet_id
          where (j.action like 'subscriptions.%' or j.action='cabinet.tier')
          and j.details->>'previous_tier'='basic' and j.details->>'tier'='pro') upgraded
      from stages
    )
    select jsonb_build_object('journey',(select to_jsonb(j) from journey j),'cohorts',admin.cohorts(),
      'usage',coalesce((select jsonb_agg(to_jsonb(u) order by u.cabinet_id) from
        (select cabinet_id,jsonb_agg(feature order by feature) features from admin.feature_signals group by cabinet_id) u),'[]'),
      'topics',coalesce((select jsonb_agg(to_jsonb(t) order by t.count desc,t.tag) from
        (select tag,count(*) from admin.inbox where tag<>'' group by tag) t),'[]'),
      'ideas',coalesce((select jsonb_agg(to_jsonb(i) order by updated_at desc) from admin.ideas i),'[]'),'features',(select jsonb_agg(to_jsonb(f) order by feature) from admin.feature_counts f),
      'cabinets',count(*),'visits',coalesce(sum(visits),0),'photos',coalesce(sum(photos),0),
      'upgrades',(select count(*) from admin.journal where (action like 'subscriptions.%' or action='cabinet.tier') and details->>'previous_tier'='basic' and details->>'tier'='pro'
        and cabinet_id in(select id from admin.visible_cabinets))) into result from admin.directory;
  when 'system' then
    select jsonb_build_object('database_bytes',pg_database_size(current_database()),'storage_bytes',coalesce(sum(storage_bytes),0),
      'cabinets',count(*),'sessions',(select count(*) from glow.sessions s join glow.accounts a on a.id=s.account_id
        where s.expires_at>now() and a.cabinet_id in(select id from admin.visible_cabinets)),
      'observation',(select to_jsonb(o)-'id' from admin.ops_observations o),
      'runtime', (with bins as (
        select operation,bucket,sum(hits) n from admin.runtime_counts
        where day between today-6 and today group by operation,bucket
      ), ranked as (
        select *,sum(n) filter(where bucket>0) over(partition by operation order by bucket) running,
          sum(n) filter(where bucket>0) over(partition by operation) total from bins
      ), summary as (
        select operation,sum(n) hits,coalesce(sum(n) filter(where bucket=-1),0) failed,
          min(bucket) filter(where running>=total*0.5) median,
          min(bucket) filter(where running>=total*0.95) p95,
          coalesce(sum(n) filter(where bucket>500),0) slow
        from ranked group by operation
      ) select coalesce(jsonb_agg(to_jsonb(s) order by operation),'[]') from summary s),
      'errors_week',(select count(*) from admin.server_errors where occurred_at >= ((today-6)::timestamp at time zone 'Asia/Tashkent')),
      'owner_name',(select display_name from admin.owners where email=actor),
      'errors',coalesce((select jsonb_agg(to_jsonb(e) order by id desc) from (select * from admin.server_errors order by id desc limit 100)e),'[]'),
      'flags',coalesce((select jsonb_agg(to_jsonb(f) order by feature) from admin.flags f
        where f.cabinet_id is null or f.cabinet_id in(select id from admin.visible_cabinets)),'[]'),'settings',(select to_jsonb(s)-'id' from admin.settings s)) into result from admin.directory;
  when 'journal' then
    select coalesce(jsonb_agg(to_jsonb(j)||jsonb_build_object('actor',coalesce(o.display_name,j.actor)) order by j.id desc),'[]')
    into result from admin.journal j left join admin.owners o on o.email=j.actor
    where (cab is null or j.cabinet_id=cab)
      and (j.cabinet_id is null or not exists(select from glow.cabinets c where c.id=j.cabinet_id and c.panel_kind='internal')
        or (select show_internal from admin.settings))
      and (j.actor<>'postgres' or not (
        exists(select from glow.cabinets c where c.id=j.cabinet_id and c.panel_kind='training')
        or (j.action like 'leads.%' and exists(select from admin.leads l where l.id::text=j.target and l.contact like '%@aa-demo.example.test'))
        or (j.action like 'invitations.%' and exists(select from admin.invitations i join glow.cabinets c on c.id=i.used_by
          where i.id::text=j.target and c.panel_kind='training'))));
  when 'security' then
    select jsonb_build_object('otp_enabled',o.otp_secret is not null,
      'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.public_id,'started_at',s.started_at,
        'expires_at',s.expires_at,'current',s.digest=current_setting('admin.session_digest')) order by s.started_at desc)
        from admin.sessions s where s.owner_id=o.id and s.expires_at>now()),'[]')) into result
    from admin.owners o where o.email=actor;
  when 'filters' then
    select coalesce(jsonb_agg(to_jsonb(f) order by name),'[]') into result from admin.saved_filters f where owner_email=actor;
  else raise exception 'Неизвестный раздел';
  end case;
  return result;
end $$;
revoke all on all functions in schema admin from public;
grant execute on function admin.report(text,uuid) to glow_admin;
-- Internal helper. Called for a trusted session cabinet or a cabinet resolved from its calendar token.
create or replace function admin.policy_for(cab uuid) returns jsonb language sql stable
set search_path=pg_catalog,pg_temp as $$
  select jsonb_build_object('tier',admin.effective_tier(s.tier,s.status,s.paid_until,s.trial_until,st.downgrade_expired,p.value),
    'self_tier',st.self_tier,'announcement',st.announcement,'service_name',st.service_name,'owner_contact',st.owner_contact,'blocked',coalesce(b.blocked,false),'flags',coalesce((
      select jsonb_object_agg(feature,rule) from (
        select coalesce(local.feature,global.feature) feature,jsonb_strip_nulls(jsonb_build_object(
          'enabled',coalesce(local.enabled,global.enabled),'tier',coalesce(local.tier,global.tier))) rule
        from (select * from admin.flags where cabinet_id=cab) local full join
          (select * from admin.flags where cabinet_id is null) global using(feature)
      ) rules
    ),'{}'::jsonb))
  from admin.settings st left join admin.subscriptions s on s.cabinet_id=cab
  left join glow.cabinet_prefs p on p.cabinet_id=cab and p.key='cabinet-tier'
  left join admin.blocks b on b.cabinet_id=cab where cab is not null
$$;
create or replace function glow.panel_policy() returns jsonb language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select admin.policy_for(cab.id) || jsonb_build_object(
    'plans', (select jsonb_object_agg(tier,jsonb_build_object('price',price_sum::text,'months',period_months)) from admin.tariffs),
    'subscription', case when s.cabinet_id is not null then jsonb_build_object(
      'tier',s.tier,'status',s.status,'until',term.ends,'days',term.ends-glow.business_date(),
      'downgrade',st.downgrade_expired,'price',coalesce(s.agreed_price_sum,t.price_sum)::text,
      'months',coalesce(s.billing_months,t.period_months)) end)
  from (select glow.current_cabinet() id) cab cross join admin.settings st
  left join admin.subscriptions s on s.cabinet_id=cab.id
  left join admin.tariffs t on t.tier=s.tier
  cross join lateral (select case s.status when 'trial' then s.trial_until when 'active' then s.paid_until end ends) term
$$;

-- Только состояние собственной заявки. Заметки владельца и переписка других кабинетов закрыты.
create or replace function glow.subscription_pending() returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select exists(select from glow.developer_feedback f left join admin.inbox_states i using(cabinet_id,id)
    where f.cabinet_id=glow.current_cabinet() and f.body like 'Подписка Glow Data · %'
      and i.status is distinct from 'resolved')
$$;
revoke all on function glow.subscription_pending() from public;
grant execute on function glow.subscription_pending() to glow_app;
create or replace function glow.schedule_calendar_events(p_digest text) returns jsonb
language sql stable security definer set search_path = pg_catalog as $$
  select jsonb_build_object('tier', p.policy->>'tier', 'rule', p.policy->'flags'->'calendar', 'events', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id,
      'start', to_char(((a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent') at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
      'end', to_char((((a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent')
        + make_interval(mins => least(1440, coalesce(a.duration_minutes, s.minutes, 60)))) at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
      'stamp', to_char(coalesce(a.schedule_changed_at, a.created_at) at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
      'revision', a.schedule_revision
    ) order by a.scheduled_on, a.scheduled_at, a.id)
    from glow.appointments a
    left join glow.services s on s.cabinet_id = a.cabinet_id and s.id = a.service_id
    where a.cabinet_id = t.cabinet_id and a.status = 'booked'
      and a.scheduled_on between glow.business_date() - 31 and glow.business_date() + 366
  ), '[]'::jsonb))
  from glow.schedule_calendar_tokens t
  cross join lateral (select admin.policy_for(t.cabinet_id) as policy) p
  where t.digest = p_digest and not (p.policy->>'blocked')::boolean
    and coalesce((p.policy->'flags'->'calendar'->>'enabled')::boolean, true)
    and (coalesce(p.policy->'flags'->'calendar'->>'tier','pro')='basic' or p.policy->>'tier'='pro')
$$;

create or replace function glow.panel_news() returns table(id uuid,title text,body text,published_at timestamptz)
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select n.id,n.title,n.body,n.published_at from admin.news n
  where glow.current_cabinet() is not null and n.published order by n.published_at desc,n.id
$$;
create or replace function glow.panel_self_tier(choice text) returns boolean language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare cab uuid:=glow.current_cabinet(); previous text; email text; managed boolean;
begin
  if cab is null or choice is null or choice not in ('basic','pro') then return false; end if;
  perform from admin.settings where self_tier for share;
  if not found then return false; end if;
  perform from glow.cabinets where id=cab for update;
  if not found then return false; end if;
  select tier into previous from admin.subscriptions where cabinet_id=cab for update;
  managed:=found;
  if managed then
    update admin.subscriptions set tier=choice,agreed_price_sum=null,billing_months=null,updated_at=clock_timestamp() where cabinet_id=cab and tier<>choice;
  else
    select coalesce((select value from glow.cabinet_prefs where cabinet_id=cab and key='cabinet-tier'),'pro') into previous;
    if previous is distinct from choice then
      select a.email into strict email from glow.accounts a where a.cabinet_id=cab;
      insert into admin.journal(actor,action,target,cabinet_id,details) values(email,'cabinet.tier',cab::text,cab,
        jsonb_build_object('previous_tier',previous,'tier',choice));
    end if;
  end if;
  insert into glow.cabinet_prefs(cabinet_id,key,value) values(cab,'cabinet-tier',choice)
    on conflict(cabinet_id,key) do update set value=excluded.value,updated_at=now() where glow.cabinet_prefs.value<>excluded.value;
  return true;
end $$;
create or replace function glow.panel_invite_only() returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp as $$ select invite_only from admin.settings $$;

-- Registration and one-time redemption commit together with the new login session.
create or replace function glow.panel_register(address text,credential text,invite text) returns uuid
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare cab uuid; account uuid; invitation admin.invitations; days int; chosen text:='pro'; restricted boolean;
begin
  select invite_only into strict restricted from admin.settings for share;
  if nullif(invite,'') is not null then
    select * into invitation from admin.invitations where code=invite and valid_until>=glow.business_date()
      and used_at is null for update;
    if not found then raise exception 'Приглашение недействительно' using errcode='P3101'; end if;
    chosen:=invitation.tier; days:=invitation.trial_days;
  elsif restricted then raise exception 'Нужно приглашение' using errcode='P3101';
  else select trial_days into strict days from admin.tariffs where tier=chosen;
  end if;
  insert into glow.cabinets default values returning id into cab;
  insert into glow.accounts(cabinet_id,email,password_hash) values(cab,address,credential) returning id into account;
  insert into admin.subscriptions(cabinet_id,tier,status,trial_until)
    values(cab,chosen,'trial',glow.business_date()+days-1);
  if invitation.id is not null then
    update admin.invitations set used_by=cab,used_at=now() where id=invitation.id;
    if invitation.lead_id is not null then
      update admin.leads set cabinet_id=cab,stage='trial' where id=invitation.lead_id and cabinet_id is null;
      if not found then raise exception 'Лид уже подключился' using errcode='P3101'; end if;
    end if;
  end if;
  return account;
end $$;
-- Lock the cabinet until the credential-checked login commits. Blocking takes the same lock
-- before deleting sessions, so an in-flight login cannot restore access after a block.
create or replace function glow.panel_login_allowed(account uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare cab uuid;
begin
  select c.id into cab from glow.cabinets c join glow.accounts a on a.cabinet_id=c.id
  where a.id=account for update of c;
  return cab is not null and not exists(select from admin.blocks where cabinet_id=cab and blocked);
end $$;
revoke all on function glow.panel_login_allowed(uuid) from public;
grant execute on function glow.panel_login_allowed(uuid) to glow_app;

-- Operational error labels only. No request URL, error text, user input or stack is accepted.
create or replace function glow.panel_error(area text,code text) returns void language sql security definer
set search_path=pg_catalog,pg_temp as $$ insert into admin.server_errors(area,code) select 'cabinet',code where area='cabinet' $$;
create or replace function admin.record_error(code text) returns void language sql security definer
set search_path=pg_catalog,pg_temp as $$ insert into admin.server_errors(area,code) values('admin',code) $$;
grant execute on function admin.record_error(text) to glow_admin;

revoke all on function glow.panel_policy(),glow.panel_news(),glow.panel_self_tier(text),glow.panel_invite_only(),
 glow.panel_register(text,text,text),glow.panel_error(text,text) from public;
grant execute on function glow.panel_policy(),glow.panel_news(),glow.panel_self_tier(text),glow.panel_invite_only(),
 glow.panel_register(text,text,text),glow.panel_error(text,text) to glow_app;
revoke all on all functions in schema admin from public;
-- Refuse an unsafe pre-existing role, even if this migration runs on a reused local database.
do $$ begin
  if exists(select from pg_roles where rolname='glow_admin' and
    (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication))
    or exists(select from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname='glow_admin')
    or has_schema_privilege('glow_admin','glow','USAGE')
    or exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname in ('admin','glow') and c.relkind in ('r','v','m','p')
        and (has_any_column_privilege('glow_admin',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
          or has_table_privilege('glow_admin',c.oid,'DELETE,TRUNCATE,TRIGGER')))
    or exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='admin' and has_function_privilege('glow_admin',p.oid,'EXECUTE')
        and p.oid not in (
          'admin.identity()'::regprocedure, 'admin.setup(text,text,text)'::regprocedure,
          'admin.setup(text,text,text,text)'::regprocedure, 'admin.sign_in(text,text,text)'::regprocedure,
          'admin.sign_in(text,text,text,text,text)'::regprocedure, 'admin.sign_in(text,text,text,text)'::regprocedure, 'admin.sign_out()'::regprocedure,
          'admin.configure_otp(text,text,text)'::regprocedure, 'admin.change(text,jsonb)'::regprocedure,
          'admin.owner_name()'::regprocedure, 'admin.report(text,uuid)'::regprocedure,
          'admin.record_error(text)'::regprocedure
        )) then
    raise exception 'У роли панели обнаружены лишние права';
  end if;
end $$;
commit;
