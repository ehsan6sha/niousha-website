import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../scripts/lib/build-core.mjs';
import { checkDist } from '../scripts/lib/check-core.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exists = (p) => stat(p).then(() => true, () => false);
let out;
let result;

// The deploy runs these tests before it publishes, and the owner edits the content by hand, so
// nothing here may insist on today's projects: what is expected is read from content/ itself.
const readJson = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\ufeff/, ''));
const listDir = (dir) => readdir(dir).then((names) => names.sort(), () => []);
const projectIds = async () => new Set((await readJson(path.join(root, 'data', 'portfolio.json'))).items.map((it) => it.id));

before(async () => {
  out = await mkdtemp(path.join(tmpdir(), 'nf-dist-'));
  result = await build({ root, outDir: out, log() {} });
});
after(() => rm(out, { recursive: true, force: true }));

test('the build writes the Farsi page at the main address and the English page in en/', async () => {
  assert.ok((await readFile(path.join(out, 'index.html'), 'utf8')).includes('<html lang="fa" dir="rtl">'));
  assert.ok((await readFile(path.join(out, 'en', 'index.html'), 'utf8')).includes('<html lang="en" dir="ltr">'));
  assert.ok(!(await exists(path.join(out, 'fa'))), 'no fa/ folder any more');
});

test('the build publishes no photo for the lettering', async () => {
  assert.ok(!(await exists(path.join(out, 'assets', 'face.webp'))));
});

test('the resume PDF is published for the download button', async () => {
  const html = await readFile(path.join(out, 'index.html'), 'utf8');
  const href = /<a[^>]*href="(resume\/[^"]+\.pdf)"[^>]*download/.exec(html)[1];
  assert.ok(await exists(path.join(out, href)));
});

test('GitHub Pages is told not to run its own site generator', async () => {
  assert.ok(await exists(path.join(out, '.nojekyll')));
});

test('fonts, stylesheet and script are copied next to the pages', async () => {
  const assets = await readdir(path.join(out, 'assets'));
  assert.ok(assets.some((f) => /^styles\.[0-9a-f]+\.css$/.test(f)));
  assert.ok(assets.some((f) => /^app\.[0-9a-f]+\.js$/.test(f)));
  assert.ok((await readdir(path.join(out, 'assets', 'fonts'))).some((f) => f.endsWith('.woff2')));
});

test('the laptop lid, its keyboard deck and the table top are published as small web pictures', async () => {
  for (const name of ['lid.webp', 'deck.webp', 'table.webp']) {
    const file = path.join(out, 'assets', name);
    assert.ok(await exists(file), name);
    assert.ok((await stat(file)).size < 160 * 1024, `${name} is ${(await stat(file)).size} bytes`);
  }
});

test('the back of the phone, with its stickers, is published as a small web picture', async () => {
  const file = path.join(out, 'assets', 'phone-back.webp');
  assert.ok(await exists(file));
  assert.ok((await stat(file)).size < 30 * 1024, `phone-back.webp is ${(await stat(file)).size} bytes`);
});

test('the Farsi font named in the settings is published', async () => {
  const config = JSON.parse(await readFile(path.join(root, 'site.config.json'), 'utf8'));
  assert.ok(await exists(path.join(out, 'assets', 'fonts', path.basename(config.fonts.fa.file))));
  const fa = await readFile(path.join(out, 'index.html'), 'utf8');
  assert.ok(fa.includes(`font-family:"${config.fonts.fa.family}"`));
  if (config.fonts.fa.sizeAdjust) assert.ok(fa.includes(`size-adjust:${config.fonts.fa.sizeAdjust}`));
});

test('nothing private or oversized ends up in the published folder', async () => {
  const names = [];
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) await walk(path.join(dir, entry.name)); else names.push(entry.name);
    }
  };
  await walk(out);
  assert.ok(!names.some((n) => /portfolio\.pdf$/i.test(n)));
  assert.ok(!names.some((n) => /\.(mp4|mov|psd|ai)$/i.test(n)));
  // the resume, and a Farsi one if the owner added content/resume.fa.pdf
  const pdfs = (await exists(path.join(root, 'content', 'resume.fa.pdf'))) ? 2 : 1;
  assert.equal(names.filter((n) => n.endsWith('.pdf')).length, pdfs);
});

