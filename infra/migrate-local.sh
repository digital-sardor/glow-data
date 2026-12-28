#!/bin/sh
set -eu
set -- -f /schema/cabinets.sql -f /schema/practice.sql -f /schema/ledger.sql -f /schema/clients.sql
for migration in /schema/n2-*.sql /schema/n3-*.sql; do
  [ -f "$migration" ] || continue
  set -- "$@" -f "$migration"
done
# Один сеанс удерживает замок и при внутренних COMMIT в файлах миграций.
exec psql -X -v ON_ERROR_STOP=1 -f - "$@" <<'SQL'
select pg_advisory_lock(742167081);
\getenv auth_password AUTH_PASSWORD
select 'create role glow_auth login' where not exists
  (select from pg_roles where rolname = 'glow_auth') \gexec
alter role glow_auth nosuperuser nobypassrls noinherit password :'auth_password';
\getenv app_password APP_PASSWORD
select 'create role glow_app login' where not exists
  (select from pg_roles where rolname = 'glow_app') \gexec
alter role glow_app nosuperuser nobypassrls password :'app_password';
SQL
