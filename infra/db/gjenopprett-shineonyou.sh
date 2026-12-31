#!/usr/bin/env bash
# Gjenoppretter en soydb-dump til en NY database. Rører aldri en som finnes.
#   ./gjenopprett-shineonyou.sh soydb-<dato>.sql.gz [databasenavn]
#
# For å ta den i bruk: stopp soy-rest og soy-auth, gi den gamle basen et nytt
# navn, gi denne navnet shineonyou, og start tjenestene igjen (se README i
# infra/backup).
set -euo pipefail
dump=$(realpath "${1:?Bruk: $0 <soydb-dump.sql.gz> [databasenavn]}")
ny=${2:-shineonyou_gjenopprettet}
[[ "$ny" =~ ^[a-z][a-z0-9_]*$ ]] || { echo "Ugyldig databasenavn" >&2; exit 1; }
cd "$(dirname "$0")"
db() { docker compose exec -T db "$@"; }

gzip -t "$dump"
gunzip -c "$dump" | grep -c "PostgreSQL database dump complete" >/dev/null || { echo "Dumpen er ufullstendig, avbryter" >&2; exit 1; }

# Feiler hvis basen finnes.
db psql -q -v ON_ERROR_STOP=1 -U postgres -c "create database $ny" </dev/null
gunzip -c "$dump" | db psql -q -v ON_ERROR_STOP=1 --single-transaction -U postgres -d "$ny" >/dev/null
# Følger ikke med i dumpen; samme som i init/01-roller.sh.
db psql -q -v ON_ERROR_STOP=1 -U postgres -d "$ny" <<SQL
revoke connect on database $ny from public;
grant connect on database $ny to soy_api, soy_auth;
grant create on database $ny to soy_auth;
alter role soy_auth in database $ny set search_path = auth;
SQL
echo "Gjenopprettet til $ny"
