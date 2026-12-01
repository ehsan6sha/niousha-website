// Command line entry for the sync.
//   node scripts/sync.mjs            folder posts only; Instagram posts from the last good sync are kept
//   IG_TOKEN=... node scripts/sync.mjs   also fetches Instagram
//   node scripts/sync.mjs --force    accept a result the shrink guard would refuse
import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runSync } from './lib/sync-core.mjs';
import { fetchInstagramPosts, downloadImage, scrubSecrets } from './adapters/instagram.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(path.join(root, 'site.config.json'), 'utf8'));
const force = process.argv.includes('--force') || process.env.SYNC_FORCE === 'true';
const token = (process.env.IG_TOKEN || '').trim();

try {
  const result = await runSync({
    root,
    config,
    force,
    fetchInstagram: token ? () => fetchInstagramPosts({ token, config }) : undefined,
    download: downloadImage,
  });
  if (!token) console.log('No IG_TOKEN set: Instagram was not contacted.');
  console.log(result.changed ? 'data/portfolio.json was updated.' : 'No change.');

  // A readable summary on the GitHub Actions run page.
  if (process.env.GITHUB_STEP_SUMMARY) {
    const r = result.report;
    const lines = [
      '## Portfolio sync',
      `- Published: **${result.items.length}**`,
      `- Instagram: ${r.instagram}`,
      `- Changed: ${result.changed ? 'yes' : 'no'}`,
    ];
    if (r.skipped.length) lines.push('', '### Skipped', ...r.skipped.map((s) => `- \`${s.id}\`: ${s.reason}`));
    if (r.undated.length) lines.push('', '### No date (placed after every dated project; add "date" to meta.json)', ...r.undated.map((id) => `- \`${id}\``));
    if (r.formatIssues.length) lines.push('', '### Caption format not followed (still published)', ...r.formatIssues.map((id) => `- \`${id}\``));
    if (r.noCategory.length) lines.push('', '### No recognised category hashtag', ...r.noCategory.map((n) => `- \`${n.id}\` (tags: ${n.tags.join(', ') || 'none'})`));
    await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  }
} catch (err) {
  console.error(`\nSYNC FAILED: ${scrubSecrets(err.message, token)}\nThe published data was left as it was.`);
  process.exit(1);
}
