// Browser parity checks: screenshots, both forms against stubs, Turnstile,
// seat count, axe. Oracle and Target are both served on 127.0.0.1, so
// assets/forms.js runs in its LOCAL mode: API at localhost:8787 (stubbed
// below, never the real learn.davidmcgill.tech) and Turnstile's test key.
// Synthetic data only.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { startOracle } from './oracle-server.mjs';

const cfg = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
const ORACLE = process.env.ORACLE_LOCAL_URL ?? 'http://127.0.0.1:8790';
const TARGET = process.env.TARGET_URL ?? 'http://127.0.0.1:8788';
const SIDES = { oracle: ORACLE, target: TARGET };

let server;
test.beforeAll(async () => { if (!process.env.ORACLE_LOCAL_URL) server = await startOracle(new URL('./oracle/source', import.meta.url).pathname, 8790); });
test.afterAll(async () => server?.close());

const FAKE_TURNSTILE = `window.turnstile = {
  render(el, opts) { const d = document.createElement('div'); d.className = 'cf-turnstile-stub';
    d.dataset.sitekey = opts.sitekey; d.dataset.theme = opts.theme; d.style.cssText = 'width:300px;height:65px'; el.append(d); return 'w1'; },
  getResponse() { return 'stub-token'; }, reset() {} };`;

/** Route all third parties: analytics and Drip blocked, Turnstile and the form API stubbed. */
async function stub(page, api = {}) {
  const seen = [];
  await page.route(/googletagmanager\.com|getdrip\.com|google-analytics\.com/, (r) => r.abort());
  await page.route(/learn\.davidmcgill\.tech/, (r) => { seen.push('LIVE-BACKEND-CALL'); return r.abort(); });
  await page.route(/challenges\.cloudflare\.com/, (r) =>
    api.turnstileFails ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: FAKE_TURNSTILE }));
  await page.route('http://localhost:8787/**', async (r) => {
    const req = r.request(); const url = new URL(req.url());
    if (req.method() === 'GET') {
      return r.fulfill({ json: api.seats ?? { seatsTotal: 12, seatsLeft: 5 } });
    }
    const body = JSON.parse(req.postData() ?? '{}');
    seen.push({ method: req.method(), path: url.pathname, type: req.headers()['content-type'], keys: Object.keys(body).sort(), workshop: body.workshop ?? null, token: body.turnstileToken });
    return api.fail ? r.fulfill({ status: 400, json: { error: 'Stubbed failure.' } }) : r.fulfill({ json: api.reply ?? { ok: true } });
  });
  return seen;
}

async function snapshotForm(page, sel) {
  return page.evaluate((s) => {
    const root = document.querySelector(s)?.closest('main') ?? document.body;
    const q = (x) => [...root.querySelectorAll(x)];
    return {
      errors: q('.field-error').map((n) => [n.id, n.textContent]),
      invalid: q('[aria-invalid="true"]').map((n) => n.id),
      status: q('[data-status]').map((n) => [n.className, n.textContent]),
      done: q('.notice.done').map((n) => n.textContent.replace(/\s+/g, ' ').trim()),
      seats: q('[data-seat-row] .seat').map((n) => n.className).join(','),
      seatLabel: document.querySelector('[data-seat-row]')?.getAttribute('aria-label') ?? null,
      seatText: document.querySelector('[data-seat-count]')?.textContent ?? null,
      seatsHidden: document.querySelector('[data-seats]')?.hidden ?? null,
      button: document.querySelector('[data-submit]')?.textContent ?? null,
      turnstile: q('.cf-turnstile-stub').map((n) => [n.dataset.sitekey, n.dataset.theme]),
      focused: document.activeElement?.id || document.activeElement?.className || null,
    };
  }, sel);
}

async function fill(page, form) {
  for (const f of await page.locator(`${form} input[required], ${form} textarea[required]`).all()) {
    const type = await f.getAttribute('type');
    await f.fill(type === 'email' ? 'parity@example.invalid' : 'Parity Test');
  }
}

const FORMS = [
  { page: '/', form: '#contact-form' },
  { page: '/workshop/', form: '#reserve-form' },
];
const SCENARIOS = {
  empty: { api: {}, run: async (p, f) => { await p.locator(`${f} button[type=submit]`).click(); } },
  badEmail: { api: {}, run: async (p, f) => { await fill(p, f); await p.locator(`${f} input[type=email]`).fill('parity@'); await p.locator(`${f} button[type=submit]`).click(); } },
  success: { api: {}, run: async (p, f) => { await fill(p, f); await p.locator(`${f} button[type=submit]`).click(); await p.waitForSelector('.notice.done'); } },
  serverError: { api: { fail: true }, run: async (p, f) => { await fill(p, f); await p.locator(`${f} button[type=submit]`).click(); await p.waitForFunction(() => document.querySelector('[data-status]')?.textContent.includes('Stubbed')); } },
  honeypot: { api: {}, run: async (p, f) => { await fill(p, f); await p.locator(`${f} [name=website]`).fill('bot', { force: true }); await p.locator(`${f} button[type=submit]`).click(); await p.waitForTimeout(500); } },
  turnstileDown: { api: { turnstileFails: true }, run: async (p, f) => { await p.locator(`${f} input`).first().focus(); await p.waitForTimeout(500); } },
  waitlist: { only: '/workshop/', api: { reply: { status: 'waitlist' } }, run: async (p, f) => { await fill(p, f); await p.locator(`${f} button[type=submit]`).click(); await p.waitForSelector('.notice.done'); } },
  seatsFull: { only: '/workshop/', api: { seats: { seatsTotal: 12, seatsLeft: 0 } }, run: async (p) => { await p.waitForSelector('[data-seats]:not([hidden])'); } },
};

