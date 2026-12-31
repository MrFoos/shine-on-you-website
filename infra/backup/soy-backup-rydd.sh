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

# Filarkiver sendes bare når de er endret, så KOMPLETT kan vise til en fil i en
# eldre mappe. Mappen er bare komplett hvis alt den viser til finnes.
komplett() {
    [ -s "$INN/$1/KOMPLETT" ] || return 1
    while read -r _ fil; do [ -s "$INN/$1/$fil" ] || return 1; done < "$INN/$1/KOMPLETT"
}
while read -r m; do
    [ -n "$m" ] || continue
    if [[ "$m" > "$idag" ]]; then
        varsler+=("Mappen $m har en dato fram i tid. Den er ignorert og må sjekkes for hånd.")
        continue
    fi
    if komplett "$m"; then komplette+=("$m")
    elif [ -s "$INN/$m/KOMPLETT" ]; then varsler+=("Mappen $m mangler filer den skal ha."); fi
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
# Arkiver som disse mappene viser til, beholdes også, men ikke resten av mappen de ligger i.
henvist=$(for m in "${komplette[@]}"; do
    [[ "$m" < "$grense" && "$behold" != *" $m "* ]] && continue
    sed -nE 's|^[0-9a-f]{64}  \.\./([0-9]{4}-[0-9]{2}-[0-9]{2}/[^/]+)$|\1|p' "$INN/$m/KOMPLETT"
done | sort -u)
for m in "${eldre[@]}"; do
    [[ "$m" < "$grense" && "$behold" != *" $m "* ]] || continue
    if grep -q "^$m/" <<< "$henvist"; then
        while IFS= read -r -d '' f; do
            grep -qxF "$m/${f##*/}" <<< "$henvist" || rm -f "$f"
        done < <(find "$INN/$m" -type f -print0)
    else
        rm -rf "${INN:?}/$m"
    fi
done

nyeste=""
[ ${#komplette[@]} -gt 0 ] && nyeste=${komplette[-1]}
if [[ "$nyeste" < "$(date -d '1 day ago' +%F)" ]]; then
    varsler+=("Nyeste komplette backup på VPS2 er fra ${nyeste:-aldri}.")
fi
if [ -n "$nyeste" ] && ! (cd "$INN/$nyeste" && sha256sum -c --quiet KOMPLETT) >/dev/null 2>&1; then
    varsler+=("Backupen fra $nyeste har filer som er endret eller skadet.")
fi
# Serveren deles med mange nettsider.
ledig=$(df -B1 --output=avail "$INN" | tail -1)
if [ "$ledig" -lt $((5 * 1024 ** 3)) ]; then
    varsler+=("VPS2 har bare $((ledig / 1024 ** 3)) GB ledig. Backupen tar $(du -sh "$INN" | cut -f1).")
fi

if [ ${#varsler[@]} -gt 0 ]; then
    printf '%s\n' "${varsler[@]}" >&2
    curl -s -m 20 -X POST "$NTFY_TOPIC" -H "Title: Problem med backup fra VPS1" \
        -H "Priority: urgent" -H "Tags: rotating_light" -d "$(printf '%s\n' "${varsler[@]}")" > /dev/null
    exit 1
fi
exit 0
