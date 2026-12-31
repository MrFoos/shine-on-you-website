#!/usr/bin/env bash
# Laster en Supabase-dump av shineonyou inn i den nye databasen.
#   ./importer-shineonyou.sh /var/backups/supabase/shineonyou-<dato>.sql.gz
#
# Dumpen går først inn i en midlertidig database. Derfra hentes public i sin
# helhet, og bare brukerne fra auth: GoTrue har allerede laget sitt eget
# auth-schema, og storage erstattes av filer på disk.
# Stopper hvis public allerede har tabeller, så ekte data aldri overskrives.
set -euo pipefail
dump=${1:?Bruk: $0 <dump.sql.gz>}
dump=$(realpath "$dump")
cd "$(dirname "$0")"
db() { docker compose exec -T db "$@"; }
sql() { db psql -v ON_ERROR_STOP=1 -U postgres -d shineonyou "$@"; }

gunzip -c "$dump" | grep -c "PostgreSQL database dump complete" >/dev/null || { echo "Dumpen er ufullstendig, avbryter" >&2; exit 1; }
n=$(sql -tAc "select count(*) from pg_tables where schemaname='public'")
[ "$n" = 0 ] || { echo "public har allerede $n tabeller, avbryter" >&2; exit 1; }
n=$(sql -tAc "select count(*) from pg_tables where schemaname='auth' and tablename='identities'")
[ "$n" = 1 ] || { echo "GoTrue har ikke migrert auth ennå, avbryter" >&2; exit 1; }

umask 077
arb=$(mktemp -d /var/tmp/soy-import.XXXXXX)
rydd() { rm -f "$arb"/*; db psql -q -U postgres -c 'drop database if exists import_raa' >/dev/null 2>&1 </dev/null; }
trap 'rydd; rmdir "$arb"' EXIT
rydd
db psql -q -U postgres -c 'create database import_raa'
# public finnes i en ny database, så dumpens CREATE SCHEMA ville feilet.
db psql -q -U postgres -d import_raa -c 'drop schema public'
gunzip -c "$dump" | db psql -q -v ON_ERROR_STOP=1 -U postgres -d import_raa >/dev/null

# Alt skrives til en fil først. Rett i psql ville en pg_dump som døde underveis
# gitt en halvfull base: psql committer det den har fått når strømmen tar slutt.
db pg_dump -U postgres --data-only --no-owner -t auth.users -t auth.identities import_raa > "$arb/brukere.sql"
db pg_dump -U postgres --no-owner --no-privileges -n public import_raa > "$arb/public.sql"
for f in brukere public; do
    grep -q "PostgreSQL database dump complete" "$arb/$f.sql" || { echo "$f.sql er ufullstendig, avbryter" >&2; exit 1; }
done
sed -i -E '/^(CREATE SCHEMA public;|COMMENT ON SCHEMA public )/d' "$arb/public.sql"
cat "$arb/brukere.sql" "$arb/public.sql" grants.sql > "$arb/alt.sql"
sql -q --single-transaction < "$arb/alt.sql" >/dev/null
echo "Importert fra $(basename "$dump")"
