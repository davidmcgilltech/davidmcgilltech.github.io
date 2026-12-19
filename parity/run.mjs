// Parity harness, HTTP + DOM + bytes. No browser needed; the browser checks
// (screenshots, forms, Turnstile, axe) live in parity/browser.spec.mjs.
//
//   ORACLE_URL  default: emulated GitHub Pages over parity/oracle/source
//               (set to https://davidmcgill.tech to compare against live)
//   TARGET_URL  default: http://127.0.0.1:8788 (wrangler dev --local)
//
// Output: parity/out/report.json and parity/out/fingerprints.txt
// Fingerprint line: page | check | locator | kind | delta
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { parse } from 'parse5';
import { startOracle } from './oracle-server.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const cfg = JSON.parse(await readFile(join(ROOT, 'parity/config.json'), 'utf8'));
const ORACLE_SRC = join(ROOT, 'parity/oracle/source');
const GA_RE = new RegExp(cfg.intentionalDivergences.analyticsIdPattern, 'g');

let oracleServer;
let ORACLE = process.env.ORACLE_URL;
if (!ORACLE) { oracleServer = await startOracle(ORACLE_SRC, 8790); ORACLE = 'http://127.0.0.1:8790'; }
const TARGET = process.env.TARGET_URL ?? 'http://127.0.0.1:8788';

const fps = [];
const passes = {};
const fp = (page, check, locator, kind, delta) => fps.push({ page, check, locator, kind, delta: String(delta) });
const pass = (check) => { passes[check] = (passes[check] ?? 0) + 1; };

const get = (base, path) => fetch(new URL(path, base), { redirect: 'manual' });
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
const isDropped = (rel) => cfg.intentionalDivergences.droppedFiles.some((d) => (d.endsWith('/') ? rel.startsWith(d) : rel === d));
const isHidden = (rel) => cfg.notPublishedByPages.some((d) => (d.endsWith('/') ? rel.startsWith(d) : rel === d));
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

// ---------- 1. HTTP ----------
const relLoc = (res, base) => { const l = res.headers.get('location'); return l ? new URL(l, base).pathname : ''; };
const ctype = (res) => (res.headers.get('content-type') ?? '').split(';')[0].trim();
for (const path of [...cfg.pages, ...cfg.urlVariants]) {
  const [o, t] = await Promise.all([get(ORACLE, path), get(TARGET, path)]);
  const okStatus = o.status === t.status;
  const okLoc = relLoc(o, ORACLE) === relLoc(t, TARGET);
  const okType = o.status >= 400 || ctype(o) === ctype(t);
  if (!okStatus) fp(path, 'http', 'status', 'mismatch', `${o.status} -> ${t.status}`);
  if (!okLoc) fp(path, 'http', 'location', 'mismatch', `${relLoc(o, ORACLE)} -> ${relLoc(t, TARGET)}`);
  if (!okType) fp(path, 'http', 'content-type', 'mismatch', `${ctype(o)} -> ${ctype(t)}`);
  if (okStatus && okLoc && okType) pass('http');
}

