#!/usr/bin/env bash
# Point davidmcgill.tech at the new Worker. Run it after
# `bash scripts/deploy.sh production` has deployed and checked the Worker.
#
#   bash scripts/cutover.sh
#
# What it does, stopping for your typed OK before any change:
#   1. Signs in (CLOUDFLARE_API_TOKEN if set, otherwise `wrangler login`).
#   2. Checks the davidmcgill-tech Worker exists, and lists the A, AAAA and CNAME records for
#      davidmcgill.tech and www.davidmcgill.tech.
#   3. Saves those records to backups/ so scripts/cutover-undo.sh can restore them.
#   4. Attaches davidmcgill.tech to the Worker. Wrangler then shows the apex
#      records that point at GitHub Pages and asks before replacing them.
#   5. Checks the live pages.
# www.davidmcgill.tech is left as it is.
# Analytics: set PUBLIC_GA4_ID=G-... to include GA4, or ALLOW_NO_GA4=1 to go
# live without an analytics tag.
set -euo pipefail
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false
source scripts/cf-auth.sh

DOMAIN="davidmcgill.tech"
WORKER="davidmcgill-tech"

if [[ -z "${PUBLIC_GA4_ID:-}" && "${ALLOW_NO_GA4:-}" != "1" ]]; then
  echo "PUBLIC_GA4_ID is not set. Set it to your G- measurement ID, or re-run with" >&2
  echo "ALLOW_NO_GA4=1 to go live without an analytics tag." >&2
  exit 1
fi

cf_login
CF_TOKEN="$(cf_token)"
[[ -n "$CF_TOKEN" ]] || { echo "Could not get a Cloudflare token from wrangler. Set CLOUDFLARE_API_TOKEN." >&2; exit 1; }

echo "==> Looking up $DOMAIN"
ZONE_JSON="$(cf_api GET "/zones?name=$DOMAIN")"
ZONE_ID="$(node -e 'const z=JSON.parse(process.argv[1]);process.stdout.write(z.result?.[0]?.id??"")' "$ZONE_JSON")"
ACCOUNT_ID="$(node -e 'const z=JSON.parse(process.argv[1]);process.stdout.write(z.result?.[0]?.account?.id??"")' "$ZONE_JSON")"
[[ -n "$ZONE_ID" ]] || { echo "Zone $DOMAIN not found with this sign-in. It needs Zone: Read." >&2; exit 1; }
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-$ACCOUNT_ID}"

echo "==> Checking the $WORKER Worker is deployed"
SCRIPT_JSON="$(cf_api GET "/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/$WORKER/settings")"
if ! node -e 'process.exit(JSON.parse(process.argv[1]).success?0:1)' "$SCRIPT_JSON"; then
  echo "The $WORKER Worker isn't deployed in this account yet." >&2
  echo "Run: ALLOW_NO_GA4=1 bash scripts/deploy.sh production" >&2
  exit 1
fi

echo "==> Current DNS records"
RECORDS="$(cf_api GET "/zones/$ZONE_ID/dns_records?per_page=100")"
node -e 'const r=JSON.parse(process.argv[1]);if(!r.success){console.error("Could not read DNS records:",JSON.stringify(r.errors));process.exit(1)}' "$RECORDS" \
  || { echo "This sign-in can't read DNS. Set CLOUDFLARE_API_TOKEN with Zone: Read and DNS: Edit." >&2; exit 1; }
mkdir -p backups
BACKUP="backups/dns-$DOMAIN-$(date +%Y%m%d-%H%M%S).json"
node -e '
  const [json, domain] = process.argv.slice(1);
  const keep = JSON.parse(json).result.filter((r) => ["A", "AAAA", "CNAME"].includes(r.type) && (r.name === domain || r.name === `www.${domain}`))
    .map(({ id, type, name, content, ttl, proxied, priority, comment }) => ({ id, type, name, content, ttl, proxied, priority, comment }));
  process.stdout.write(JSON.stringify(keep, null, 2));
' "$RECORDS" "$DOMAIN" > "$BACKUP"
node -e 'for (const r of JSON.parse(require("fs").readFileSync(process.argv[1]))) console.log(`  ${r.type.padEnd(6)} ${r.name.padEnd(24)} ${r.content}${r.proxied ? "  (proxied)" : ""}`)' "$BACKUP"
echo "Saved a copy for undo: $BACKUP"

npm ci --no-audit --no-fund
rm -rf dist && npx astro build

echo
echo "This attaches $DOMAIN to the $WORKER Worker. Wrangler will list the $DOMAIN"
echo "records above that point at GitHub Pages and ask before replacing them."
echo "Visitors move from GitHub Pages to Cloudflare Workers within a few minutes."
echo "Undo: bash scripts/cutover-undo.sh $BACKUP"
read -r -p "Type 'cutover' to continue: " answer
[[ "$answer" == "cutover" ]] || { echo "Cancelled. Nothing changed."; exit 1; }
npx wrangler deploy --config wrangler.cutover.jsonc

echo "==> Checking the live site"
sleep 20
for p in / /workshop/ /blog/ /resume/ /pics.html /ledgr-oauth.html; do
  printf '  %-20s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' "https://$DOMAIN$p")"
done
echo "Done. Check both forms on https://$DOMAIN/, then tell Claude to merge the pull request."
echo "Turn off GitHub Pages only after the merge."
