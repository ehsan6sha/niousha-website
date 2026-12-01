import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchInstagramPosts, downloadImage, refreshToken, scrubSecrets } from '../scripts/adapters/instagram.mjs';

const CONFIG = { instagram: { apiVersion: 'v23.0', maxPosts: 300 } };
const TOKEN = 'SECRET-TOKEN-VALUE';
const noSleep = async () => {};

/** A stand-in for fetch that answers from a list of [status, body] pairs and records the URLs asked for. */
function fakeFetch(responses) {
  const calls = [];
  const fn = async (url) => {
    calls.push(String(url));
    const [status, body, headers = {}] = responses.shift() || [500, { error: { message: 'no more responses' } }];
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (k) => headers[k.toLowerCase()] ?? null },
      json: async () => body,
      text: async () => JSON.stringify(body),
      arrayBuffer: async () => (body instanceof Uint8Array ? body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) : new ArrayBuffer(0)),
    };
  };
  fn.calls = calls;
  return fn;
}

const photo = { id: '101', caption: '*Title: One\n#portfolio', media_type: 'IMAGE', media_url: 'https://cdn.test/101.jpg', permalink: 'https://instagram.test/p/A/', timestamp: '2026-03-01T10:00:00+0000' };
const album = {
  id: '102', caption: '*Title: Two\n#portfolio', media_type: 'CAROUSEL_ALBUM', media_url: 'https://cdn.test/102-cover.jpg', permalink: 'https://instagram.test/p/B/', timestamp: '2026-03-02T10:00:00+0000',
  children: { data: [
    { id: '201', media_type: 'IMAGE', media_url: 'https://cdn.test/201.jpg' },
    { id: '202', media_type: 'VIDEO', media_url: 'https://cdn.test/202.mp4', thumbnail_url: 'https://cdn.test/202-thumb.jpg' },
    { id: '203', media_type: 'VIDEO', media_url: 'https://cdn.test/203.mp4' },
    { id: '204', media_type: 'IMAGE', media_url: 'https://cdn.test/204.jpg' },
  ] },
};
const reel = { id: '103', caption: '*Title: Three\n#portfolio', media_type: 'VIDEO', media_url: 'https://cdn.test/103.mp4', thumbnail_url: 'https://cdn.test/103-thumb.jpg', permalink: 'https://instagram.test/reel/C/', timestamp: '2026-03-03T10:00:00+0000' };

test('a photo post becomes one raw post with one image', async () => {
  const fetchImpl = fakeFetch([[200, { data: [photo] }]]);
  const posts = await fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep });
  assert.equal(posts.length, 1);
  assert.equal(posts[0].id, 'ig-101');
  assert.equal(posts[0].source, 'instagram');
  assert.equal(posts[0].caption, '*Title: One\n#portfolio');
  assert.equal(posts[0].permalink, 'https://instagram.test/p/A/');
  assert.equal(posts[0].date, '2026-03-01T10:00:00.000Z');
  assert.deepEqual(posts[0].images, [{ url: 'https://cdn.test/101.jpg', key: '101', alt: '' }]);
});

test('an album keeps its pictures in order, the first being the main image', async () => {
  const fetchImpl = fakeFetch([[200, { data: [album] }]]);
  const [post] = await fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep });
  assert.deepEqual(post.images.map((i) => i.key), ['201', '202', '204']);
});

test('a video inside an album is shown by its cover picture', async () => {
  const fetchImpl = fakeFetch([[200, { data: [album] }]]);
  const [post] = await fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep });
  assert.equal(post.images[1].url, 'https://cdn.test/202-thumb.jpg');
});

test('a video with no cover picture is left out rather than breaking the post', async () => {
  const fetchImpl = fakeFetch([[200, { data: [album] }]]);
  const [post] = await fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep });
  assert.ok(!post.images.some((i) => i.key === '203'));
  assert.ok(!post.images.some((i) => /\.mp4$/.test(i.url)));
});

test('a video post is shown by its cover picture', async () => {
  const fetchImpl = fakeFetch([[200, { data: [reel] }]]);
  const [post] = await fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep });
  assert.deepEqual(post.images, [{ url: 'https://cdn.test/103-thumb.jpg', key: '103', alt: '' }]);
});

test('every page of results is read', async () => {
  const fetchImpl = fakeFetch([
    [200, { data: [photo], paging: { next: 'https://graph.instagram.test/next-page' } }],
    [200, { data: [reel] }],
  ]);
  const posts = await fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep });
  assert.deepEqual(posts.map((p) => p.id), ['ig-101', 'ig-103']);
  assert.equal(fetchImpl.calls[1], 'https://graph.instagram.test/next-page');
});

