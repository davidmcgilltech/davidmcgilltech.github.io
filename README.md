# davidmcgill.tech

McGill Technologies website, built with Astro and served by Cloudflare Workers static assets. This file is not published.

- `src/` pages, layout and components. `public/` files served as is (forms.js, style.css, images, ledgr-oauth.html, sitemap.xml).
- `worker/index.js` copies GitHub Pages URL handling (`/pics`, `/workshop` redirects).
- `parity/` the parity harness and the Oracle (the old GitHub Pages site at commit 5549092).
- `npm test` builds and runs the HTTP/DOM/bytes parity checks (needs `npm run preview` running). `npx playwright test` runs the browser checks.
- Deploying: `scripts/deploy.sh` and docs/cutover.md. Divergences from the old site: INTENTIONAL_DIVERGENCES.md.
