#!/usr/bin/env bash
# VPS1, hver natt: dumper den nye databasen, krypterer nyeste backup av alt og
# sender det til VPS2. Bare den offentlige nøkkelen ligger her, så verken VPS1
# eller VPS2 kan åpne kopiene. Gjenoppretting: se infra/backup/README.md.
#
# Varsler via ntfy KUN ved feil, som de andre backupjobbene.
set -uo pipefail
umask 077

. /etc/soy-backup/env            # NTFY_TOPIC, MAAL
KILDE=/var/backups/supabase
DAGER=14
DATO=$(date +%Y-%m-%d)
ARB=$(mktemp -d /var/tmp/soy-backup.XXXXXX)
trap 'rm -rf "$ARB"' EXIT
mkdir "$ARB/$DATO"

feil=()

# Samme mappe som de andre dumpene, så statussiden og Mac-backupen får den med.
ut="$KILDE/soydb-$(date +%Y%m%d-%H%M%S).sql.gz"
if docker exec soy-db-db-1 pg_dump -U postgres --no-owner shineonyou 2>"$ARB/err" | gzip -9 > "$ut" \
     && zgrep -q "PostgreSQL database dump complete" "$ut"; then
    find "$KILDE" -type f -name 'soydb-*.sql.gz' -mtime +$DAGER -delete
else
    rm -f "$ut"
    feil+=("dump av soy-db: $(head -c 300 "$ARB/err")")
fi

# Nyeste fil i hver serie. Er den eldre enn 26 timer, har jobben som lager den
# sviktet; den sendes likevel, men du får beskjed.
for serie in soydb shineonyou shineonyou-storage tourledger umami; do
    fil=$(find "$KILDE" -maxdepth 1 -type f -name "$serie-[0-9]*.gz" -printf '%T@ %p\n' | sort -rn | head -1 | cut -d' ' -f2-)
    if [ -z "$fil" ]; then feil+=("$serie: ingen backup funnet"); continue; fi
    [ -n "$(find "$fil" -mmin +1560)" ] && feil+=("$serie: nyeste backup er for gammel")
    gpg --batch --quiet --homedir "$ARB" --trust-model always --compress-algo none \
        --recipient-file /etc/soy-backup/offentlig.asc \
        --output "$ARB/$DATO/$(basename "$fil").gpg" --encrypt "$fil" 2>"$ARB/err" \
        || feil+=("$serie: kryptering feilet: $(head -c 300 "$ARB/err")")
done

rsync -rt --timeout=120 \
    -e "ssh -i /etc/soy-backup/id_ed25519 -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=/etc/soy-backup/known_hosts" \
    "$ARB/$DATO" "$MAAL:" 2>"$ARB/err" || feil+=("sending til VPS2: $(head -c 300 "$ARB/err")")

if [ ${#feil[@]} -gt 0 ]; then
    printf '%s\n' "${feil[@]}" >&2
    curl -s -m 20 -X POST "$NTFY_TOPIC" -H "Title: Backup til VPS2 feilet" \
        -H "Priority: urgent" -H "Tags: rotating_light" -d "$(printf '%s\n' "${feil[@]}")" > /dev/null
    exit 1
fi
echo "Sendt $(ls "$ARB/$DATO" | wc -l) filer, $(du -sh "$ARB/$DATO" | cut -f1)"