for (const { page: path, form } of FORMS) {
  for (const [name, sc] of Object.entries(SCENARIOS)) {
    if (sc.only && sc.only !== path) continue;
    test(`forms ${path} ${name}`, async ({ browser }) => {
      const result = {};
      for (const [side, base] of Object.entries(SIDES)) {
        const ctx = await browser.newContext({ timezoneId: 'America/Chicago', locale: 'en-US' });
        const page = await ctx.newPage();
        const seen = await stub(page, sc.api);
        await page.goto(new URL(path, base).href);
        if (path === '/workshop/' && name !== 'seatsFull') await page.waitForSelector('[data-seats]:not([hidden])');
        await sc.run(page, form);
        // Focusing a form starts an async Turnstile load; let it finish so both sides are read at rest.
        await page.waitForLoadState('networkidle');
        result[side] = { requests: seen, state: await snapshotForm(page, form) };
        await ctx.close();
      }
      expect(result.target.requests.includes('LIVE-BACKEND-CALL')).toBe(false);
      expect(result.target).toEqual(result.oracle);
    });
  }
}

test('no-JavaScript message matches', async ({ browser }) => {
  const out = {};
  for (const [side, base] of Object.entries(SIDES)) {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await page.goto(new URL('/', base).href);
    out[side] = await page.locator('noscript').allTextContents();
    await ctx.close();
  }
  expect(out.target).toEqual(out.oracle);
});

for (const path of cfg.pages) {
  test(`axe ${path}`, async ({ browser }) => {
    const ids = {};
    for (const [side, base] of Object.entries(SIDES)) {
      const ctx = await browser.newContext(); const page = await ctx.newPage();
      await stub(page); await page.goto(new URL(path, base).href);
      ids[side] = (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id).sort();
      await ctx.close();
    }
    expect(ids.target.filter((id) => !ids.oracle.includes(id))).toEqual([]);
  });

  for (const width of cfg.visualWidths) {
    test(`visual ${path} @${width}`, async ({ browser }, testInfo) => {
      const shoot = async (base) => {
        const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', timezoneId: 'America/Chicago', locale: 'en-US' });
        const page = await ctx.newPage();
        await stub(page);
        await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        const png = await page.screenshot({ fullPage: true, animations: 'disabled' });
        // Layout and font state at the moment of the screenshot, for diagnosing a diff.
        const info = await page.evaluate(() => {
          const path = (el) => { const p = []; for (let e = el; e && e !== document.body; e = e.parentElement) p.unshift(`${e.tagName.toLowerCase()}:${[...e.parentElement.children].indexOf(e)}`); return p.join('>'); };
          const layout = {};
          for (const el of document.body.querySelectorAll('*')) { const r = el.getBoundingClientRect(); layout[path(el)] = [Math.round(r.x), Math.round(r.y + scrollY), Math.round(r.width), Math.round(r.height)].join(','); }
          return { layout, fonts: [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.style}: ${f.status}`).sort() };
        });
        await ctx.close();
        return Object.assign(png, { info });
      };
      const shots = { oracle: await shoot(ORACLE), oracle2: await shoot(ORACLE), target: await shoot(TARGET) };
      const ctx = await browser.newContext(); const page = await ctx.newPage();
      const compare = (a, b) => page.evaluate(async ([a, b]) => {
        const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = `data:image/png;base64,${s}`; });
        const [ia, ib] = await Promise.all([load(a), load(b)]);
        if (ia.width !== ib.width || ia.height !== ib.height) return { size: `${ia.width}x${ia.height} -> ${ib.width}x${ib.height}`, ratio: 1 };
        const px = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
        const da = px(ia), db = px(ib); let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, maxDelta = 0, over100 = 0;
        for (let i = 0; i < da.length; i += 4) {
          const delta = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
          if (delta > 30) {
            n++; maxDelta = Math.max(maxDelta, delta); if (delta > 100) over100++; const p = i / 4, x = p % ia.width, y = Math.floor(p / ia.width);
            x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
          }
        }
        return { ratio: n / (ia.width * ia.height), box: n ? [x0, y0, x1, y1] : null, height: ia.height, pixels: n, maxDelta, over100 };
      }, [a.toString('base64'), b.toString('base64')]);
      const noise = await compare(shots.oracle, shots.oracle2);
      const diff = await compare(shots.oracle, shots.target);
      await ctx.close();
      if (diff.ratio > cfg.pixelThreshold) {
        const o = shots.oracle.info, t = shots.target.info;
        const moved = Object.keys(o.layout).filter((k) => o.layout[k] !== t.layout[k]).slice(0, 15).map((k) => `${k}: ${o.layout[k]} -> ${t.layout[k]}`);
        console.log(`[visual ${path} @${width}] elements that moved:\n  ${moved.join('\n  ') || '(none)'}`);
        console.log(`[visual ${path} @${width}] fonts oracle:\n  ${o.fonts.join('\n  ')}\nfonts target:\n  ${t.fonts.join('\n  ')}`);
        await testInfo.attach('oracle.png', { body: shots.oracle, contentType: 'image/png' });
        await testInfo.attach('oracle-again.png', { body: shots.oracle2, contentType: 'image/png' });
        await testInfo.attach('target.png', { body: shots.target, contentType: 'image/png' });
      }
      expect(diff.ratio, JSON.stringify({ diff, oracleVsItself: noise })).toBeLessThanOrEqual(cfg.pixelThreshold);
    });
  }
}
