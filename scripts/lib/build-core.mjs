// Builds the static site into an output folder. No network access: everything comes from the repo.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { renderPage } from '../../src/template.mjs';
import { LANGS, pageFileOf } from '../../src/pages.mjs';
import { validateItems } from './item.mjs';

const exists = (p) => stat(p).then(() => true, () => false);
const readJson = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\ufeff/, ''));
const short = (buffer) => createHash('sha1').update(buffer).digest('hex').slice(0, 10);

const FAVICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#efede7"/><circle cx="32" cy="32" r="17" fill="#ee5226"/></svg>\n';
const PDF_NAME = 'Niousha-Fatemi-Resume';

/**
 * @param {{root: string, outDir?: string, contentRoot?: string, log?: (m: string) => void, year?: number}} o
 *        root: where the code and site.config.json live.
 *        contentRoot: where data/, media/ and content/ live. The same folder as root for the real
 *        site; the browser tests point it at a folder of made-up projects.
 */
export async function build({ root, outDir, contentRoot, log = console.log, year = new Date().getFullYear() }) {
  const out = outDir || path.join(root, 'dist');
  const from = contentRoot || root;
  const [config, slots, lockup, en, fa, portfolio, resumeData] = await Promise.all([
    readJson(path.join(root, 'site.config.json')),
    readJson(path.join(root, 'src', 'slots.json')),
    readJson(path.join(root, 'src', 'lockup.json')),
    readJson(path.join(root, 'src', 'i18n', 'en.json')),
    readJson(path.join(root, 'src', 'i18n', 'fa.json')),
    readJson(path.join(from, 'data', 'portfolio.json')),
    readJson(path.join(from, 'data', 'resume.json')),
  ]);
  const missing = Object.keys(en).filter((k) => !(k in fa)).concat(Object.keys(fa).filter((k) => !(k in en)));
  if (missing.length) throw new Error(`src/i18n: these texts exist in only one language: ${missing.join(', ')}`);
  if (slots.dots.length !== (config.topCount || 10)) throw new Error(`src/slots.json has ${slots.dots.length} dots but site.config.json asks for ${config.topCount}`);
  const itemProblems = validateItems(portfolio.items);
  if (itemProblems.length) throw new Error('data/portfolio.json cannot be used:\n  - ' + itemProblems.join('\n  - ') + '\nRun "npm run sync" to rebuild it.');

  // Farsi resume: the editable file wins; a Farsi part inside data/resume.json is used if present.
  let resumeFa = resumeData.fa || null;
  const faFile = path.join(from, 'content', 'resume.fa.json');
  if (await exists(faFile)) resumeFa = await readJson(faFile);
  const resume = { en: resumeData.en, fa: resumeFa || resumeData.en };

  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, 'assets', 'fonts'), { recursive: true });
  await mkdir(path.join(out, 'media'), { recursive: true });
  await mkdir(path.join(out, 'resume'), { recursive: true });

  // Stylesheet and script, named by content so a new deploy is never served stale.
  const css = await readFile(path.join(root, 'src', 'styles.css'));
  // the sketchbook player (src/sketch.js) goes in front of the page's script, in one file
  const js = Buffer.concat([await readFile(path.join(root, 'src', 'sketch.js')), Buffer.from('\n'), await readFile(path.join(root, 'src', 'app.js'))]);
  const cssName = `assets/styles.${short(css)}.css`;
  const jsName = `assets/app.${short(js)}.js`;
  await writeFile(path.join(out, cssName), css);
  await writeFile(path.join(out, jsName), js);
  await writeFile(path.join(out, 'assets', 'favicon.svg'), FAVICON);

  // Fonts listed in site.config.json.
  const fonts = [];
  for (const role of ['enDisplay', 'enBody', 'fa']) {
    const f = config.fonts && config.fonts[role];
    if (!f || !f.file) continue;
    const source = path.join(root, f.file);
    if (!(await exists(source))) throw new Error(`Font file not found: ${f.file} (site.config.json, fonts.${role})`);
    const name = path.basename(f.file);
    await copyFile(source, path.join(out, 'assets', 'fonts', name));
    fonts.push({ role, family: f.family, weight: f.weight || '400 700', src: `assets/fonts/${name}`, ...(f.sizeAdjust ? { sizeAdjust: f.sizeAdjust } : {}) });
  }

  // Laptop lid, its keyboard deck (a photo straightened so the hinge is at the top), the table top
  // it stands on (a repeating wood texture), and the portrait.
  const lidSource = await readFile(path.join(from, 'content', 'assets', 'lid.jpg'));
  await writeFile(path.join(out, 'assets', 'lid.webp'), await sharp(lidSource).rotate().resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 74, effort: 5 }).toBuffer());
  const deckSource = await readFile(path.join(from, 'content', 'assets', 'deck.jpg'));
  await writeFile(path.join(out, 'assets', 'deck.webp'), await sharp(deckSource).rotate().resize({ width: 1100, withoutEnlargement: true }).webp({ quality: 72, effort: 5 }).toBuffer());
  const tableSource = await readFile(path.join(from, 'content', 'assets', 'table.jpg'));
  await writeFile(path.join(out, 'assets', 'table.webp'), await sharp(tableSource).rotate().resize({ width: 1024, withoutEnlargement: true }).webp({ quality: 68, effort: 5 }).toBuffer());
  // The back of the phone, with four of the lid's stickers (made by scripts/make-phone-back.mjs).
  const phoneBackSource = await readFile(path.join(from, 'content', 'assets', 'phone-back.jpg'));
  await writeFile(path.join(out, 'assets', 'phone-back.webp'), await sharp(phoneBackSource).rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 70, effort: 5 }).toBuffer());
  const portraitSource = await readFile(path.join(from, 'content', 'assets', 'portrait.jpg'));
  const portraitMeta = await sharp(portraitSource).metadata();
  const portraitSet = [];
  for (const size of [240, 480]) {
    const side = Math.min(size, portraitMeta.width, portraitMeta.height);
    if (portraitSet.some((x) => x.w === side)) continue;
    const name = `assets/portrait-${size}.webp`;
    await writeFile(path.join(out, name), await sharp(portraitSource).rotate().resize(side, side, { fit: 'cover', position: 'top' }).webp({ quality: 78, effort: 5 }).toBuffer());
    portraitSet.push({ w: side, src: name });
  }

  // Resume PDFs for the download button.
  const resumePdf = { en: `resume/${PDF_NAME}.pdf` };
  await copyFile(path.join(from, 'content', 'resume.pdf'), path.join(out, resumePdf.en));
  const faPdf = path.join(from, 'content', 'resume.fa.pdf');
  if (await exists(faPdf)) {
    resumePdf.fa = `resume/${PDF_NAME}-fa.pdf`;
    await copyFile(faPdf, path.join(out, resumePdf.fa));
  } else {
    resumePdf.fa = resumePdf.en;
  }

  // Only the images a project uses.
  const used = new Set();
  for (const it of portfolio.items) {
    for (const img of it.images) { Object.values(img.sq).forEach((f) => used.add(f)); img.view.forEach((v) => used.add(v.src)); }
    if (it.logo) used.add(it.logo.src);
  }
  for (const rel of used) {
    const source = path.join(from, rel);
    if (!(await exists(source))) throw new Error(`data/portfolio.json refers to ${rel}, which is missing. Run "npm run sync".`);
    await copyFile(source, path.join(out, rel));
  }

  // The mockups made for a logo (content/mockups/<id>/, by scripts/make-mockups.mjs): the last part
  // of its film, never among its own pieces. Each picture is published in two sizes.
  const mockDir = path.join(from, 'content', 'mockups');
  if (await exists(mockDir)) {
    for (const id of (await readdir(mockDir)).sort()) {
      const it = portfolio.items.find((x) => x.id === id);
      if (!it) continue;
      const meta = await readJson(path.join(mockDir, id, 'meta.json'));
      it.mockups = [];
      for (const m of meta.items) {
        if (!m.alt || !m.alt.en || !m.alt.fa) throw new Error(`content/mockups/${id}/meta.json: ${m.file} needs an alt text in English and in Farsi`);
        const buffer = await readFile(path.join(mockDir, id, m.file));
        const info = await sharp(buffer).metadata();
        const hash = short(buffer);
        const view = [];
        for (const size of [900, 1600]) {
          const scale = Math.min(1, size / Math.max(info.width, info.height));
          const w = Math.round(info.width * scale);
          const h = Math.round(info.height * scale);
          if (view.some((v) => v.w === w)) continue;
          const src = `media/mk-${hash}-v${size}.webp`;
          await writeFile(path.join(out, src), await sharp(buffer).resize(w, h, { fit: 'fill' }).webp({ quality: 80, effort: 5 }).toBuffer());
          view.push({ w, h, src });
        }
        it.mockups.push({ alt: m.alt, w: info.width, h: info.height, view });
      }
    }
  }

  // How a project was made (content/process/<id>.json, made by a scripts/make-process-*.mjs), for
  // the projects that have one; each is fetched only when its project is opened.
  const sketches = {};
  const processSheets = {}; // id -> the project's pictures that are photographed process sheets (a drawing's "photos")
  const procDir = path.join(from, 'content', 'process');
  const ids = new Set(portfolio.items.map((it) => it.id));
  if (await exists(procDir)) {
    for (const file of (await readdir(procDir)).filter((f) => f.endsWith('.json')).sort()) {
      const id = file.slice(0, -5);
      if (!ids.has(id)) continue;
      const scene = await readJson(path.join(procDir, file));
      const count = portfolio.items.find((it) => it.id === id).images.length;
      if (Array.isArray(scene.photos)) {
        const bad = scene.photos.filter((i) => !Number.isInteger(i) || i < 0 || i >= count);
        if (bad.length) throw new Error(`content/process/${file}: "photos" names pictures ${bad.join(', ')}, but the project has ${count} (counted from 0)`);
        processSheets[id] = scene.photos;
      }
      const body = Buffer.from(JSON.stringify(scene));
      const name = `assets/process/${id}.${short(body)}.json`;
      await mkdir(path.join(out, 'assets', 'process'), { recursive: true });
      await writeFile(path.join(out, name), body);
      sketches[id] = name;
    }
  }

  const assets = {
    css: cssName, js: jsName, lid: 'assets/lid.webp', deck: 'assets/deck.webp', table: 'assets/table.webp', phoneBack: 'assets/phone-back.webp', favicon: 'assets/favicon.svg', fonts, resumePdf, process: sketches, processSheets,
    portrait: { src: portraitSet[portraitSet.length - 1].src, srcset: portraitSet.map((x) => `${x.src} ${x.w}w`).join(', ') },
  };
  const pages = [];
  // the Farsi page at the main address, the English page in en/ (see src/pages.mjs)
  for (const lang of LANGS) {
    const file = pageFileOf(lang);
    const html = renderPage({ lang, config, items: portfolio.items, resume, strings: lang === 'fa' ? fa : en, slots, lockup, assets, year });
    await mkdir(path.dirname(path.join(out, file)), { recursive: true });
    await writeFile(path.join(out, file), html);
    pages.push({ file, bytes: Buffer.byteLength(html) });
  }
  await writeFile(path.join(out, '.nojekyll'), '');
  await writeFile(path.join(out, 'robots.txt'), 'User-agent: *\nAllow: /\n');

  log(`Built ${pages.map((p) => `${p.file} (${Math.round(p.bytes / 1024)} KB)`).join(', ')} with ${portfolio.items.length} project(s) and ${used.size} image file(s).`);
  return { out, items: portfolio.items.length, pages, media: used.size };
}
