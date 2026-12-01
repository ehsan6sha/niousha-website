// The sync: gathers posts from every source, keeps the ones tagged for the portfolio,
// resizes their images into media/ and writes data/portfolio.json.
//
// Safety rules:
//   - nothing is written unless every post and every image was processed;
//   - a result that looks like a failed fetch (all or most posts gone) is refused;
//   - without Instagram access, Instagram posts from the last good sync are kept as they are.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { readFolderPosts } from '../adapters/folder.mjs';
import { parseCaption } from './parse.mjs';
import { describeItem } from './item.mjs';
import { processImage, processLogo, pruneMedia } from './images.mjs';
import { sortNewestFirst, guardShrink } from './select.mjs';

const exists = (p) => access(p).then(() => true, () => false);

async function readJson(file, fallback) {
  let text;
  try { text = await readFile(file, 'utf8'); } catch { return fallback; }
  try { return JSON.parse(text.replace(/^\ufeff/, '')); } catch (err) {
    throw new Error(`${file} is not valid JSON: ${err.message}`);
  }
}

function mediaOf(item) {
  const files = [];
  for (const img of item.images) {
    files.push(...Object.values(img.sq), ...img.view.map((v) => v.src));
  }
  if (item.logo) files.push(item.logo.src);
  return files;
}

/**
 * @param {object} o
 * @param {string} o.root project root
 * @param {object} o.config site.config.json
 * @param {() => Promise<object[]>} [o.fetchInstagram] returns raw Instagram posts; omit when there is no access
 * @param {(url: string) => Promise<Buffer>} [o.download] fetches one remote image
 * @param {boolean} [o.force] accept a result the shrink guard would refuse
 * @param {(msg: string) => void} [o.log]
 */
export async function runSync({ root, config, fetchInstagram, download, force = false, log = console.log }) {
  const dataFile = path.join(root, 'data', 'portfolio.json');
  const mediaDir = path.join(root, 'media');
  const previous = await readJson(dataFile, { items: [] });
  const overrides = await readJson(path.join(root, 'content', 'overrides.json'), {});
  const previousById = new Map(previous.items.map((i) => [i.id, i]));
  const parseOptions = {
    categories: config.categories || [],
    portfolioTags: config.hashtags && config.hashtags.portfolio,
    topTags: config.hashtags && config.hashtags.top,
  };
  const report = { instagram: 'not requested', skipped: [], formatIssues: [], noCategory: [], undated: [], prunedMedia: [] };

  // 1. Collect raw posts and decide which ones qualify, before touching any image.
  const folderRaw = await readFolderPosts(path.join(root, 'content', 'posts'));
  const instagramRaw = fetchInstagram ? await fetchInstagram() : null;
  const candidates = [];
  for (const raw of [...folderRaw, ...(instagramRaw || [])]) {
    const parsed = parseCaption(raw.caption, parseOptions);
    const override = overrides[raw.id];
    let reason = null;
    if (override && override.hidden) reason = 'hidden in content/overrides.json';
    else if (!parsed.isPortfolio) reason = 'no portfolio hashtag in the caption';
    else if (!raw.images || raw.images.length === 0) reason = 'no images';
    if (reason) report.skipped.push({ id: raw.id, reason });
    else candidates.push({ raw, parsed, override });
  }

  if (instagramRaw) {
    report.instagram = 'fetched';
    const before = previous.items.filter((i) => i.source === 'instagram').length;
    const after = candidates.filter((c) => c.raw.source === 'instagram').length;
    const guard = guardShrink({ previous: before, next: after, force });
    if (!guard.ok) {
      throw new Error(`Sync refused: ${guard.reason}. Nothing was changed. Run it again with force if this is intended.`);
    }
  }

  // 2. Process images. Any failure here aborts before anything is written.
  const items = [];
  for (const { raw, parsed, override } of candidates) {
    const meta = raw.meta || {};
    const contain = new Set((override && override.contain) || meta.contain || []);
    const old = previousById.get(raw.id);
    const processed = [];
    for (let i = 0; i < raw.images.length; i++) {
      const img = raw.images[i];
      const wantContain = contain.has(i + 1);
      // An Instagram image already processed in an earlier sync is not downloaded again.
      const reuse = img.key && old && old.images.find((o) => o.key === img.key && o.contain === wantContain && o.dom);
      if (reuse && (await Promise.all([...Object.values(reuse.sq), ...reuse.view.map((v) => v.src)].map((f) => exists(path.join(root, f))))).every(Boolean)) {
        processed.push({ w: reuse.w, h: reuse.h, sq: reuse.sq, view: reuse.view, dominant: reuse.dom, key: img.key });
        continue;
      }
      let buffer;
      if (img.file) buffer = await readFile(img.file);
      else if (img.url && download) buffer = await download(img.url);
      else throw new Error(`Post ${raw.id}: image ${i + 1} has no file and no way to download it`);
      const out = await processImage(buffer, { mediaDir, contain: wantContain });
      processed.push({ ...out, key: img.key });
    }
    const item = describeItem(raw, parsed, { dominant: processed[0].dominant, override });
    if (!item) continue;
    item.images = item.images.map((img, i) => {
      const p = processed[i];
      const full = { ...img, w: p.w, h: p.h, sq: p.sq, view: p.view, dom: p.dominant };
      if (p.key) full.key = p.key;
      return full;
    });
    item.logo = null;
    const logoFile = raw.logoFile;
    if (logoFile) item.logo = await processLogo(await readFile(logoFile), { mediaDir, height: meta.logoHeight || 50 });
    if (raw.undated) report.undated.push(raw.id);
    if (!parsed.formatOk) report.formatIssues.push(raw.id);
    if (!item.category) report.noCategory.push({ id: raw.id, tags: parsed.unknownTags });
    items.push(item);
  }

  if (!instagramRaw) {
    const kept = previous.items.filter((i) => i.source === 'instagram');
    items.push(...kept);
    if (kept.length) report.instagram = `no access this run: kept ${kept.length} from the last good sync`;
  }

  // 3. Write, then remove images nothing refers to any more.
  const sorted = sortNewestFirst(items);
  const text = JSON.stringify({ version: 1, items: sorted }, null, 2) + '\n';
  let before = null;
  try { before = await readFile(dataFile, 'utf8'); } catch { /* first run */ }
  const changed = before !== text;
  if (changed) {
    await mkdir(path.dirname(dataFile), { recursive: true });
    await writeFile(dataFile, text);
  }
  report.prunedMedia = await pruneMedia(mediaDir, new Set(sorted.flatMap(mediaOf)));

  log(`Sync: ${sorted.length} item(s) published, ${report.skipped.length} skipped. Instagram: ${report.instagram}.`);
  for (const s of report.skipped) log(`  skipped ${s.id}: ${s.reason}`);
  for (const id of report.undated) log(`  date: ${id} has no "date" in its meta.json, so it is placed after every dated project`);
  for (const id of report.formatIssues) log(`  format: ${id} does not follow the caption format (first line used as title)`);
  for (const n of report.noCategory) log(`  category: ${n.id} has no recognised category hashtag (tags: ${n.tags.join(', ') || 'none'})`);
  if (report.prunedMedia.length) log(`  removed ${report.prunedMedia.length} unused image file(s)`);
  return { items: sorted, report, changed };
}
