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
