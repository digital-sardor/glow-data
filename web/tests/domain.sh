#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
exec docker compose --env-file infra/.env.local -f infra/compose.yaml exec -T db \
  psql -X -q -v ON_ERROR_STOP=1 -U postgres -d glow < web/tests/domain.sql
