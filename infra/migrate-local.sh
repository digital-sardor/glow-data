#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 <<'SQL'
\getenv app_password APP_PASSWORD
select 'create role glow_app login' where not exists
  (select from pg_roles where rolname = 'glow_app') \gexec
alter role glow_app nosuperuser nobypassrls password :'app_password';
SQL
exec psql -v ON_ERROR_STOP=1 -f /schema/cabinets.sql -f /schema/practice.sql -f /schema/ledger.sql -f /schema/clients.sql
