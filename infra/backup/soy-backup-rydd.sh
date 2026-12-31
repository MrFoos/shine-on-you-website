#!/usr/bin/env bash
# VPS2, hver dag: låser og rydder mottatte backupmapper, og varsler hvis nattens
# backup mangler to netter på rad. Avsenderen kan ikke slette selv.
# Bare mapper med KOMPLETT regnes som gode; den sendes sist, når alt er kontrollert.
set -uo pipefail

. /etc/soy-backup/env            # NTFY_TOPIC
INN=/srv/soybackup/inn
idag=$(date +%F)
grense=$(date -d '14 days ago' +%F)
varsler=()

komplette=(); eldre=()
while read -r m; do
    [ -n "$m" ] || continue
    if [[ "$m" > "$idag" ]]; then
        varsler+=("Mappen $m har en dato fram i tid. Den er ignorert og må sjekkes for hånd.")
        continue
    fi
    [ -s "$INN/$m/KOMPLETT" ] && komplette+=("$m")
    if [[ "$m" < "$idag" ]]; then
        # En kompromittert VPS1 skal ikke kunne overskrive gamle kopier. rrsync
        # nekter avsenderen å slette, men ikke å overskrive.
        chown -hR root:root "$INN/$m" && chmod -R go-w "$INN/$m"
        eldre+=("$m")
    fi
done < <(find "$INN" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | grep -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' | sort)

# De sju nyeste komplette blir alltid liggende, uansett alder.
behold=" ${komplette[*]: -7} "
[ ${#komplette[@]} -lt 7 ] && behold=" ${komplette[*]} "
for m in "${eldre[@]}"; do
    [[ "$m" < "$grense" && "$behold" != *" $m "* ]] && rm -rf "${INN:?}/$m"
done

nyeste=""
[ ${#komplette[@]} -gt 0 ] && nyeste=${komplette[-1]}
if [[ "$nyeste" < "$(date -d '1 day ago' +%F)" ]]; then
    varsler+=("Nyeste komplette backup på VPS2 er fra ${nyeste:-aldri}.")
fi

if [ ${#varsler[@]} -gt 0 ]; then
    printf '%s\n' "${varsler[@]}" >&2
    curl -s -m 20 -X POST "$NTFY_TOPIC" -H "Title: Problem med backup fra VPS1" \
        -H "Priority: urgent" -H "Tags: rotating_light" -d "$(printf '%s\n' "${varsler[@]}")" > /dev/null
    exit 1
fi
exit 0
