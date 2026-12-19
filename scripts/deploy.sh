#!/usr/bin/env bash
# Deploy davidmcgill.tech (Astro) to Cloudflare Workers.
#
#   bash scripts/deploy.sh preview      upload a preview version (production untouched)
#   bash scripts/deploy.sh production   deploy the davidmcgill-tech Worker (workers.dev only)
#
# Cloudflare sign-in: uses CLOUDFLARE_API_TOKEN if set, otherwise your
# `wrangler login` session (the script opens the login page if needed).
# Analytics: set PUBLIC_GA4_ID=G-... to include the GA4 tag. Without it the
# site ships with no analytics tag; production then needs ALLOW_NO_GA4=1.
# Neither mode touches DNS or davidmcgill.tech; that is scripts/cutover.sh.
set -euo pipefail
cd "$(dirname "$0")/.."

MODE="${1:-}"
export WRANGLER_SEND_METRICS=false

case "$MODE" in
  preview|production) ;;
  *) echo "Usage: bash scripts/deploy.sh preview|production" >&2; exit 2 ;;
esac

if [[ "$MODE" == "preview" ]]; then
  unset PUBLIC_GA4_ID   # previews never send analytics
elif [[ -z "${PUBLIC_GA4_ID:-}" ]]; then
  if [[ "${ALLOW_NO_GA4:-}" != "1" ]]; then
    echo "PUBLIC_GA4_ID is not set. Set it to your G- measurement ID, or re-run with" >&2
    echo "ALLOW_NO_GA4=1 to deploy without an analytics tag." >&2
    exit 1
  fi
  echo "Note: deploying with no analytics tag (ALLOW_NO_GA4=1)."
fi

echo "==> Installing dependencies"
npm ci --no-audit --no-fund

if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]] && ! npx wrangler whoami 2>/dev/null | grep -q "associated with the email"; then
  echo "==> Signing in to Cloudflare (a browser window opens)"
  npx wrangler login
fi

echo "==> Building"
rm -rf dist
npx astro build

echo "==> Parity checks against the old site (HTTP, SEO head, DOM, links, bytes, analytics)"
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
echo "About to deploy the davidmcgill-tech Worker."
echo "  Commit:  $(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
echo "  GA4 ID:  ${PUBLIC_GA4_ID:-none (no analytics tag)}"
echo "  It goes live at its workers.dev address only. davidmcgill.tech is not touched."
read -r -p "Type 'deploy' to continue: " answer
[[ "$answer" == "deploy" ]] || { echo "Cancelled."; exit 1; }
npx wrangler deploy | tee /tmp/wrangler-deploy.log

URL="$(grep -oE 'https://[a-zA-Z0-9.-]+\.workers\.dev' /tmp/wrangler-deploy.log | head -1 || true)"
if [[ -n "$URL" ]]; then
  echo "==> Checking the deployed Worker at $URL"
  TARGET_URL="$URL" node parity/run.mjs
  echo "Deployed and checked: $URL"
fi
