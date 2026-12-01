import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { runSync } from '../scripts/lib/sync-core.mjs';

const CONFIG = {
  topCount: 10,
  perPage: 10,
  hashtags: { portfolio: ['portfolio'], top: ['topportfolio'] },
  categories: [{ key: 'poster', tags: ['poster'], en: 'Poster', fa: 'پوستر' }],
};

const picture = (rgb, w = 800, h = 1000) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).jpeg().toBuffer();

async function site() {
  const root = await mkdtemp(path.join(tmpdir(), 'nf-sync-'));
  await mkdir(path.join(root, 'content', 'posts'), { recursive: true });
  return root;
}

async function folderPost(root, name, { caption, date, images = [[214, 0, 111]], meta = {} }) {
  const dir = path.join(root, 'content', 'posts', name);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'post.md'), caption);
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify({ date, ...meta }));
  let i = 1;
  for (const rgb of images) await writeFile(path.join(dir, String(i++).padStart(2, '0') + '.jpg'), await picture(rgb));
}

const quiet = { log() {} };
const readData = async (root) => JSON.parse(await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8'));
const fileExists = (p) => stat(p).then(() => true, () => false);
const igPost = (id, extra = {}) => ({
  id: 'ig-' + id, source: 'instagram', caption: '*Title: From Instagram ' + id + '\n#portfolio #poster',
  date: '2026-05-0' + id + 'T00:00:00Z', permalink: 'https://example.test/p/' + id,
  images: [{ url: 'https://cdn.example.test/' + id + '.jpg', alt: '' }], meta: {}, ...extra,
});
const fakeDownload = async () => picture([46, 71, 173]);

test('a folder post becomes an item whose resized images exist on disk', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'alpha', { caption: '*Title: Alpha\n#portfolio #poster', date: '2026-01-02' });
  const result = await runSync({ root, config: CONFIG, ...quiet });
  assert.equal(result.items.length, 1);
  const img = result.items[0].images[0];
  assert.ok(await fileExists(path.join(root, img.sq[160])));
  assert.ok(await fileExists(path.join(root, img.sq[640])));
  assert.ok(await fileExists(path.join(root, img.view[0].src)));
  assert.equal(img.w, 800);
  assert.equal(img.h, 1000);
});

test('the item is written to data/portfolio.json', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'alpha', { caption: '*Title: Alpha\n#portfolio', date: '2026-01-02' });
  await runSync({ root, config: CONFIG, ...quiet });
  const data = await readData(root);
  assert.equal(data.items[0].en.title, 'Alpha');
});

test('colours are taken from the main image when none are pinned', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'alpha', { caption: '*Title: Alpha\n#portfolio', date: '2026-01-02', images: [[214, 0, 111], [0, 120, 60]] });
  const { items } = await runSync({ root, config: CONFIG, ...quiet });
  const [r, g] = [parseInt(items[0].colors.dot.slice(1, 3), 16), parseInt(items[0].colors.dot.slice(3, 5), 16)];
  assert.ok(r > 180 && g < 60, items[0].colors.dot);
});

test('posts come out newest first', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'older', { caption: '*Title: Older\n#portfolio', date: '2026-01-01' });
  await folderPost(root, 'newer', { caption: '*Title: Newer\n#portfolio', date: '2026-02-01' });
  const { items } = await runSync({ root, config: CONFIG, ...quiet });
  assert.deepEqual(items.map((i) => i.id), ['newer', 'older']);
});

test('a post without a portfolio hashtag is left out and reported', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'holiday', { caption: 'Holiday photo\n#beach', date: '2026-01-01' });
  await folderPost(root, 'work', { caption: '*Title: Work\n#portfolio', date: '2026-01-02' });
  const result = await runSync({ root, config: CONFIG, ...quiet });
  assert.deepEqual(result.items.map((i) => i.id), ['work']);
  assert.ok(result.report.skipped.some((s) => s.id === 'holiday'));
});

