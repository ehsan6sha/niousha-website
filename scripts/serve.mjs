// A tiny local web server for looking at dist/.
// It serves the site under a sub-folder on purpose (default /portfolio/), the way a GitHub
// project site is served, so a link that only works at the site root shows up as broken here.
//   node scripts/serve.mjs [port] [base] [folder]
// folder defaults to dist; pass e.g. .tmp/e2e/n23 to look at one of the test sites.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', process.argv[4] || 'dist');
const port = Number(process.argv[2] || process.env.PORT || 4173);
const base = '/' + String(process.argv[3] || 'portfolio').replace(/^\/+|\/+$/g, '') + '/';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8',
};

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/' || url.pathname + '/' === base) { res.writeHead(302, { Location: base }); res.end(); return; }
  if (!url.pathname.startsWith(base)) { res.writeHead(404); res.end('Not found (the site lives under ' + base + ')'); return; }
  let rel = decodeURIComponent(url.pathname.slice(base.length));
  let file = path.join(root, rel);
  if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
  try {
    if ((await stat(file)).isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(302, { Location: url.pathname + '/' }); res.end(); return; }
      file = path.join(file, 'index.html');
    }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}).listen(port, () => console.log(`Serving ${path.basename(root)}/ at http://localhost:${port}${base}`));
