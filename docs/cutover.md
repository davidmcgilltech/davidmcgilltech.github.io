# Going live (David's steps)

Each step is a script that stops for your typed OK. Nothing runs on its own.
Run them from your clone of the repo on the `astro-migration` branch. Cloudflare
sign-in is `wrangler login` (the scripts open it), or CLOUDFLARE_API_TOKEN if set.

1. **Deploy the Worker** (workers.dev only, davidmcgill.tech untouched):
   `ALLOW_NO_GA4=1 bash scripts/deploy.sh production`
   It builds, runs the parity checks, deploys after you type `deploy`, and checks the workers.dev address.
2. **Cut over** (davidmcgill.tech moves to the Worker):
   `ALLOW_NO_GA4=1 bash scripts/cutover.sh`
   It checks the Worker is deployed, shows the davidmcgill.tech and www records, saves them to `backups/`, and waits for you to type `cutover`. Wrangler then lists the apex records that point at GitHub Pages and asks before replacing them. Mail (MX) and other records are not touched, and www is left as it is.
3. **Merge** the pull request once the live pages and both forms check out.
4. **Turn off GitHub Pages** in the repo settings after the merge.

With a GA4 ID later, use `PUBLIC_GA4_ID=G-...` in place of `ALLOW_NO_GA4=1` and re-run step 1.

**Undo the cutover:** `bash scripts/cutover-undo.sh backups/dns-davidmcgill.tech-<time>.json`. It detaches davidmcgill.tech from the Worker and recreates the saved records, after you type `undo`. Restoring DNS needs DNS: Edit; if your wrangler login can't, set CLOUDFLARE_API_TOKEN to a token with Zone: Read, DNS: Edit and Workers Scripts: Edit.

The form backend (learn.davidmcgill.tech) keeps working: the site's origin, davidmcgill.tech, doesn't change.
