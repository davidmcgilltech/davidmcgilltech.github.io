# Going live (David's steps)

Nothing here runs on its own. Each step waits for you.

1. **Secrets.** In GitHub, add repository secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, Zone DNS: Edit for davidmcgill.tech) and `CLOUDFLARE_ACCOUNT_ID`, and a repository variable `GA4_MEASUREMENT_ID` (your G- ID). Create a `production` environment with yourself as required reviewer.
2. **Preview.** Actions > Deploy > target `preview`. It builds, runs the parity checks and uploads a preview version. Production is untouched. Open the preview URL it prints.
3. **Production Worker.** Actions > Deploy > target `production` (waits for your approval). This publishes the Worker at its workers.dev address only. davidmcgill.tech still points at GitHub Pages.
4. **Cutover.** Delete the GitHub Pages DNS records for davidmcgill.tech in Cloudflare, then run `bash scripts/cutover.sh` locally. It attaches davidmcgill.tech to the Worker after you type `cutover`.
5. **Check, then retire Pages.** Check the five pages and both forms on davidmcgill.tech. When happy, turn off GitHub Pages in the repo settings.

Undo: remove the custom domain from the Worker in Cloudflare and restore the GitHub Pages DNS records.

Before step 3, the form backend (learn.davidmcgill.tech) must accept requests from davidmcgill.tech as it does today. The origin does not change, so no backend change is expected.
