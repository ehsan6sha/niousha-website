// Checks a built site folder before it is published. Returns a list of problems; empty means safe.
// It exists so that a private file, a broken link or a leftover design-tool address can never
// reach the public site unnoticed.
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { LANGS, pageFileOf } from '../../src/pages.mjs';

const MAX_FILE = 2 * 1024 * 1024; // any single file
const MAX_PDF = 8 * 1024 * 1024; // the resume
const MAX_TOTAL = 200 * 1024 * 1024;
const FORBIDDEN = /\.(mp4|mov|avi|mkv|psd|ai|indd|zip|rar|7z|env|key|pem)$/i;
const URL_ATTRS = /\s(?:src|href|data-src|data-full|poster)="([^"]*)"/g;
const SET_ATTRS = /\s(?:srcset|data-srcset|data-fullset)="([^"]*)"/g;
const FONT_URL = /url\("([^"]+)"\)/g;

async function walk(dir, base = dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, base, out);
    else out.push({ rel: path.relative(base, full).split(path.sep).join('/'), full, size: (await stat(full)).size });
  }
  return out;
}

const isExternal = (u) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u);

export async function checkDist(dir) {
  const problems = [];
  let files;
  try { files = await walk(dir); } catch { return [`${dir} does not exist`]; }
  const present = new Set(files.map((f) => f.rel));

  for (const required of [...LANGS.map(pageFileOf), '.nojekyll']) {
    if (!present.has(required)) problems.push(`${required} is missing`);
  }

  let total = 0;
  for (const f of files) {
    total += f.size;
    if (FORBIDDEN.test(f.rel)) problems.push(`${f.rel} is a kind of file that must not be published`);
    const isPdf = /\.pdf$/i.test(f.rel);
    if (isPdf && !f.rel.startsWith('resume/')) problems.push(`${f.rel} is a PDF outside the resume folder`);
    const limit = isPdf ? MAX_PDF : MAX_FILE;
    if (f.size > limit) problems.push(`${f.rel} is larger than the ${Math.round(limit / 1048576)} MB limit (${(f.size / 1048576).toFixed(1)} MB)`);
  }
  if (total > MAX_TOTAL) problems.push(`the site is ${(total / 1048576).toFixed(0)} MB, over the ${MAX_TOTAL / 1048576} MB limit`);

  for (const f of files.filter((x) => x.rel.endsWith('.html'))) {
    const html = await readFile(f.full, 'utf8');
    const folder = path.posix.dirname(f.rel);
    const refs = [];
    for (const m of html.matchAll(URL_ATTRS)) refs.push(m[1]);
    for (const m of html.matchAll(SET_ATTRS)) for (const part of m[1].split(',')) refs.push(part.trim().split(/\s+/)[0]);
    for (const m of html.matchAll(FONT_URL)) refs.push(m[1]);
    if (html.includes('/_blob/')) problems.push(`${f.rel} still contains a design-tool image address (/_blob/)`);
    const seen = new Set();
    for (const raw of refs) {
      if (!raw || seen.has(raw)) continue;
      seen.add(raw);
      if (raw.startsWith('/') && !raw.startsWith('//')) { problems.push(`${f.rel}: "${raw}" starts at the site root; addresses must be relative`); continue; }
      if (isExternal(raw)) continue;
      const clean = decodeURIComponent(raw.split('#')[0].split('?')[0]);
      if (!clean) continue;
      let target = path.posix.normalize(path.posix.join(folder, clean));
      if (target.startsWith('..')) { problems.push(`${f.rel}: "${raw}" points outside the site`); continue; }
      if (clean.endsWith('/') || target === '.') target = path.posix.join(target, 'index.html');
      if (!present.has(target)) problems.push(`${f.rel}: "${raw}" points at ${target}, which is not in the site`);
    }
  }
  return problems;
}