test('a post that ignores the caption format is published and listed in the report', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'loose', { caption: 'Just a title line\nSome text\n#portfolio', date: '2026-01-02' });
  const result = await runSync({ root, config: CONFIG, ...quiet });
  assert.equal(result.items[0].en.title, 'Just a title line');
  assert.deepEqual(result.report.formatIssues, ['loose']);
});

test('a post with no recognised category is listed with its hashtags', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'nocat', { caption: '*Title: T\n#portfolio #brochure', date: '2026-01-02' });
  const result = await runSync({ root, config: CONFIG, ...quiet });
  assert.deepEqual(result.report.noCategory, [{ id: 'nocat', tags: ['brochure'] }]);
});

test('running the sync twice changes nothing the second time', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'alpha', { caption: '*Title: Alpha\n#portfolio', date: '2026-01-02' });
  const first = await runSync({ root, config: CONFIG, ...quiet });
  const before = await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8');
  const second = await runSync({ root, config: CONFIG, ...quiet });
  assert.equal(first.changed, true);
  assert.equal(second.changed, false);
  assert.equal(await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8'), before);
});

test('images that no post uses any more are removed from media', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'alpha', { caption: '*Title: Alpha\n#portfolio', date: '2026-01-02' });
  await mkdir(path.join(root, 'media'), { recursive: true });
  await writeFile(path.join(root, 'media', 'deadbeef0000-s160.webp'), 'old');
  const result = await runSync({ root, config: CONFIG, ...quiet });
  assert.deepEqual(result.report.prunedMedia, ['deadbeef0000-s160.webp']);
  assert.equal(await fileExists(path.join(root, 'media', 'deadbeef0000-s160.webp')), false);
});

test('Instagram posts are downloaded into media and merged with folder posts', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'alpha', { caption: '*Title: Alpha\n#portfolio', date: '2026-01-02' });
  const result = await runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1)], download: fakeDownload, ...quiet });
  assert.deepEqual(result.items.map((i) => i.id), ['ig-1', 'alpha']);
  assert.ok(await fileExists(path.join(root, result.items[0].images[0].sq[320])));
  assert.equal(result.items[0].permalink, 'https://example.test/p/1');
});

test('no address of the image host is stored in the data', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1)], download: fakeDownload, ...quiet });
  assert.ok(!(await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8')).includes('cdn.example.test'));
});

test('without Instagram access, the Instagram posts from the last good sync are kept', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1)], download: fakeDownload, ...quiet });
  const result = await runSync({ root, config: CONFIG, ...quiet });
  assert.deepEqual(result.items.map((i) => i.id), ['ig-1']);
  assert.ok(await fileExists(path.join(root, result.items[0].images[0].sq[160])));
  assert.equal(result.changed, false);
});

test('a fetch that returns nothing after posts existed is refused and the data is left alone', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1), igPost(2)], download: fakeDownload, ...quiet });
  const before = await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8');
  await assert.rejects(runSync({ root, config: CONFIG, fetchInstagram: async () => [], download: fakeDownload, ...quiet }), /refused/i);
  assert.equal(await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8'), before);
  assert.ok((await readdir(path.join(root, 'media'))).length > 0);
});

test('the same refused fetch goes through when forced', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1)], download: fakeDownload, ...quiet });
  const result = await runSync({ root, config: CONFIG, fetchInstagram: async () => [], download: fakeDownload, force: true, ...quiet });
  assert.equal(result.items.length, 0);
});

test('one failed image download fails the whole sync and the data is left alone', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1)], download: fakeDownload, ...quiet });
  const before = await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8');
  const failing = async () => { throw new Error('network down'); };
  await assert.rejects(runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1), igPost(2)], download: failing, ...quiet }), /network down/);
  assert.equal(await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8'), before);
});

test('an Instagram post removed at the source disappears on the next successful sync', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1), igPost(2), igPost(3)], download: fakeDownload, ...quiet });
  const result = await runSync({ root, config: CONFIG, fetchInstagram: async () => [igPost(1), igPost(3)], download: fakeDownload, ...quiet });
  assert.deepEqual(result.items.map((i) => i.id), ['ig-3', 'ig-1']);
});

