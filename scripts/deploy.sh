#!/usr/bin/env bash
# Deploy davidmcgill.tech (Astro) to Cloudflare Workers.
#
#   bash scripts/deploy.sh preview      upload a preview version (production untouched)
#   bash scripts/deploy.sh production   deploy to the davidmcgill-tech Worker
#
# Needs: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment.
# Production also needs PUBLIC_GA4_ID (your G- measurement ID). Neither mode
# touches DNS or attaches davidmcgill.tech; that is the cutover step in
# docs/cutover.md.
set -euo pipefail
cd "$(dirname "$0")/.."

MODE="${1:-}"
PLACEHOLDER="G-XXXXXXXXXX"
export WRANGLER_SEND_METRICS=false

case "$MODE" in
  preview|production) ;;
  *) echo "Usage: bash scripts/deploy.sh preview|production" >&2; exit 2 ;;
esac

: "${CLOUDFLARE_API_TOKEN:?Set CLOUDFLARE_API_TOKEN (Workers Scripts: Edit)}"
: "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID}"

if [[ "$MODE" == "preview" ]]; then
  # Previews never carry the real analytics ID.
  unset PUBLIC_GA4_ID
else
  if [[ -z "${PUBLIC_GA4_ID:-}" || "${PUBLIC_GA4_ID}" == "$PLACEHOLDER" ]]; then
    echo "PUBLIC_GA4_ID is not set to your real GA4 measurement ID (G-...)." >&2
    echo "Set it, or re-run with ALLOW_GA4_PLACEHOLDER=1 to ship without analytics." >&2
    [[ "${ALLOW_GA4_PLACEHOLDER:-}" == "1" ]] || exit 1
  fi
fi

echo "==> Installing dependencies"
npm ci --no-audit --no-fund

echo "==> Building"
rm -rf dist
npx astro build

echo "==> Parity checks (HTTP, SEO head, DOM, links, bytes, analytics)"
npx wrangler dev --local --port 8788 --ip 127.0.0.1 >/tmp/wrangler-dev.log 2>&1 &
DEV_PID=$!
trap 'kill $DEV_PID 2>/dev/null || true' EXIT
for _ in $(seq 1 30); do curl -sf -o /dev/null http://127.0.0.1:8788/ && break; sleep 1; done
node parity/run.mjs
kill $DEV_PID 2>/dev/null || true

if [[ "$MODE" == "preview" ]]; then
  echo "==> Uploading a preview version (does not change what production serves)"
  npx wrangler versions upload --message "preview $(git rev-parse --short HEAD 2>/dev/null || echo local)"
  exit 0
fi

echo
echo "About to deploy the davidmcgill-tech Worker to production."
echo "  Commit:  $(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
echo "  GA4 ID:  ${PUBLIC_GA4_ID:-$PLACEHOLDER}"
echo "  This does not move davidmcgill.tech; see docs/cutover.md for that."
read -r -p "Type 'deploy' to continue: " answer
[[ "$answer" == "deploy" ]] || { echo "Cancelled."; exit 1; }
npx wrangler deploy
