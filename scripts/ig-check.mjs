// One-time Instagram access check. Run it once after creating the token, before relying on the sync:
//
//   PowerShell:  $env:IG_TOKEN = "<token>"; npm run ig:check
//   bash:        IG_TOKEN=<token> npm run ig:check
//
// It answers the questions the sync depends on and prints nothing secret:
//   1. Does the token read the account's own posts at all?
//   2. Do captions and hashtags come back as written?
//   3. Do albums return every picture?
//   4. Can an image address be downloaded right now?
//   5. Does refreshing the token return a new value (which would then have to be stored)?
//   6. Is the optional image description field (alt_text) available?
// Pass --refresh to also try the token refresh. It does not change or print the token.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchInstagramPosts, downloadImage, refreshToken } from './adapters/instagram.mjs';
import { parseCaption } from './lib/parse.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(path.join(root, 'site.config.json'), 'utf8'));
const token = (process.env.IG_TOKEN || '').trim();
if (!token) {
  console.error('Set IG_TOKEN first (see docs/TECHNICAL.md, section "Instagram").');
  process.exit(1);
}
const line = (ok, text) => console.log(`${ok ? '  OK  ' : ' FAIL '} ${text}`);
let failed = false;

try {
  const posts = await fetchInstagramPosts({ token, config: { ...config, instagram: { ...config.instagram, maxPosts: 60 } } });
  line(true, `Read ${posts.length} post(s) from the account (most recent 60 at most).`);
  if (posts.length === 0) { line(false, 'The account returned no posts. Is this the right account, and is it a Creator or Business account?'); failed = true; }

  const opts = { categories: config.categories, portfolioTags: config.hashtags.portfolio, topTags: config.hashtags.top };
  const parsed = posts.map((p) => ({ p, c: parseCaption(p.caption, opts) }));
  const tagged = parsed.filter((x) => x.c.isPortfolio);
  line(true, `${tagged.length} of them carry #portfolio or #topportfolio (${tagged.filter((x) => x.c.isTop).length} tagged top).`);
  line(true, `${parsed.filter((x) => x.c.hashtags.length > 0).length} post(s) have hashtags in the caption, so hashtags are coming through.`);
  const albums = posts.filter((p) => p.images.length > 1);
  line(true, albums.length ? `${albums.length} album(s) found; the largest has ${Math.max(...albums.map((p) => p.images.length))} pictures.` : 'No albums among these posts, so album handling could not be checked here.');
  const off = tagged.filter((x) => !x.c.formatOk);
  if (off.length) line(true, `${off.length} tagged post(s) do not use the *Title: / *Description: format yet (they would still be published).`);
  const noCat = tagged.filter((x) => !x.c.category);
  if (noCat.length) line(true, `${noCat.length} tagged post(s) have no recognised category hashtag.`);

  const sample = (tagged[0] || parsed[0] || {}).p;
  if (sample && sample.images[0]) {
    const bytes = await downloadImage(sample.images[0].url);
    line(true, `Downloaded one picture (${Math.round(bytes.length / 1024)} KB), so image addresses work from this machine.`);
  }
  if (tagged[0]) {
    console.log('\n  Newest tagged post as the site would show it:');
    console.log(`    Farsi title:   ${tagged[0].c.fa.title || '(none)'}`);
    console.log(`    English title: ${tagged[0].c.en.title || '(none)'}`);
    console.log(`    Category:      ${tagged[0].c.category || '(none)'}    Chips: ${tagged[0].c.chips.join(', ') || '(none)'}`);
    console.log(`    Pictures:      ${tagged[0].p.images.length}`);
  }
} catch (err) {
  line(false, err.message);
  failed = true;
}

try {
  const withAlt = await fetchInstagramPosts({ token, config: { ...config, instagram: { ...config.instagram, maxPosts: 5, altText: true } } });
  line(true, `Image descriptions (alt_text) are available: ${withAlt.some((p) => p.images.some((i) => i.alt)) ? 'some posts have them' : 'none of the newest five posts has one'}. To use them, set "altText": true under "instagram" in site.config.json.`);
} catch {
  line(true, 'Image descriptions (alt_text) are not available for this token; the site will caption pictures by title and position instead.');
}

if (process.argv.includes('--refresh')) {
  try {
    const out = await refreshToken({ token });
    const same = out.token === token;
    line(true, `Token refresh works; it is valid for about ${out.expiresInDays} more days.`);
    line(true, same
      ? 'Refreshing returned the SAME token value, so nothing has to be stored back: the sync can refresh in place.'
      : 'Refreshing returned a NEW token value. The sync needs the GH_SECRETS_PAT secret so it can store the new value (see docs/TECHNICAL.md).');
  } catch (err) {
    line(false, `Token refresh: ${err.message} (a token can only be refreshed once it is at least 24 hours old).`);
  }
} else {
  console.log('\n  Run again with --refresh (npm run ig:check -- --refresh) once the token is a day old to check the refresh.');
}
process.exit(failed ? 1 : 0);
