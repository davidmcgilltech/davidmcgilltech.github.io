# davidmcgill.tech snapshot (Oracle for the Astro migration)

Taken: 2026-12-05 ~19:50 UTC. Read only: nothing was pushed, deployed or submitted.

## What this is
- `source/` : every file in davidmcgilltech/davidmcgilltech.github.io at commit
  4e89afd72d2b22eed3fe2eea728459ebf5392c88 (2026-12-01 21:56 -0600,
  "Fit the blog headline on two lines and keep the nav on one row at 320px"),
  branch copilot/check-website-accessibility (the repo's default branch).
- `source-sha256.txt` : SHA-256 of every file in source/.
- `repo-history.bundle` : git bundle of the last 112 commits (restore with
  `git clone repo-history.bundle`).
- `live-checks/` : two viewport screenshots from the live site taken during the check.

## The live site is this repo
- Host: GitHub Pages (CNAME = davidmcgill.tech, Jekyll with jekyll-theme-minimal),
  with Cloudflare in front (Cloudflare-managed robots.txt block).
- No HTML page has Jekyll front matter, so Pages serves the HTML, CSS and JS byte for byte.
- Checked live on 2026-12-05: /, /resume/, /pics and /workshop show the shared
  header added on Dec 1 (commit 2f88155); /assets/forms.js live matches the repo
  text, including the Dec 1 field-error code; the workshop title on live is
  "AI Workshop and Course for Small Business Owners | Oklahoma City", same as the repo.

## Facts for the migration prompt (Phase 0)
- Forms: assets/forms.js posts JSON to https://learn.davidmcgill.tech
  (/api/public/contact, /api/public/reservations; seat count from
  GET /api/public/workshops/ai-workflows). Cloudflare Turnstile protects both.
  That backend lives in the davidmcgilltech/davidmcgill-learn repo, not here.
- Payment widget: none any more. The PayPal checkout demo was removed on Dec 1.
- Analytics: Universal Analytics tag UA-65945589-1 on every page (Google retired
  UA in 2024, so it likely records nothing).
- Fonts: Google Fonts (IBM Plex Mono, IBM Plex Sans, Space Grotesk).
- Pages in the sitemap: /, /workshop/, /resume/, /blog/, /pics.html.
- Also publicly served (GitHub Pages publishes everything not excluded):
  /email.html (old Firebase auth example), /ledgr-oauth.html (Plaid OAuth relay
  for ledgr, still live), /README.md, /ACCESSIBILITY.md, /resume/README.md,
  /package.json, /tests/*.js, and "ASG Futures-Delay-Postponed.mp4".
- GitHub Pages also serves extensionless URLs: /pics and /workshop return 200.

## Not captured
- Raw live HTTP responses and headers: this session's network can't reach
  davidmcgill.tech directly, so the live check was by browser, not byte capture.
  The parity harness should record headers, HAR and full-page screenshots itself.
- The 404 page and redirect behavior.
- /email.html, /ACCESSIBILITY.html and /favicon.svg weren't confirmed live (fetch limits).

## Dec 19 update
`source/` in this branch is commit 5549092 (adds PRs #9 and #10 on the home page:
title "Custom Software Development in Oklahoma City | McGill Technologies" and a
tap-to-call phone link in the contact section and footer). The Dec 5 snapshot
files and hashes stay in the project folder.
