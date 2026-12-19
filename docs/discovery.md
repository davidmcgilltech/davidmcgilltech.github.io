# Phase 0 discovery (Dec 19, 2026)

Oracle: commit 5549092 on `copilot/check-website-accessibility` (the Dec 5 snapshot at 4e89afd plus PRs #9 and #10: new home title, tap-to-call phone link). Files are in `parity/oracle/source/` with `MANIFEST.md`.

## Pages
`/`, `/workshop/`, `/blog/`, `/resume/`, `/pics.html` (all in sitemap.xml).

## Script and style hosts
- fonts.googleapis.com, fonts.gstatic.com: every page.
- www.googletagmanager.com (gtag.js, `UA-65945589-1`): every page. Replaced by GA4 (see INTENTIONAL_DIVERGENCES.md).
- tag.getdrip.com (Drip, account script): home page only, injected by an inline script at the end of the body. Not in the original inventory. Carried over unchanged.
- challenges.cloudflare.com (Turnstile): loaded by assets/forms.js on first focus of a form.
- learn.davidmcgill.tech: form API (contact, reservations, seat count).
- cdn.plaid.com: ledgr-oauth.html only.

## URL behavior (checked live by browser, Dec 19)
- `/ACCESSIBILITY.md` serves the raw Markdown. `/ACCESSIBILITY.html` also exists, rendered by Jekyll with the GitHub "minimal" theme (same for the READMEs).
- Unknown paths return GitHub's branded 404 page.
- `/pics` returns the About page (Dec 5 check). Directory paths without a slash redirect to the slash form (GitHub Pages default; emulated in `parity/oracle-server.mjs`).

## Not captured from here
This build environment cannot reach davidmcgill.tech over HTTP, and has no browser for Playwright. So the HTTP checks ran against an emulation of GitHub Pages over the Oracle files, and the browser checks (screenshots, forms, Turnstile, axe) run in GitHub Actions. Set `ORACLE_URL=https://davidmcgill.tech` to run `parity/run.mjs` against the live site.
