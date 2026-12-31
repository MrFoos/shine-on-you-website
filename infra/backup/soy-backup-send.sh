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
fullstendig() { gzip -t "$1" 2>/dev/null && zgrep -q "PostgreSQL database dump complete" "$1"; }

# Med eierskap (ikke --no-owner): auth må eies av soy_auth, ellers virker ikke
# innloggingen etter gjenoppretting.
# Samme mappe som de andre dumpene, så statussiden og Mac-backupen får den med.
ut="$KILDE/soydb-$(date +%Y%m%d-%H%M%S).sql.gz"
if docker exec soy-db-db-1 pg_dump -U postgres shineonyou 2>"$ARB/err" | gzip -9 > "$ut" && fullstendig "$ut"; then
    find "$KILDE" -type f -name 'soydb-*.sql.gz' -mtime +$DAGER -delete
else
    rm -f "$ut"
    feil+=("dump av soy-db: $(head -c 300 "$ARB/err")")
fi

# Opplastede filer. Er de like som sist, får forrige arkiv bare ny tid, så det
# ikke blir 14 like kopier her og på Mac-en.
FILER=/srv/shineonyou/filer
sum=$(cd "$FILER" && find . -type f -print0 | sort -z | xargs -0 -r sha256sum | sha256sum | cut -d' ' -f1)
forrige=$(ls -t "$KILDE"/soyfiler-*.tar.gz 2>/dev/null | head -1)
if [ -n "$forrige" ] && [ "$(cat "$KILDE/.soyfiler.sha256" 2>/dev/null)" = "$sum" ] && gzip -t "$forrige" 2>/dev/null; then
    touch "$forrige"
elif tar -czf "$ARB/filer.tar.gz" -C "$FILER" . 2>"$ARB/err" && mv "$ARB/filer.tar.gz" "$KILDE/soyfiler-$(date +%Y%m%d-%H%M%S).tar.gz"; then
    echo "$sum" > "$KILDE/.soyfiler.sha256"
    find "$KILDE" -type f -name 'soyfiler-*.tar.gz' -mtime +$DAGER -delete
else
    feil+=("arkiv av opplastede filer: $(head -c 300 "$ARB/err")")
fi

# Nyeste fil i hver serie. Er den eldre enn 26 timer, har jobben som lager den
# sviktet; den sendes likevel, men du får beskjed.
for serie in soydb soyfiler shineonyou shineonyou-storage tourledger umami; do
    fil=$(find "$KILDE" -maxdepth 1 -type f -name "$serie-[0-9]*.gz" -printf '%T@ %p\n' | sort -rn | head -1 | cut -d' ' -f2-)
    if [ -z "$fil" ]; then feil+=("$serie: ingen backup funnet"); continue; fi
    [ -n "$(find "$fil" -mmin +1560)" ] && feil+=("$serie: nyeste backup er for gammel")
    # Innholdet kontrolleres også, ikke bare alderen.
    if [ "$serie" = shineonyou-storage ]; then
        # Fasiten er fillisten i nattens Supabase-dump.
        dump=$(find "$KILDE" -maxdepth 1 -name 'shineonyou-[0-9]*.sql.gz' -printf '%T@ %p\n' | sort -rn | head -1 | cut -d' ' -f2-)
        venter=$(zcat "$dump" 2>/dev/null | awk '/^COPY storage\.objects /{f=1;next} /^\\\./{f=0} f{n++} END{print n+0}')
        har=$(tar -tzf "$fil" 2>/dev/null | grep -vc '/$')
        gzip -t "$fil" 2>/dev/null && [ "$har" -ge "$venter" ] && [ "$har" -gt 0 ] \
            || feil+=("$serie: arkivet har $har filer, men skal ha $venter")
    elif [ "$serie" = soyfiler ]; then
        venter=$(find "$FILER" -type f | wc -l)
        har=$(tar -tzf "$fil" 2>/dev/null | grep -vc '/$')
        [ "$har" -eq "$venter" ] || feil+=("$serie: arkivet har $har filer, men skal ha $venter")
    else
        fullstendig "$fil" || feil+=("$serie: dumpen er ufullstendig eller skadet")
    fi
    gpg --batch --quiet --homedir "$ARB" --trust-model always --compress-algo none \
        --recipient-file /etc/soy-backup/offentlig.asc \
        --output "$ARB/$DATO/$(basename "$fil").gpg" --encrypt "$fil" 2>"$ARB/err" \
        || feil+=("$serie: kryptering feilet: $(head -c 300 "$ARB/err")")
done

send() {
    rsync -rt --timeout=120 \
        -e "ssh -i /etc/soy-backup/id_ed25519 -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=/etc/soy-backup/known_hosts" \
        "$ARB/$DATO" "$MAAL:" 2>"$ARB/err" || feil+=("sending til VPS2: $(head -c 300 "$ARB/err")")
}
send
# Markøren går sist, og bare når alt over er i orden. VPS2 regner mapper uten den
# som ufullstendige.
if [ ${#feil[@]} -eq 0 ]; then
    (cd "$ARB/$DATO" && sha256sum -- *.gpg > KOMPLETT)
    send
fi

if [ ${#feil[@]} -gt 0 ]; then
    printf '%s\n' "${feil[@]}" >&2
    curl -s -m 20 -X POST "$NTFY_TOPIC" -H "Title: Backup til VPS2 feilet" \
        -H "Priority: urgent" -H "Tags: rotating_light" -d "$(printf '%s\n' "${feil[@]}")" > /dev/null
    exit 1
fi
echo "Sendt $(ls "$ARB/$DATO"/*.gpg | wc -l) filer, $(du -sh "$ARB/$DATO" | cut -f1)"