test('only images that a project uses are copied', async () => {
  const data = JSON.parse(await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8'));
  const used = new Set();
  for (const it of data.items) {
    for (const img of it.images) { Object.values(img.sq).forEach((f) => used.add(path.basename(f))); img.view.forEach((v) => used.add(path.basename(v.src))); }
    if (it.logo) used.add(path.basename(it.logo.src));
  }
  for (const f of await mockupFiles()) used.add(f);
  assert.deepEqual((await readdir(path.join(out, 'media'))).sort(), [...used].sort());
});

test('the finished folder passes the publishing checks', async () => {
  const problems = await checkDist(out);
  assert.deepEqual(problems, []);
});

test('the build reports how many projects and pages it made', () => {
  assert.ok(result.items >= 1);
  assert.equal(result.pages.length, 2);
});

// ---- the checker on its own ----

async function tinySite(files) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nf-check-'));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), content);
  }
  return dir;
}
const PAGE = (body) => `<!doctype html><html lang="en"><head><title>t</title></head><body>${body}</body></html>`;

test('a clean small site has no problems', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE('<img src="media/a.webp"><a href="en/">en</a>'), 'en/index.html': PAGE('<img src="../media/a.webp"><a href="../">fa</a>'), 'media/a.webp': 'x', '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.deepEqual(await checkDist(dir), []);
});

test('a page that points at a missing file is reported', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE('<img data-src="media/gone.webp">'), 'en/index.html': PAGE(''), '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.ok((await checkDist(dir)).some((p) => /gone\.webp/.test(p)));
});

test('a missing file inside a list of image sizes is reported', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE('<img data-srcset="media/a.webp 160w, media/b.webp 320w">'), 'en/index.html': PAGE(''), 'media/a.webp': 'x', '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const problems = await checkDist(dir);
  assert.ok(problems.some((p) => /b\.webp/.test(p)));
  assert.ok(!problems.some((p) => /a\.webp/.test(p)));
});

test('an address that starts at the site root is reported', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE('<img src="/media/a.webp">'), 'en/index.html': PAGE(''), 'media/a.webp': 'x', '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.ok((await checkDist(dir)).some((p) => /starts at the site root/.test(p)));
});

test('a leftover design-tool image address is reported', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE('<img src="/_blob/0123456789abcdef0123456789abcdef">'), 'en/index.html': PAGE(''), '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.ok((await checkDist(dir)).some((p) => /_blob/.test(p)));
});

test('a video file is reported', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE(''), 'en/index.html': PAGE(''), 'clip.mp4': 'x', '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.ok((await checkDist(dir)).some((p) => /clip\.mp4/.test(p)));
});

test('a PDF outside the resume folder is reported', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE(''), 'en/index.html': PAGE(''), 'niyooch portfolio.pdf': 'x', 'resume/cv.pdf': 'x', '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const problems = await checkDist(dir);
  assert.ok(problems.some((p) => /niyooch portfolio\.pdf/.test(p)));
  assert.ok(!problems.some((p) => /cv\.pdf/.test(p)));
});

test('a file larger than the limit is reported', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE(''), 'en/index.html': PAGE(''), 'media/huge.webp': Buffer.alloc(3 * 1024 * 1024), '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.ok((await checkDist(dir)).some((p) => /huge\.webp/.test(p) && /larger/.test(p)));
});

