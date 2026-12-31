#!/usr/bin/env bash
# Legger filene fra Supabase Storage på disk, og retter adressene i databasen.
#   ./importer-filer.sh /var/backups/supabase/shineonyou-storage-<dato>.tar.gz
# Kjøres etter importer-shineonyou.sh. Overskriver aldri filer som finnes, og
# kan kjøres flere ganger.
set -euo pipefail
arkiv=$(realpath "${1:?Bruk: $0 <storage.tar.gz>}")
cd "$(dirname "$0")"
ROT=${FILER_ROT:-/srv/shineonyou}
NY=${NY_ADRESSE:-https://shineonyou.no/api}
sql() { docker compose exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d shineonyou "$@"; }

gzip -t "$arkiv"
# 1000 er brukeren «node» i filtjenesten. nginx trenger bare lesetilgang.
install -d -m 755 -o 1000 -g 1000 "$ROT" "$ROT/filer" "$ROT/tmp"
arb=$(mktemp -d "$ROT/tmp/import.XXXXXX"); trap 'rm -rf "$arb"' EXIT
tar -xzf "$arkiv" -C "$arb" --no-same-owner --no-same-permissions

# Filene havner på samme domene som admin. En .html ville kunne kjørt skript som
# innlogget bruker, så her gjelder samme bøtter og filtyper som ved opplasting.
typer=$(paste -sd'|' filer/filtyper.txt)
ukjente=$(cd "$arb" && find . -regextype posix-extended ! -type d \( ! -type f -o \
    ! -iregex "\./(gallery|members|hero|presskit|media)/.*\.($typer)" \) -print)
[ -z "$ukjente" ] || { echo "Stoppet, ingenting er importert. Ukjent filtype eller mappe:" >&2; echo "$ukjente" >&2; exit 1; }

chown -R 1000:1000 "$arb"; find "$arb" -type d -exec chmod 755 {} +; find "$arb" -type f -exec chmod 644 {} +
cp -a --update=none "$arb/." "$ROT/filer/"
avvik=$(cd "$arb" && find . -type f -print0 | xargs -0 sha256sum | (cd "$ROT/filer" && sha256sum -c --quiet 2>&1)) || {
    echo "Filer som avviker fra arkivet:" >&2; echo "$avvik" >&2; exit 1; }

# Bakgrunnsbildene er lagret som full adresse. Triggerne slås av, så rettingen
# ikke havner i endringsloggen som om noen hadde redigert.
sql -q --single-transaction -v ny="$NY/storage/" <<'SQL'
set local session_replication_role = replica;
update settings set
  hero_background_image    = regexp_replace(hero_background_image,    '^https://[a-z0-9]+\.supabase\.co/storage/', :'ny'),
  reviews_background_image = regexp_replace(reviews_background_image, '^https://[a-z0-9]+\.supabase\.co/storage/', :'ny');
SQL

# Til en variabel først, så en feil i spørringen stopper skriptet.
referanser=$(sql -tA < filreferanser.sql)
[ -n "$referanser" ] || { echo "Databasen viser ikke til noen filer. Er den importert?" >&2; exit 1; }
mangler=0
while IFS= read -r sti; do
    [ -f "$ROT/filer/$sti" ] || { echo "MANGLER: $sti" >&2; mangler=1; }
done <<< "$referanser"
[ $mangler = 0 ] || exit 1
echo "$(find "$ROT/filer" -type f | wc -l) filer på plass, og alle $(wc -l <<< "$referanser") filer databasen viser til finnes"
