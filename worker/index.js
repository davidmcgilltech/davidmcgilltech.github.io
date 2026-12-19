// Reproduces GitHub Pages URL handling on top of Workers static assets.
// Assets with an exact path match are served before this code runs
// (html_handling: "none"), so this only sees misses:
//   /dir/        -> serve /dir/index.html            (200)
//   /dir         -> 301 to /dir/ when /dir/index.html exists
//   /page        -> serve /page.html when it exists   (200, like /pics today)
//   anything else -> 404
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const path = url.pathname;
    const asset = (p) => env.ASSETS.fetch(new Request(new URL(p, url), request));

    if (path.endsWith('/')) {
      const res = await asset(`${path}index.html`);
      if (res.ok) return res;
    } else {
      const dir = await asset(`${path}/index.html`);
      if (dir.ok) {
        return Response.redirect(`${url.origin}${path}/${url.search}`, 301);
      }
      const html = await asset(`${path}.html`);
      if (html.ok) return html;
    }
    return notFound(env, url, request);
  },
};

async function notFound(env, url, request) {
  const page = await env.ASSETS.fetch(new Request(new URL('/404.html', url), request));
  const body = page.ok ? page.body : 'Not Found';
  return new Response(body, {
    status: 404,
    headers: { 'Content-Type': page.ok ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8' },
  });
}