test('a folder post with no date keeps the same place on every run, whenever its files were touched', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'dated', { caption: '*Title: Dated\n#portfolio', date: '2026-01-02' });
  const dir = path.join(root, 'content', 'posts', 'undated');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'post.md'), '*Title: Undated\n#portfolio');
  await writeFile(path.join(dir, '01.jpg'), await picture([10, 120, 60]));
  const first = await runSync({ root, config: CONFIG, ...quiet });
  // A fresh checkout on the build server gives every file today's date.
  const later = new Date(Date.now() + 5 * 86400000);
  await utimes(path.join(dir, 'post.md'), later, later);
  const second = await runSync({ root, config: CONFIG, ...quiet });
  assert.equal(second.changed, false);
  assert.deepEqual(first.items.map((i) => i.id), ['dated', 'undated']);
});

test('a folder post with no date is listed in the report', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = path.join(root, 'content', 'posts', 'undated');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'post.md'), '*Title: Undated\n#portfolio');
  await writeFile(path.join(dir, '01.jpg'), await picture([10, 120, 60]));
  const result = await runSync({ root, config: CONFIG, ...quiet });
  assert.deepEqual(result.report.undated, ['undated']);
});

test('an Instagram picture saved by an earlier sync is not downloaded again', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  const post = () => igPost(1, { images: [{ url: 'https://cdn.example.test/1.jpg', key: 'media-1', alt: '' }] });
  await runSync({ root, config: CONFIG, fetchInstagram: async () => [post()], download: fakeDownload, ...quiet });
  let downloads = 0;
  const counting = async () => { downloads++; return picture([46, 71, 173]); };
  const second = await runSync({ root, config: CONFIG, fetchInstagram: async () => [post()], download: counting, ...quiet });
  assert.equal(downloads, 0);
  assert.equal(second.changed, false);
});

test('an Instagram picture whose saved files have gone missing is downloaded again', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  const post = () => igPost(1, { images: [{ url: 'https://cdn.example.test/1.jpg', key: 'media-1', alt: '' }] });
  const first = await runSync({ root, config: CONFIG, fetchInstagram: async () => [post()], download: fakeDownload, ...quiet });
  await rm(path.join(root, first.items[0].images[0].sq[320]));
  let downloads = 0;
  const counting = async () => { downloads++; return picture([46, 71, 173]); };
  const second = await runSync({ root, config: CONFIG, fetchInstagram: async () => [post()], download: counting, ...quiet });
  assert.equal(downloads, 1);
  assert.ok(await fileExists(path.join(root, second.items[0].images[0].sq[320])));
});

test('an override file can hide one post', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'alpha', { caption: '*Title: Alpha\n#portfolio', date: '2026-01-02' });
  await folderPost(root, 'beta', { caption: '*Title: Beta\n#portfolio', date: '2026-01-03' });
  await writeFile(path.join(root, 'content', 'overrides.json'), JSON.stringify({ beta: { hidden: true } }));
  const { items } = await runSync({ root, config: CONFIG, ...quiet });
  assert.deepEqual(items.map((i) => i.id), ['alpha']);
});

test('a logo file named in meta.json becomes a logo plate, not one of the pictures', async (t) => {
  const root = await site();
  t.after(() => rm(root, { recursive: true, force: true }));
  await folderPost(root, 'alpha', { caption: '*Title: Alpha\n#portfolio', date: '2026-01-02', meta: { logo: 'logo.png', logoHeight: 50 } });
  await writeFile(path.join(root, 'content', 'posts', 'alpha', 'logo.png'), await sharp(await picture([10, 10, 10], 400, 200)).png().toBuffer());
  const { items } = await runSync({ root, config: CONFIG, ...quiet });
  assert.equal(items[0].images.length, 1);
  assert.equal(items[0].logo.h, 50);
  assert.equal(items[0].logo.w, 100);
  assert.ok(await fileExists(path.join(root, items[0].logo.src)));
});
