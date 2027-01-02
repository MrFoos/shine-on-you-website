#!/usr/bin/env bash
# Lar Netdata på VPS1 måle Postgres-databasene. Kjøres som root, og kan kjøres om igjen:
# den lager da nytt passord for målebrukeren.
#
#   sett-opp-postgres.sh <container>:<superbruker>:<port>:<database> ...
#   sett-opp-postgres.sh soy-db-db-1:postgres:5433:shineonyou umami-db-1:umami:5434:umami
#
# Brukeren «netdata» får pg_monitor: statistikk om databasen, men ikke lesetilgang
# til tabellene.
set -euo pipefail
umask 077
KONF=${KONF:-/etc/netdata/go.d/postgres.conf}
[ $# -gt 0 ] || { sed -n '2,10p' "$0"; exit 1; }

ny=$(mktemp "$(dirname "$KONF")/.postgres.conf.XXXXXX")
trap 'rm -f "$ny"' EXIT
echo "# Laget av infra/netdata/sett-opp-postgres.sh. Inneholder passord." > "$ny"
echo "jobs:" >> "$ny"

for maal in "$@"; do
    IFS=: read -r container bruker port base <<< "$maal"
    [ -n "$base" ] || { echo "Ugyldig mål: $maal" >&2; exit 1; }
    passord=$(openssl rand -hex 24)
    # Passordet går på stdin, så det ikke vises i prosesslisten.
    docker exec -i "$container" psql -q -v ON_ERROR_STOP=1 -U "$bruker" -d postgres >/dev/null <<SQL
set client_min_messages = warning;
-- Hold passordet unna loggen.
set log_min_duration_statement = -1;
set log_min_error_statement = panic;
set pg_stat_statements.track_utility = off;
do \$\$ begin
  if not exists (select from pg_roles where rolname = 'netdata') then create role netdata; end if;
end \$\$;
alter role netdata login nosuperuser nocreatedb nocreaterole connection limit 5 password '$passord';
alter role netdata set statement_timeout = '5s';
grant pg_monitor to netdata;
grant connect on database "$base" to netdata;
-- I basen «postgres» med vilje, så dumpene av "$base" er uendret.
create extension if not exists pg_stat_statements;
SQL
    cat >> "$ny" <<YAML
  - name: $base
    dsn: 'postgresql://netdata:$passord@127.0.0.1:$port/postgres'
    collect_databases_matching: '$base'
YAML
done

chgrp netdata "$ny"; chmod 640 "$ny"
mv "$ny" "$KONF"
trap - EXIT
echo "Skrev $KONF. Ta den i bruk med: systemctl restart netdata"
