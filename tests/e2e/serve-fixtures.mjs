// Builds the test sites and serves them under /site/<name>/ (a sub-folder, like a GitHub project site).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { buildFixtures, outRoot } from './fixtures.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.txt': 'text/plain',
};
const port = Number(process.env.E2E_PORT || 4174);

await buildFixtures();
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/ready') { res.writeHead(200); res.end('ok'); return; }
  if (!url.pathname.startsWith('/site/')) { res.writeHead(404); res.end('not found'); return; }
  let file = path.join(outRoot, decodeURIComponent(url.pathname.slice('/site/'.length)));
  if (!file.startsWith(outRoot)) { res.writeHead(403); res.end(); return; }
  try {
    if ((await stat(file)).isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(302, { Location: url.pathname + '/' }); res.end(); return; }
      file = path.join(file, 'index.html');
    }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('not found');
  }
}).listen(port, () => console.log('fixtures ready on ' + port));
