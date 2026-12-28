-- Cancelled appointments release the unique booking slot, but retain their provenance.
begin;
alter table glow.appointments add column if not exists released_step_id uuid;
grant update (released_step_id) on glow.appointments to glow_app;
alter table glow.service_courses add column if not exists request_details jsonb;
commit;

-- Minimum end-of-day balance from a proposed posting date through all subsequent days.
begin;
create or replace function glow.available_at(batch uuid, day_on date) returns bigint
language sql stable as $$
  with days as (
    select greatest(recorded_on,day_on) as day,sum(quantity_milli) as change
    from glow.stock_movements where batch_id=batch group by 1
    union all select day_on,0
  ), running as (select sum(change) over(order by day range unbounded preceding) as qty from days)
  select min(qty)::bigint from running
$$;
create or replace function glow.check_stock_history() returns trigger
language plpgsql as $$
begin
  if new.quantity_milli < 0 and glow.available_at(new.batch_id,new.recorded_on)<0 then
    raise exception 'На дату расхода недостаточно препарата. Проверьте приход партии.';
  end if;
  return new;
end $$;
drop trigger if exists check_stock_history on glow.stock_movements;
create trigger check_stock_history after insert on glow.stock_movements
  for each row execute function glow.check_stock_history();
commit;

-- Ordinary cabinet queries cannot enumerate accounts or issue sessions.
-- Provision the separate login before applying this migration.
begin;
grant usage on schema glow to glow_auth;
grant execute on function glow.panel_register(text,text,text), glow.panel_login_allowed(uuid) to glow_auth;
grant select,insert,update,delete on glow.auth_attempts to glow_auth;
grant insert,delete,select(digest,expires_at) on glow.sessions to glow_auth;
create or replace function glow.auth_lookup(address text)
returns table(id uuid,password_hash text) language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select a.id,a.password_hash from glow.accounts a where a.email=address
$$;
create or replace function glow.session_identity(fingerprint text)
returns table(email text,cabinet_id uuid) language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select a.email,a.cabinet_id from glow.sessions s join glow.accounts a on a.id=s.account_id
  where s.digest=fingerprint and s.expires_at>now()
    and not exists(select 1 from admin.blocks b where b.cabinet_id=a.cabinet_id and b.blocked)
$$;
revoke all on function glow.auth_lookup(text),glow.session_identity(text) from public,anon,glow_app,glow_auth,glow_admin;
grant execute on function glow.auth_lookup(text) to glow_auth;
grant execute on function glow.session_identity(text) to glow_app;
revoke all on glow.accounts,glow.sessions,glow.cabinets,glow.auth_attempts from glow_app;
commit;