// ---------- helpers for DOM ----------
const text = async (base, path) => (await get(base, path)).text();
function walk(node, fn, depth = 0) { fn(node, depth); for (const c of node.childNodes ?? []) walk(c, fn, depth + 1); if (node.content) walk(node.content, fn, depth + 1); }
function attrs(n) { return Object.fromEntries((n.attrs ?? []).map((a) => [a.name, a.value])); }
function find(doc, pred) { const out = []; walk(doc, (n) => { if (n.tagName && pred(n)) out.push(n); }); return out; }
function textOf(n) { let s = ''; walk(n, (c) => { if (c.nodeName === '#text') s += c.value; }); return s; }
// Normalized token stream: whitespace collapsed, attributes sorted, analytics ID masked.
const isAnalytics = (n) => n.tagName === 'script' && (/googletagmanager\.com\/gtag\/js/.test(attrs(n).src ?? '') || /gtag\(/.test(textOf(n)));
function tokens(root) {
  const out = [];
  const skip = new Set(find(root, isAnalytics));
  walk(root, (n, d) => {
    if (skip.has(n) || (n.parentNode && skip.has(n.parentNode))) return;
    if (n.nodeName === '#text') { const v = n.value.replace(/\s+/g, ' ').trim(); if (v) out.push(`${d}|#text|${v.replace(GA_RE, 'GA_ID')}`); }
    else if (n.tagName) {
      const a = (n.attrs ?? []).filter((x) => !x.name.startsWith('data-astro')).map((x) => `${x.name}=${x.value.replace(GA_RE, 'GA_ID')}`).sort();
      out.push(`${d}|<${n.tagName}>|${a.join(' ')}`);
    }
  });
  return out;
}
const firstDiff = (a, b) => { const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return { i, o: a[i] ?? '(none)', t: b[i] ?? '(none)' }; return null; };

const ga4Id = process.env.PUBLIC_GA4_ID || null;
const internalLinks = new Set();
for (const page of cfg.pages) {
  const [oh, th] = await Promise.all([text(ORACLE, page), text(TARGET, page)]);
  const od = parse(oh), td = parse(th);
  const head = (d) => find(d, (n) => n.tagName === 'head')[0];
  const body = (d) => find(d, (n) => n.tagName === 'body')[0];

  // ---------- 2. SEO head ----------
  const seo = (d) => {
    const h = head(d);
    const meta = (name) => attrs(find(h, (n) => n.tagName === 'meta' && attrs(n).name === name)[0] ?? {}).content ?? null;
    const prop = find(h, (n) => n.tagName === 'meta' && /^(og|twitter):/.test(attrs(n).property ?? attrs(n).name ?? '')).map((n) => JSON.stringify(attrs(n))).sort();
    return {
      title: textOf(find(h, (n) => n.tagName === 'title')[0] ?? {}).trim(),
      description: meta('description'), viewport: meta('viewport'), robots: meta('robots'),
      canonical: attrs(find(h, (n) => n.tagName === 'link' && attrs(n).rel === 'canonical')[0] ?? {}).href ?? null,
      icons: find(h, (n) => n.tagName === 'link' && /icon/.test(attrs(n).rel ?? '')).map((n) => JSON.stringify(attrs(n))).sort(),
      lang: attrs(find(d, (n) => n.tagName === 'html')[0]).lang,
      social: prop,
      jsonld: find(h, (n) => n.tagName === 'script' && attrs(n).type === 'application/ld+json').map((n) => JSON.stringify(JSON.parse(textOf(n)))),
    };
  };
  const os = seo(od), ts = seo(td);
  let seoOk = true;
  for (const k of Object.keys(os)) if (JSON.stringify(os[k]) !== JSON.stringify(ts[k])) { seoOk = false; fp(page, 'seo', k, 'mismatch', `${JSON.stringify(os[k]).slice(0, 80)} -> ${JSON.stringify(ts[k]).slice(0, 80)}`); }
  if (seoOk) pass('seo');

  // ---------- 3. DOM (head + body, analytics ID masked) ----------
  for (const [part, pick] of [['head', head], ['body', body]]) {
    const a = tokens(pick(od)), b = tokens(pick(td));
    const d = firstDiff(a, b);
    if (d) fp(page, 'dom', `${part}[${d.i}]`, 'mismatch', `${d.o.slice(0, 90)} -> ${d.t.slice(0, 90)} (${a.length} vs ${b.length} nodes)`);
    else pass('dom');
  }

  // ---------- 5. links ----------
  const hrefs = (d) => find(d, (n) => (n.tagName === 'a' || n.tagName === 'link' || n.tagName === 'script' || n.tagName === 'img'))
    .map((n) => attrs(n).href ?? attrs(n).src).filter(Boolean);
  const ext = (list) => list.filter((h) => /^(https?:)?\/\//.test(h) && !/googletagmanager\.com\/gtag/.test(h)).map((h) => h.replace(GA_RE, 'GA_ID')).sort();
  if (JSON.stringify(ext(hrefs(od))) !== JSON.stringify(ext(hrefs(td)))) fp(page, 'links', 'external', 'mismatch', `${ext(hrefs(od)).length} -> ${ext(hrefs(td)).length}`);
  else pass('links');
  for (const h of hrefs(td)) if (!/^(https?:|\/\/|mailto:|tel:|#)/.test(h)) internalLinks.add(new URL(h, new URL(page, TARGET)).pathname);

  // ---------- 13. analytics ----------
  const tags = find(td, (n) => n.tagName === 'script' && /googletagmanager\.com\/gtag\/js/.test(attrs(n).src ?? ''));
  const uaLeft = /UA-65945589-1/.test(th);
  const cfgCall = (th.match(/gtag\('config', '([^']+)'\)/g) ?? []);
  if (uaLeft) fp(page, 'analytics', 'UA', 'leftover', 'UA-65945589-1 still present');
  else if (!ga4Id && (tags.length || cfgCall.length)) fp(page, 'analytics', 'gtag.js', 'unexpected', 'tag present but no PUBLIC_GA4_ID');
  else if (ga4Id && tags.length !== 1) fp(page, 'analytics', 'gtag.js', 'count', `${tags.length} tags`);
  else if (ga4Id && (!attrs(tags[0]).src.endsWith(`id=${ga4Id}`) || cfgCall.length !== 1 || !cfgCall[0].includes(ga4Id))) fp(page, 'analytics', 'gtag config', 'id', 'measurement ID not from build config');
  else pass('analytics');
}
for (const p of internalLinks) {
  const r = await get(TARGET, p);
  if (r.status !== 200) fp(p, 'links', 'internal', 'status', r.status); else pass('links');
}

// ---------- 6/11/12. bytes for every published Oracle file ----------
async function files(dir) { const out = []; for (const e of await readdir(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) out.push(...await files(p)); else out.push(p); } return out; }
const PAGES = new Set(cfg.pages.map((p) => (p.endsWith('/') ? `${p.slice(1)}index.html` : p.slice(1))));
for (const abs of await files(ORACLE_SRC)) {
  const rel = relative(ORACLE_SRC, abs);
  if (isHidden(rel) || PAGES.has(rel)) continue;
  const t = await get(TARGET, `/${enc(rel)}`);
  if (isDropped(rel)) { if (t.status === 404) pass('dropped'); else fp(`/${rel}`, 'dropped', 'status', 'should-404', t.status); continue; }
  if (t.status !== 200) { fp(`/${rel}`, 'assets', 'status', 'missing', t.status); continue; }
  const [a, b] = [await readFile(abs), Buffer.from(await t.arrayBuffer())];
  if (sha(a) !== sha(b)) fp(`/${rel}`, 'assets', 'sha256', 'bytes', `${a.length} -> ${b.length} bytes`); else pass('assets');
}

oracleServer?.close();
await mkdir(join(ROOT, 'parity/out'), { recursive: true });
const report = { oracle: process.env.ORACLE_URL ?? 'emulated GitHub Pages over parity/oracle/source', target: TARGET, ga4Id, passes, fingerprints: fps };
await writeFile(join(ROOT, 'parity/out/report.json'), JSON.stringify(report, null, 2));
await writeFile(join(ROOT, 'parity/out/fingerprints.txt'), fps.map((f) => [f.page, f.check, f.locator, f.kind, f.delta].join(' | ')).join('\n') + '\n');
console.log('passes:', passes);
console.log(fps.length ? `FINGERPRINTS (${fps.length}):\n` + fps.map((f) => `  ${f.page} | ${f.check} | ${f.locator} | ${f.kind} | ${f.delta}`).join('\n') : 'No fingerprints.');
process.exit(fps.length ? 1 : 0);
