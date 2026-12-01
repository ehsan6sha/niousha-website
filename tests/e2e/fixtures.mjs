// Builds copies of the site with 0, 3, 9, 10, 11 and 23 projects for the browser tests.
// The extra projects are copies of the real ones with new ids, so no new images are needed.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../scripts/lib/build-core.mjs';
import { checkDist } from '../../scripts/lib/check-core.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const outRoot = path.join(root, '.tmp', 'e2e');
export const SIZES = { n0: 0, n3: 3, n9: 9, n10: 10, n11: 11, n23: 23 };
/** In the 23-project site these are tagged top; with more than ten projects the dots show the latest ten of them. */
export const TOPS_23 = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

export function makeItems(real, n, tops = []) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const base = real[(i - 1) % real.length];
    out.push({
      ...base,
      id: 'fx-' + i,
      date: new Date(Date.UTC(2026, 5, 28) - i * 86400000).toISOString(),
      isTop: tops.includes(i),
      permalink: i === 1 ? 'https://www.instagram.com/p/EXAMPLE/' : null,
      en: { ...base.en, title: `Project ${i}`, short: `Project ${i}` },
      fa: { ...base.fa, title: `پروژه ${i}`, short: `پروژه ${i}` },
    });
  }
  return out;
}

export async function buildFixtures() {
  const real = JSON.parse(await readFile(path.join(root, 'data', 'portfolio.json'), 'utf8')).items;
  for (const [name, n] of Object.entries(SIZES)) {
    const items = name === 'n9' ? undefined : makeItems(real, n, name === 'n23' ? TOPS_23 : name === 'n11' ? [3, 5] : []);
    const outDir = path.join(outRoot, name);
    await build({ root, outDir, items, log() {}, year: 2026 });
    const problems = await checkDist(outDir);
    if (problems.length) throw new Error(`fixture ${name} failed the publishing checks:\n` + problems.join('\n'));
  }
}
