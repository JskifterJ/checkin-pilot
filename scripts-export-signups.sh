#!/usr/bin/env bash
# Print all presale signups as JSON lines. Run from repo root: bash scripts-export-signups.sh
set -euo pipefail
cd "$(dirname "$0")/landing"
vercel env pull .env.local --yes >/dev/null 2>&1
set -a; . ./.env.local; set +a; unset VERCEL_OIDC_TOKEN BLOB_STORE_ID
for p in $(vercel blob list --rw-token "$BLOB_READ_WRITE_TOKEN" 2>/dev/null | grep -o 'signups/[^ ]*\.json'); do
  vercel blob get "$p" --rw-token "$BLOB_READ_WRITE_TOKEN" 2>/dev/null; echo
done
