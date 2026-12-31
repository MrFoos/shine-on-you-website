#!/usr/bin/env bash
# Lager .env med tilfeldige hemmeligheter. Overskriver aldri en som finnes.
set -euo pipefail
cd "$(dirname "$0")"
[ -e .env ] && { echo ".env finnes allerede"; exit 0; }
umask 077
b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
jwt() {
    local h p
    h=$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)
    # Ti år, som nøklene Supabase deler ut.
    p=$(printf '{"role":"%s","iss":"soy-db","iat":%s,"exp":%s}' "$1" "$(date +%s)" "$(($(date +%s) + 315360000))" | b64url)
    printf '%s.%s.%s' "$h" "$p" "$(printf '%s.%s' "$h" "$p" | openssl dgst -sha256 -hmac "$secret" -binary | b64url)"
}
secret=$(openssl rand -hex 32)
cat > .env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
SOY_API_PASSWORD=$(openssl rand -hex 24)
SOY_AUTH_PASSWORD=$(openssl rand -hex 24)
SOY_JWT_SECRET=$secret
SOY_ANON_KEY=$(jwt anon)
SOY_SERVICE_KEY=$(jwt service_role)
EOF
echo ".env opprettet"
