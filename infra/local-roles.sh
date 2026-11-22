#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv rest_password REST_PASSWORD
create role anon nologin;
create role api_login login noinherit password :'rest_password';
grant anon to api_login;
SQL
