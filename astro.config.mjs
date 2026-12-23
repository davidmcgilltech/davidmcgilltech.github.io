import { defineConfig } from 'astro/config';
import { rename, rmdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Astro writes src/pages/pics.html.astro to dist/pics.html/index.html in
// directory format. The Oracle serves it at /pics.html, so move it back.
const flatHtmlPages = {
  name: 'flat-html-pages',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const out = fileURLToPath(dir);
      for (const name of ['pics.html']) {
        await rename(`${out}${name}/index.html`, `${out}${name}.tmp`);
        await rmdir(`${out}${name}`);
        await rename(`${out}${name}.tmp`, `${out}${name}`);
      }
    },
  },
};

// Static output, one folder per page so /workshop/, /blog/ and /resume/ keep
// their trailing slashes. HTML is not compressed so the DOM stays close to the
// Oracle's for the parity normalizer.
export default defineConfig({
  site: 'https://davidmcgill.tech',
  output: 'static',
  compressHTML: false,
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  integrations: [flatHtmlPages],
});