test('reading stops at the configured maximum number of posts', async () => {
  const fetchImpl = fakeFetch([
    [200, { data: [photo, album], paging: { next: 'https://graph.instagram.test/next-page' } }],
    [200, { data: [reel] }],
  ]);
  const posts = await fetchInstagramPosts({ token: TOKEN, config: { instagram: { apiVersion: 'v23.0', maxPosts: 2 } }, fetchImpl, sleep: noSleep });
  assert.equal(posts.length, 2);
  assert.equal(fetchImpl.calls.length, 1);
});

test('the request names the pinned API version and asks for captions, links and album pictures', async () => {
  const fetchImpl = fakeFetch([[200, { data: [] }]]);
  await fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep });
  const url = fetchImpl.calls[0];
  assert.ok(url.startsWith('https://graph.instagram.com/v23.0/me/media?'));
  for (const field of ['caption', 'permalink', 'timestamp', 'media_url', 'thumbnail_url', 'children']) assert.ok(decodeURIComponent(url).includes(field), field);
});

test('an error from the API stops the sync with its message', async () => {
  const fetchImpl = fakeFetch([[400, { error: { message: 'Invalid OAuth access token', code: 190 } }]]);
  await assert.rejects(fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep }), /Invalid OAuth access token/);
});

test('the access token never appears in an error message', async () => {
  const fetchImpl = fakeFetch([[400, { error: { message: `Bad token ${TOKEN}` } }]]);
  await assert.rejects(fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep }), (err) => !err.message.includes(TOKEN));
});

test('a busy or failing server is tried again before giving up', async () => {
  const fetchImpl = fakeFetch([[429, { error: { message: 'rate limited' } }], [503, {}], [200, { data: [photo] }]]);
  const posts = await fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep });
  assert.equal(posts.length, 1);
  assert.equal(fetchImpl.calls.length, 3);
});

test('a server that stays down fails the sync', async () => {
  const fetchImpl = fakeFetch([[503, {}], [503, {}], [503, {}], [503, {}]]);
  await assert.rejects(fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep }), /503/);
});

test('an answer without a list of posts is treated as a failure, not as "no posts"', async () => {
  const fetchImpl = fakeFetch([[200, { unexpected: true }]]);
  await assert.rejects(fetchInstagramPosts({ token: TOKEN, config: CONFIG, fetchImpl, sleep: noSleep }), /unexpected answer/i);
});

test('an image download returns the bytes', async () => {
  const bytes = Uint8Array.from([255, 216, 255, 224, 1, 2, 3]);
  const fetchImpl = fakeFetch([[200, bytes, { 'content-type': 'image/jpeg' }]]);
  const buf = await downloadImage('https://cdn.test/101.jpg', { fetchImpl, sleep: noSleep });
  assert.deepEqual([...buf], [...bytes]);
});

test('a download that is not an image is refused', async () => {
  const fetchImpl = fakeFetch([[200, Uint8Array.from([60, 104, 116, 109, 108]), { 'content-type': 'text/html' }]]);
  await assert.rejects(downloadImage('https://cdn.test/101.jpg', { fetchImpl, sleep: noSleep }), /not an image/i);
});

test('a missing image fails after retries', async () => {
  const fetchImpl = fakeFetch([[404, {}], [404, {}], [404, {}]]);
  await assert.rejects(downloadImage('https://cdn.test/gone.jpg', { fetchImpl, sleep: noSleep }), /404/);
});

test('any text about to be logged has every known token value removed from it', () => {
  const text = `fetch failed for https://graph.example/me?access_token=${TOKEN}&x=1 (old ${TOKEN}, new FRESH-VALUE)`;
  const safe = scrubSecrets(text, TOKEN, 'FRESH-VALUE', '', undefined);
  assert.ok(!safe.includes(TOKEN));
  assert.ok(!safe.includes('FRESH-VALUE'));
  assert.ok(safe.includes('access_token=[token]'));
  assert.ok(safe.includes('&x=1'));
});

test('a token-shaped query value is removed even when the token itself is not known', () => {
  assert.equal(scrubSecrets('GET /me/media?fields=id&access_token=IGQVJ-unknown-123 failed'), 'GET /me/media?fields=id&access_token=[token] failed');
});

test('refreshing the token returns the new value and its lifetime', async () => {
  const fetchImpl = fakeFetch([[200, { access_token: 'NEW-TOKEN', token_type: 'bearer', expires_in: 5184000 }]]);
  const out = await refreshToken({ token: TOKEN, fetchImpl, sleep: noSleep });
  assert.equal(out.token, 'NEW-TOKEN');
  assert.equal(out.expiresInDays, 60);
  assert.ok(fetchImpl.calls[0].includes('refresh_access_token'));
});

test('a failed refresh reports the reason without the token', async () => {
  const fetchImpl = fakeFetch([[400, { error: { message: `Session expired for ${TOKEN}` } }]]);
  await assert.rejects(refreshToken({ token: TOKEN, fetchImpl, sleep: noSleep }), (err) => /Session expired/.test(err.message) && !err.message.includes(TOKEN));
});
