#!/usr/bin/env bash
# Undo scripts/cutover.sh: detach davidmcgill.tech from the Worker and restore
# the DNS records saved before the cutover.
#
#   bash scripts/cutover-undo.sh backups/dns-davidmcgill.tech-YYYYMMDD-HHMMSS.json
#
# Restoring DNS needs DNS: Edit. If your wrangler login can't, set
# CLOUDFLARE_API_TOKEN to a token with Zone: Read, DNS: Edit and Workers Scripts: Edit.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/cf-auth.sh
BACKUP="${1:?Usage: bash scripts/cutover-undo.sh backups/dns-davidmcgill.tech-....json}"
DOMAIN="davidmcgill.tech"

cf_login
CF_TOKEN="$(cf_token)"
ZONE_JSON="$(cf_api GET "/zones?name=$DOMAIN")"
ZONE_ID="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).result?.[0]?.id??"")' "$ZONE_JSON")"
ACCOUNT_ID="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).result?.[0]?.account?.id??"")' "$ZONE_JSON")"

echo "Records to restore from $BACKUP:"
node -e 'for (const r of JSON.parse(require("fs").readFileSync(process.argv[1]))) console.log(`  ${r.type.padEnd(6)} ${r.name.padEnd(24)} ${r.content}`)' "$BACKUP"
read -r -p "Type 'undo' to detach $DOMAIN from the Worker and restore these: " answer
[[ "$answer" == "undo" ]] || { echo "Cancelled. Nothing changed."; exit 1; }

DOMAINS="$(cf_api GET "/accounts/$ACCOUNT_ID/workers/domains?hostname=$DOMAIN")"
for id in $(node -e 'for (const d of JSON.parse(process.argv[1]).result ?? []) console.log(d.id)' "$DOMAINS"); do
  cf_api DELETE "/accounts/$ACCOUNT_ID/workers/domains/$id" >/dev/null && echo "Detached $DOMAIN from the Worker."
done

CURRENT="$(cf_api GET "/zones/$ZONE_ID/dns_records?per_page=100")"
node -e '
  const [backup, current] = [JSON.parse(require("fs").readFileSync(process.argv[1])), JSON.parse(process.argv[2]).result];
  const have = (r) => current.some((c) => c.type === r.type && c.name === r.name && c.content === r.content);
  for (const r of backup.filter((r) => !have(r))) console.log(JSON.stringify({ type: r.type, name: r.name, content: r.content, ttl: r.ttl, proxied: r.proxied, priority: r.priority, comment: r.comment }));
' "$BACKUP" "$CURRENT" | while read -r rec; do
  out="$(cf_api POST "/zones/$ZONE_ID/dns_records" "$rec")"
  node -e 'const r=JSON.parse(process.argv[1]);console.log(r.success?`Restored ${r.result.type} ${r.result.name} ${r.result.content}`:`Failed: ${JSON.stringify(r.errors)}`)' "$out"
done
echo "Done. GitHub Pages serves $DOMAIN again once DNS settles (a few minutes)."
