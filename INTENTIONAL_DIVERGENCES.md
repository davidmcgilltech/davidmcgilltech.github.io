# Intentional divergences from the Oracle

Only David edits this file. Everything not listed here must match the Oracle.

| Item | Oracle (GitHub Pages) | Target (Astro on Workers) | Decided |
| --- | --- | --- | --- |
| Analytics tag | Universal Analytics `UA-65945589-1` (retired by Google in 2024) | GA4 Google tag when `PUBLIC_GA4_ID` is set at build time; no analytics tag at all until then | David, Dec 16 (GA4); Dec 19 (deploy without an ID) |
| `/README.md` | served | 404 | David, Dec 19 |
| `/package.json`, `/package-lock.json` | served | 404 | David, Dec 19 |
| `/tests/*` | served | 404 | David, Dec 19 |
| `/email.html` | served (old Firebase example) | 404 | David, Dec 19 |
| `/CNAME`, `/Gemfile`, `/_config.yml`, `/.codex/*` | GitHub Pages / Jekyll configuration | not published | build config, not content |

## Open, not decided yet (the Target does not match these today)

- **404 page.** The Oracle shows GitHub's branded "404 File not found" page. The Target returns a plain-text 404. David to choose: a site-styled 404 page, or plain.
- **Jekyll-rendered pages.** GitHub Pages also renders each Markdown file as a themed HTML page: `/ACCESSIBILITY.html`, `/README.html`, `/resume/README.html`. The Target serves the raw `.md` files only. David to choose whether any of these HTML versions should keep working.