test('a missing language page is reported', async (t) => {
  const dir = await tinySite({ 'index.html': PAGE(''), '.nojekyll': '' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.ok((await checkDist(dir)).some((p) => /en\/index\.html/.test(p)));
});

test('the drawings of how the logos were made are published small under hashed names, with the script that plays them', async () => {
  const idOf = (f) => f.replace(/\.[0-9a-f]{10}\.json$/, '');
  const projects = await projectIds();
  const drawn = (await listDir(path.join(root, 'content', 'process'))).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((id) => projects.has(id));
  const files = (await listDir(path.join(out, 'assets', 'process'))).sort((a, b) => (idOf(a) < idOf(b) ? -1 : 1));
  assert.deepEqual(files.map(idOf), drawn.sort(), 'one for each project with a file in content/process/');
  const sceneOf = async (id) => JSON.parse(await readFile(path.join(out, 'assets', 'process', files.find((f) => idOf(f) === id)), 'utf8'));
  for (const file of files) {
    assert.match(file, /^[\w-]+\.[0-9a-f]{10}\.json$/);
    const size = (await stat(path.join(out, 'assets', 'process', file))).size;
    const scene = JSON.parse(await readFile(path.join(out, 'assets', 'process', file), 'utf8'));
    // the drawing itself is small; a photo in it (a frame of a video) is a small webp of its own
    const pics = (scene.items || []).filter((it) => it.img).map((it) => it.img);
    const drawing = JSON.stringify({ ...scene, items: (scene.items || []).map(({ img, ...rest }) => rest) }).length;
    assert.ok(drawing < 40 * 1024, `${file}: the drawing is ${drawing} bytes`);
    for (const p of pics) { assert.match(p, /^data:image\/webp;base64,/); assert.ok(p.length < 60 * 1024, `${file}: a photo of ${p.length} bytes`); }
    assert.ok(size < 100 * 1024, `${file} is ${size} bytes`);
    assert.ok(scene.steps.reduce((a, s) => a + s.d, 0) < 10, `${file}: the whole motion takes under 10 seconds`);
  }
  // the table mark is put together over several pages of the sketchbook
  if (drawn.includes('tabesh-gold-gallery')) {
    const table = await sceneOf('tabesh-gold-gallery');
    assert.equal(table.kind, 'pages');
    assert.ok(table.pages.length >= 3, 'several pages');
    assert.equal(table.steps.filter((s) => s.k === 'turn').length, table.pages.length - 1, 'a turn between each two pages');
    for (const k of ['draw', 'erase', 'turn']) assert.ok(table.steps.some((s) => s.k === k), `it ${k}s`);
  }
  // Parastoo: پ laid down, its dots moved onto its line and the letter turned upright; the frame of
  // the studio's reel taken out of a phone; then letter and circle together
  if (drawn.includes('parastoo-dance-studio')) {
    const pa = await sceneOf('parastoo-dance-studio');
    assert.equal(pa.kind, 'pages');
    assert.equal(pa.pages.length, 3);
    assert.equal(pa.steps.filter((s) => s.k === 'turn').length, 2);
    for (const k of ['draw', 'pop', 'erase', 'spin', 'take', 'turn']) assert.ok(pa.steps.some((s) => s.k === k), `Parastoo's drawing ${k}s`);
    assert.ok(pa.items.some((it) => it.text === 'prst.dance'), 'the reel is shown under the studio\'s Instagram name');
    assert.equal(pa.items.filter((it) => it.img).length, 1, 'one photo: the frame of the reel');
  }
  for (const page of ['index.html', 'en/index.html']) {
    const html = await readFile(path.join(out, page), 'utf8');
    for (const file of files) {
      const id = file.replace(/\.[0-9a-f]{10}\.json$/, '');
      assert.match(html, new RegExp(`data-world="${id}"[^>]* data-process="(\\.\\./)?assets/process/${file.replace(/\./g, '\\.')}"`), `${page}: ${id}`);
    }
    assert.equal((html.match(/data-process=/g) || []).length, files.length, `${page}: only the projects with a drawing have one`);
  }
  const script = (await readdir(path.join(out, 'assets'))).find((f) => /^app\.[0-9a-f]+\.js$/.test(f));
  assert.ok((await readFile(path.join(out, 'assets', script), 'utf8')).includes('var N3Sketch'));
});
// ---- the mockups a logo's film ends with (content/mockups/<id>/, made by scripts/make-mockups.mjs) ----

const sectionOf = (html, id) => { const at = html.indexOf(`data-world="${id}"`); return html.slice(at, html.indexOf('</section>', at)); };
async function mockupFiles() {
  const names = [];
  for (const page of ['index.html', 'en/index.html']) {
    const html = await readFile(path.join(out, page), 'utf8');
    for (const m of html.matchAll(/<img data-fp data-mock="1"[^>]*>/g)) for (const s of m[0].matchAll(/media\/([^" ,]+\.webp)/g)) names.push(s[1]);
  }
  return [...new Set(names)];
}

test('a project with mockups ends its film with them; those our script makes are small and say they are mockups in both languages', async () => {
  const dir = path.join(root, 'content', 'mockups');
  const projects = await projectIds();
  const ids = (await listDir(dir)).filter((id) => projects.has(id));
  for (const [page, word] of [['index.html', 'ماکت'], ['en/index.html', 'Mockup']]) {
    const html = await readFile(path.join(out, page), 'utf8');
    for (const id of ids) {
      const meta = JSON.parse(await readFile(path.join(dir, id, 'meta.json'), 'utf8'));
      const mocks = [...sectionOf(html, id).matchAll(/<img data-fp data-mock="1"[^>]*>/g)].map((m) => m[0]);
      assert.equal(mocks.length, meta.items.length, `${page}: ${id}`);
      // a picture the owner adds by hand has only the publishing check's 2 MB limit
      if (!/scripts\/make-mockups\.mjs/.test(meta.note || '')) continue;
      for (const tag of mocks) {
        assert.ok(/data-alt="[^"]*/.exec(tag)[0].includes(word), `${page}: ${id}: ${tag}`);
        for (const s of tag.matchAll(/media\/[^" ,]+\.webp/g)) {
          const size = (await stat(path.join(out, s[0]))).size;
          assert.ok(size <= 150 * 1024, `${s[0]} is ${size} bytes`);
        }
      }
    }
  }
  // the other projects have none
  const en = await readFile(path.join(out, 'en', 'index.html'), 'utf8');
  assert.equal((en.match(/data-mock="1"/g) || []).length, (await Promise.all(ids.map(async (id) => JSON.parse(await readFile(path.join(dir, id, 'meta.json'), 'utf8')).items.length))).reduce((a, b) => a + b, 0));
});