// Serves parity/oracle/source the way GitHub Pages served it (static files,
// /dir -> 301 /dir/, /page -> page.html, 404 otherwise). Used when the live
// site can't be reached; set ORACLE_URL to compare against the live site instead.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.xml': 'application/xml',
  '.md': 'text/markdown; charset=utf-8', '.json': 'application/json; charset=utf-8', '.mp4': 'video/mp4', '.ttf': 'font/ttf',
  '.ts': 'application/typescript' };
const HIDDEN = [/^\.codex\//, /^\.gitignore$/, /^Gemfile$/, /^_config\.yml$/, /^CNAME$/];

export function startOracle(root, port) {
  const isFile = async (p) => { try { return (await stat(p)).isFile(); } catch { return false; } };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^\/+/, '');
    const send = async (file) => {
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(await readFile(file));
    };
    if (HIDDEN.some((r) => r.test(rel)) || rel.startsWith('..')) { res.writeHead(404); return res.end('Not Found'); }
    const abs = join(root, rel);
    if (rel === '' || url.pathname.endsWith('/')) {
      if (await isFile(join(abs, 'index.html'))) return send(join(abs, 'index.html'));
    } else if (await isFile(abs)) {
      return send(abs);
    } else if (await isFile(join(abs, 'index.html'))) {
      res.writeHead(301, { Location: `${url.pathname}/` }); return res.end();
    } else if (await isFile(`${abs}.html`)) {
      return send(`${abs}.html`);
    }
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('Not Found');
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
