#!/usr/bin/env bash
# Point davidmcgill.tech at the new Worker. Run this only after a production
# deploy has passed the parity checks and you have looked at the preview.
#
# Before running: in Cloudflare DNS for davidmcgill.tech, delete the records that
# point at GitHub Pages (the apex A/AAAA or CNAME to davidmcgilltech.github.io).
# Cloudflare will not attach a Worker custom domain while those exist.
# To undo: remove the custom domain in Workers > davidmcgill-tech > Settings >
# Domains, and restore the GitHub Pages DNS records.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${CLOUDFLARE_API_TOKEN:?Set CLOUDFLARE_API_TOKEN (needs Workers Scripts: Edit and Zone DNS: Edit)}"
: "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID}"
: "${PUBLIC_GA4_ID:?Set PUBLIC_GA4_ID to your real G- measurement ID}"
export WRANGLER_SEND_METRICS=false

npm ci --no-audit --no-fund
rm -rf dist && npx astro build
echo
echo "This attaches davidmcgill.tech to the davidmcgill-tech Worker. Visitors will be"
echo "served by Cloudflare Workers instead of GitHub Pages within a few minutes."
read -r -p "Type 'cutover' to continue: " answer
[[ "$answer" == "cutover" ]] || { echo "Cancelled."; exit 1; }
npx wrangler deploy --config wrangler.cutover.jsonc
echo "Done. Check https://davidmcgill.tech/, /workshop/, /pics.html and both forms,"
echo "then turn off GitHub Pages in the repo settings once you are happy."
