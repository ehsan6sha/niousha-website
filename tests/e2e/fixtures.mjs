// Builds test sites with 0, 3, 9, 10, 11 and 23 made-up projects, plus the real site.
// The made-up projects have their own generated pictures, so these tests keep working whatever
// happens to the real content (a new resume, starter projects removed, new Instagram posts).
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { build } from '../../scripts/lib/build-core.mjs';
import { checkDist } from '../../scripts/lib/check-core.mjs';
import { runSync } from '../../scripts/lib/sync-core.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const outRoot = path.join(root, '.tmp', 'e2e');
export const SIZES = { n0: 0, n3: 3, n9: 9, n10: 10, n11: 11, n23: 23 };
/** In the 23-project site these are tagged top; with more than ten projects the dots show the latest ten of them. */
export const TOPS = { n23: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22], n11: [3, 5] };
/** Project 8 has seven pictures (for the viewer tests); project 1 links to its post. */
const PICTURES = (i) => (i === 8 ? 7 : 2 + (i % 3));
/**
 * In the 23-project site the projects take turns at three categories (3, 6, 9, ... are logos), so
 * each category has projects on every screen; the other sites are all posters (no choice shown).
 */
export const MIXED = { n23: true };
export const CATEGORY = (i) => ['logo', 'poster', 'branding'][i % 3];

const hue = (i, k) => {
  const h = (i * 47 + k * 23) % 360;
  const f = (n) => { const a = (n + h / 60) % 6; return Math.round(255 * (0.75 - 0.55 * Math.max(0, Math.min(a, 4 - a, 1)))); };
  return { r: f(5), g: f(3), b: f(1) };
};

async function makeContent(dir, n, tops, mixed) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(path.join(dir, 'content', 'posts'), { recursive: true });
  for (let i = 1; i <= n; i++) {
    const post = path.join(dir, 'content', 'posts', 'fx-' + i);
    await mkdir(post, { recursive: true });
    const tag = tops.includes(i) ? '#topportfolio' : '#portfolio';
    await writeFile(path.join(post, 'post.md'), `*تیتر: پروژه ${i}\n*توضیحات: توضیح پروژه ${i}.\n\n**English**\n*Title: Project ${i}\n*Description: About project ${i}.\n*Client: Client ${i}\n\n${tag} #${mixed ? CATEGORY(i) : 'poster'} #sample_${i}\n`);
    await writeFile(path.join(post, 'meta.json'), JSON.stringify({ date: new Date(Date.UTC(2026, 5, 28) - i * 86400000).toISOString(), permalink: i === 1 ? 'https://www.instagram.com/p/EXAMPLE/' : undefined }));
    for (let k = 1; k <= PICTURES(i); k++) {
      const picture = await sharp({ create: { width: 600, height: 760, channels: 3, background: hue(i, k) } }).jpeg({ quality: 70 }).toBuffer();
      await writeFile(path.join(post, String(k).padStart(2, '0') + '.jpg'), picture);
    }
  }
  // Resume, portrait and laptop lid come from the real site: these tests only need them to exist.
  await cp(path.join(root, 'content', 'assets'), path.join(dir, 'content', 'assets'), { recursive: true });
  await cp(path.join(root, 'content', 'resume.pdf'), path.join(dir, 'content', 'resume.pdf'));
  await cp(path.join(root, 'content', 'resume.fa.json'), path.join(dir, 'content', 'resume.fa.json'));
  await mkdir(path.join(dir, 'data'), { recursive: true });
  await cp(path.join(root, 'data', 'resume.json'), path.join(dir, 'data', 'resume.json'));
}

export async function buildFixtures() {
  const config = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(root, 'site.config.json'), 'utf8'));
  for (const [name, n] of Object.entries(SIZES)) {
    const contentRoot = path.join(outRoot, '_content', name);
    await makeContent(contentRoot, n, TOPS[name] || [], !!MIXED[name]);
    await runSync({ root: contentRoot, config, log() {} });
    const outDir = path.join(outRoot, name);
    await build({ root, contentRoot, outDir, log() {}, year: 2026 });
    const problems = await checkDist(outDir);
    if (problems.length) throw new Error(`test site ${name} failed the publishing checks:\n` + problems.join('\n'));
  }
  // The real site, exactly as it would be published.
  await build({ root, outDir: path.join(outRoot, 'real'), log() {}, year: 2026 });
}
