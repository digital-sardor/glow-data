begin;

do $$ begin
  if not exists (select from pg_roles where rolname = 'glow_admin') then
    create role glow_admin login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
  end if;
end $$;
create schema if not exists admin;
create schema if not exists admin_crypto;
create extension if not exists pgcrypto with schema admin_crypto;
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
create or replace function admin.setup(token_hash text, secret text, session_hash text) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare account admin.owners;
begin
  if secret !~ '^[0-9a-f]{64}$' or token_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  select * into account from admin.owners where setup_digest=token_hash and setup_until>clock_timestamp() for update;
  if not found then return false; end if;
  update admin.owners set password_hash=admin_crypto.crypt(secret,admin_crypto.gen_salt('bf',12)),
    setup_digest=null,setup_until=null,attempts=0,attempt_start=null where id=account.id;
  delete from admin.sessions where owner_id=account.id;
  insert into admin.sessions values(session_hash,account.id,now()+interval '12 hours');
  insert into admin.journal(actor,action,target) values(account.email,'owner.password',account.email);
  return true;
end $$;
create or replace function admin.sign_in(address text, secret text, session_hash text) returns text
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare account admin.owners;
begin
  select * into account from admin.owners where email=lower(trim(address)) for update;
  if not found or account.password_hash is null or secret !~ '^[0-9a-f]{64}$' then return 'invalid'; end if;
  if account.attempt_start is null or account.attempt_start <= now()-interval '15 minutes' then
    account.attempts:=0;
    update admin.owners set attempt_start=now(),attempts=0 where id=account.id;
  end if;
  if account.attempts>=5 then return 'limited'; end if;
  if secret is null or admin_crypto.crypt(secret,account.password_hash) is distinct from account.password_hash then
    update admin.owners set attempts=attempts+1 where id=account.id;
    return 'invalid';
  end if;
  update admin.owners set attempts=0,attempt_start=null where id=account.id;
  delete from admin.sessions where owner_id=account.id and expires_at<=now();
  insert into admin.sessions values(session_hash,account.id,now()+interval '12 hours');
  insert into admin.journal(actor,action) values(account.email,'owner.login');
  return 'ok';
end $$;
create or replace function admin.sign_out() returns void language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare actor text:=admin.require_owner();
begin
  delete from admin.sessions where digest=current_setting('admin.session_digest');
  insert into admin.journal(actor,action) values(actor,'owner.logout');
end $$;

revoke all on all functions in schema admin from public;
grant execute on function admin.identity(),admin.setup(text,text,text),admin.sign_in(text,text,text),admin.sign_out() to glow_admin;
commit;

begin;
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
insert into admin.settings default values on conflict do nothing;
create table if not exists admin.saved_filters (
  id uuid primary key, owner_email text not null, name text not null check(length(btrim(name)) between 1 and 80),
  filters jsonb not null check(jsonb_typeof(filters)='object' and octet_length(filters::text)<=4000)
);
create table if not exists admin.server_errors (
  id bigint generated always as identity primary key, occurred_at timestamptz not null default now(),
  area text not null check(area in ('cabinet','admin')), code text not null check(code in ('render','database','storage'))
);

