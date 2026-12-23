# Shared Cloudflare sign-in for deploy.sh, cutover.sh and cutover-undo.sh.
# Uses CLOUDFLARE_API_TOKEN if set, otherwise your `wrangler login` session.
cf_login() {
  if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]] && ! npx wrangler whoami 2>/dev/null | grep -q "associated with the email"; then
    echo "==> Signing in to Cloudflare (a browser window opens)"
    npx wrangler login
  fi
}
# Prints a bearer token for the Cloudflare API.
cf_token() {
  if [[ -n "${CLOUDFLARE_API_TOKEN:-}" ]]; then echo "$CLOUDFLARE_API_TOKEN"; return; fi
  npx wrangler auth token 2>/dev/null | grep -oE '[A-Za-z0-9._-]{30,}' | tail -1
}
# cf_api METHOD PATH [JSON]: calls the Cloudflare API and prints the JSON body.
cf_api() {
  local method="$1" path="$2" data="${3:-}"
  if [[ -n "$data" ]]; then
    curl -sS -X "$method" "https://api.cloudflare.com/client/v4$path" \
      -H "Authorization: Bearer $CF_TOKEN" -H "Content-Type: application/json" --data "$data"
  else
    curl -sS -X "$method" "https://api.cloudflare.com/client/v4$path" -H "Authorization: Bearer $CF_TOKEN"
  fi
}
