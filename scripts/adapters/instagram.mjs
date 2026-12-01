// Instagram adapter (official API with Instagram Login, the account's own posts).
//
// Returns raw posts in the same shape as the folder adapter, so the rest of the
// pipeline does not care where a post came from. Image addresses returned here are
// short-lived; the sync downloads them straight away and never stores them.

const API = 'https://graph.instagram.com';
const FIELDS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{id,media_type,media_url,thumbnail_url}';
const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const RETRIES = 3;
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Removes token values from any text before it can reach a log: every value passed in, and
 * anything that follows "access_token=" in an address. Used here and again by the command line
 * scripts just before they print an error, so a token cannot slip out through a message.
 */
export function scrubSecrets(text, ...tokens) {
  let out = String(text);
  for (const token of tokens) {
    if (typeof token === 'string' && token.length >= 4) out = out.split(token).join('[token]');
  }
  return out.replace(/access_token=[^&\s"']+/g, 'access_token=[token]');
}
const scrub = (text, token) => scrubSecrets(text, token);

async function getJson(url, { fetchImpl, sleep, token, what }) {
  let lastError = '';
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    if (attempt > 0) await sleep(1500 * attempt * attempt);
    let res;
    try {
      res = await fetchImpl(url, { signal: AbortSignal.timeout(30000) });
    } catch (err) {
      lastError = `network error: ${err.message}`;
      continue;
    }
    let body = null;
    try { body = await res.json(); } catch { /* not JSON */ }
    if (res.ok && body && !body.error) return body;
    const message = body && body.error && body.error.message ? body.error.message : `HTTP ${res.status}`;
    lastError = `${what} failed (${res.status}): ${message}`;
    if (!RETRY_STATUS.has(res.status)) break;
  }
  throw new Error(scrub(lastError, token));
}

function imageOf(media) {
  if (media.media_type === 'VIDEO') return media.thumbnail_url || null; // a video is shown by its cover
  return media.media_url || null;
}

function toRawPost(media) {
  const sources = media.media_type === 'CAROUSEL_ALBUM' && media.children && Array.isArray(media.children.data)
    ? media.children.data
    : [media];
  const images = [];
  for (const m of sources) {
    const url = imageOf(m);
    if (url) images.push({ url, key: String(m.id), alt: m.alt_text || '' });
  }
  return {
    id: 'ig-' + media.id,
    source: 'instagram',
    caption: media.caption || '',
    date: new Date(media.timestamp).toISOString(),
    permalink: media.permalink || null,
    images,
    meta: {},
  };
}

/**
 * Reads the account's own posts, newest first, following every page.
 * @param {{token: string, config: object, fetchImpl?: typeof fetch, sleep?: (ms:number)=>Promise<void>}} o
 */
export async function fetchInstagramPosts({ token, config, fetchImpl = fetch, sleep = realSleep }) {
  const ig = (config && config.instagram) || {};
  const version = ig.apiVersion || 'v23.0';
  const maxPosts = ig.maxPosts || 300;
  const fields = ig.altText ? FIELDS.replace('timestamp,', 'timestamp,alt_text,').replace('thumbnail_url}', 'thumbnail_url,alt_text}') : FIELDS;
  let url = `${API}/${version}/me/media?fields=${encodeURIComponent(fields)}&limit=50&access_token=${encodeURIComponent(token)}`;
  const posts = [];
  while (url && posts.length < maxPosts) {
    const body = await getJson(url, { fetchImpl, sleep, token, what: 'Reading Instagram posts' });
    if (!Array.isArray(body.data)) throw new Error('Reading Instagram posts returned an unexpected answer (no list of posts).');
    for (const media of body.data) {
      if (posts.length >= maxPosts) break;
      posts.push(toRawPost(media));
    }
    url = posts.length < maxPosts && body.paging && body.paging.next ? body.paging.next : null;
  }
  return posts;
}

/** Downloads one image and returns its bytes. */
export async function downloadImage(url, { fetchImpl = fetch, sleep = realSleep } = {}) {
  let lastError = '';
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    if (attempt > 0) await sleep(1500 * attempt);
    let res;
    try {
      res = await fetchImpl(url, { signal: AbortSignal.timeout(60000) });
    } catch (err) {
      lastError = `network error: ${err.message}`;
      continue;
    }
    if (!res.ok) { lastError = `HTTP ${res.status}`; continue; }
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!type.startsWith('image/')) throw new Error(`Download is not an image (content type "${type || 'unknown'}").`);
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > MAX_IMAGE_BYTES) throw new Error('Downloaded image is larger than 30 MB.');
    return buffer;
  }
  throw new Error(`Image download failed: ${lastError}`);
}

/**
 * Extends a long-lived token for another 60 days. The value may or may not change;
 * the caller compares and stores it only when it did.
 */
export async function refreshToken({ token, fetchImpl = fetch, sleep = realSleep }) {
  const url = `${API}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`;
  const body = await getJson(url, { fetchImpl, sleep, token, what: 'Refreshing the Instagram token' });
  if (!body.access_token) throw new Error('Refreshing the Instagram token returned no token.');
  return { token: body.access_token, expiresInDays: Math.round((body.expires_in || 0) / 86400) };
}
