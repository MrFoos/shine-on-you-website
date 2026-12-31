#!/usr/bin/env bash
# VPS2, hver dag: sletter mottatte backupmapper eldre enn 14 dager, og varsler
# hvis det ikke har kommet noe nytt på to døgn. Avsenderen kan ikke slette selv.
set -uo pipefail

. /etc/soy-backup/env            # NTFY_TOPIC
INN=/srv/soybackup/inn
grense=$(date -d '14 days ago' +%Y-%m-%d)
mapper=$(find "$INN" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | grep -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' | sort)

# Lås alt eldre enn i dag, så en kompromittert VPS1 ikke kan overskrive gamle kopier.
# rrsync nekter avsenderen å slette, men ikke å overskrive.
idag=$(date +%Y-%m-%d)
while read -r m; do
    [[ -n "$m" && "$m" < "$idag" ]] && chown -hR root:root "$INN/$m" && chmod -R go-w "$INN/$m"
done <<< "$mapper"

# De sju nyeste blir alltid liggende, så kopiene ikke forsvinner hvis sendingen stopper.
printf '%s\n' "$mapper" | head -n -7 | while read -r m; do
    [[ -n "$m" && "$m" < "$grense" ]] && rm -rf "${INN:?}/$m"
done

nyeste=$(printf '%s\n' "$mapper" | tail -1)
if [[ "$nyeste" < "$(date -d '2 days ago' +%Y-%m-%d)" ]]; then
    curl -s -m 20 -X POST "$NTFY_TOPIC" -H "Title: Ingen ny backup fra VPS1" \
        -H "Priority: urgent" -H "Tags: rotating_light" \
        -d "Nyeste backup på VPS2 er fra ${nyeste:-aldri}." > /dev/null
    exit 1
fi
