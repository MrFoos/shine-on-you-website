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
chown -R 1000:1000 "$arb"; find "$arb" -type d -exec chmod 755 {} +; find "$arb" -type f -exec chmod 644 {} +
cp -a --update=none "$arb/." "$ROT/filer/"
avvik=$(cd "$arb" && find . -type f -print0 | xargs -0 sha256sum | (cd "$ROT/filer" && sha256sum -c --quiet 2>&1) || true)
[ -z "$avvik" ] || { echo "Filer som avviker fra arkivet:" >&2; echo "$avvik" >&2; exit 1; }

# Bakgrunnsbildene er lagret som full adresse. Triggerne slås av, så rettingen
# ikke havner i endringsloggen som om noen hadde redigert.
sql -q --single-transaction -v ny="$NY/storage/" <<'SQL'
set local session_replication_role = replica;
update settings set
  hero_background_image    = regexp_replace(hero_background_image,    '^https://[a-z0-9]+\.supabase\.co/storage/', :'ny'),
  reviews_background_image = regexp_replace(reviews_background_image, '^https://[a-z0-9]+\.supabase\.co/storage/', :'ny');
SQL

mangler=0
while IFS= read -r sti; do
    [ -z "$sti" ] || [ -f "$ROT/filer/$sti" ] || { echo "MANGLER: $sti" >&2; mangler=1; }
done < <(sql -tA <<'SQL'
select 'gallery/'||storage_path from gallery
union all select 'members/'||storage_path from members where storage_path is not null
union all select 'presskit/'||storage_path from presskit_files
union all select 'media/'||storage_path from media_items where storage_path is not null
union all select 'media/'||preview_path from media_items where preview_path is not null
union all select split_part(hero_background_image,'/object/public/',2) from settings
union all select split_part(reviews_background_image,'/object/public/',2) from settings;
SQL
)
[ $mangler = 0 ] || exit 1
echo "$(find "$ROT/filer" -type f | wc -l) filer på plass, og alle filer databasen viser til finnes"