-- Triggers capture each changed business row, including non-UI writes. Only already-public business
-- fields reach the journal; invitations, notes, messages, credentials and sessions are never copied.
create or replace function admin.audit_change() returns trigger language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare r jsonb; prev jsonb; summary jsonb; actor text;
begin
  if tg_op='DELETE' then r:=to_jsonb(old); else r:=to_jsonb(new); end if;
  if tg_op='UPDATE' then prev:=to_jsonb(old); if prev=r then return null; end if; end if;
  actor:=coalesce(admin.identity(),session_user::text);
  summary:=jsonb_strip_nulls(jsonb_build_object('tier',r->'tier','previous_tier',prev->'tier',
    'status',r->'status','blocked',r->'blocked','stage',r->'stage','amount_sum',r->'amount_sum',
    'feature',r->'feature','enabled',r->'enabled','published',r->'published','reversal_of',r->'reversal_of'));
  insert into admin.journal(actor,action,target,cabinet_id,details)
    values(actor,tg_table_name||'.'||lower(tg_op),coalesce(r->>'id',r->>'cabinet_id',r->>'tier'),
      (r->>'cabinet_id')::uuid,summary);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['tariffs','subscriptions','payments','leads','invitations','cabinet_notes','blocks','news',
                            'inbox_states','flags','settings','saved_filters'] loop
    execute format('create or replace trigger admin_audit after insert or update or delete on admin.%I
                    for each row execute function admin.audit_change()',t);
  end loop;
end $$;

-- Parameter names are the table's English column names. Monetary ids are stable request ids.
create or replace function admin.change(op text, p jsonb) returns uuid language plpgsql security definer
set search_path=pg_catalog,pg_temp as $$
declare actor text:=admin.require_owner(); item uuid:=(p->>'id')::uuid; cab uuid:=(p->>'cabinet_id')::uuid;
  original admin.payments; posted admin.payments; result uuid; entry admin.payments;
begin
  if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>12000 then raise exception 'Неподходящие данные'; end if;
  case op
    when 'tariff' then
      update admin.tariffs set price_sum=(p->>'price_sum')::bigint,period_months=(p->>'period_months')::int,
        trial_days=(p->>'trial_days')::int where tier=p->>'tier';
      if not found then raise exception 'Тариф не найден'; end if;
    when 'subscription' then
      insert into admin.subscriptions(cabinet_id,tier,status,paid_until,trial_until,agreed_price_sum)
      values(cab,p->>'tier',p->>'status',(p->>'paid_until')::date,(p->>'trial_until')::date,(p->>'agreed_price_sum')::bigint)
      on conflict(cabinet_id) do update set tier=excluded.tier,status=excluded.status,paid_until=excluded.paid_until,
        trial_until=excluded.trial_until,agreed_price_sum=excluded.agreed_price_sum,updated_at=now();
    when 'payment','reverse_payment' then
      if item is null then raise exception 'Нужен идентификатор платежа'; end if;
      entry.id:=item; entry.paid_on:=coalesce((p->>'paid_on')::date,glow.business_date());
      if entry.paid_on>glow.business_date() then raise exception 'Дата оплаты в будущем'; end if;
      if op='reverse_payment' then
        select * into strict original from admin.payments where id=(p->>'reversal_of')::uuid and reversal_of is null;
        entry.cabinet_id:=original.cabinet_id; entry.method:=original.method;
        entry.reversal_of:=original.id; entry.amount_sum:=-original.amount_sum;
        if entry.paid_on<original.paid_on then raise exception 'Дата исправления раньше оплаты'; end if;
      else
        entry.cabinet_id:=cab; entry.amount_sum:=(p->>'amount_sum')::bigint; entry.method:=p->>'method';
      end if;
      insert into admin.payments select entry.* on conflict(id) do nothing;
      select * into strict posted from admin.payments where id=item;
      if posted is distinct from entry then raise exception 'Номер платежа уже использован'; end if;
    when 'block' then
      insert into admin.blocks values(cab,(p->>'blocked')::boolean)
      on conflict(cabinet_id) do update set blocked=excluded.blocked;
      if (p->>'blocked')::boolean then
        delete from glow.sessions where account_id in(select id from glow.accounts where cabinet_id=cab);
      end if;
    when 'cabinet_note' then
      insert into admin.cabinet_notes values(cab,coalesce(p->>'note',''),coalesce(p->>'source',''),
        coalesce(p->>'contact',''),coalesce(p->>'next_action',''),(p->>'due_on')::date)
      on conflict(cabinet_id) do update set note=excluded.note,source=excluded.source,contact=excluded.contact,
        next_action=excluded.next_action,due_on=excluded.due_on;
    when 'lead' then
      insert into admin.leads(id,name,contact,source,stage,next_action,due_on,note)
      values(item,p->>'name',p->>'contact',coalesce(p->>'source',''),p->>'stage',coalesce(p->>'next_action',''),
        (p->>'due_on')::date,coalesce(p->>'note',''))
      on conflict(id) do update set name=excluded.name,contact=excluded.contact,source=excluded.source,
        stage=excluded.stage,next_action=excluded.next_action,due_on=excluded.due_on,note=excluded.note;
    when 'invitation' then
      insert into admin.invitations(id,tier,trial_days,lead_id,valid_until)
      values(item,p->>'tier',(p->>'trial_days')::int,(p->>'lead_id')::uuid,(p->>'valid_until')::date);
    when 'news' then
      insert into admin.news(id,title,body,published,published_at) values(item,p->>'title',p->>'body',
        (p->>'published')::boolean,case when (p->>'published')::boolean then now() end)
      on conflict(id) do update set title=excluded.title,body=excluded.body,published=excluded.published,
        published_at=case when excluded.published then coalesce(admin.news.published_at,now()) end,updated_at=now();
    when 'inbox' then
      insert into admin.inbox_states values(cab,item,p->>'status',coalesce(p->>'note',''))
      on conflict(cabinet_id,id) do update set status=excluded.status,note=excluded.note;
    when 'flag' then
      if p->>'enabled' is null and p->>'tier' is null then
        delete from admin.flags where cabinet_id is not distinct from cab and feature=p->>'feature';
      else
        insert into admin.flags(cabinet_id,feature,enabled,tier) values(cab,p->>'feature',(p->>'enabled')::boolean,p->>'tier')
        on conflict(cabinet_id,feature) do update set enabled=excluded.enabled,tier=excluded.tier returning id into result;
      end if;
    when 'settings' then
      update admin.settings set invite_only=coalesce((p->>'invite_only')::boolean,invite_only),
        self_tier=coalesce((p->>'self_tier')::boolean,self_tier),
        downgrade_expired=coalesce((p->>'downgrade_expired')::boolean,downgrade_expired),
        announcement=coalesce(p->>'announcement',announcement);
    when 'filter' then
      insert into admin.saved_filters values(item,actor,p->>'name',p->'filters')
      on conflict(id) do update set name=excluded.name,filters=excluded.filters where admin.saved_filters.owner_email=actor;
      if not found then raise exception 'Набор не найден'; end if;
    when 'remove_filter' then delete from admin.saved_filters where id=item and owner_email=actor;
    else raise exception 'Неизвестное действие';
  end case;
  return coalesce(result,item,cab);
end $$;
revoke all on all functions in schema admin from public;
grant execute on function admin.change(text,jsonb) to glow_admin;
commit;
