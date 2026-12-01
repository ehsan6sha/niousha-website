// Folder adapter: each folder under content/posts is one post.
//   post.md    the caption, written exactly as it would be on Instagram
//   meta.json  optional: { date, short, colors, logo, logoHeight, contain, alts }
//   01.jpg ... the images, in name order; the first is the main image
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const IMAGE = /\.(jpe?g|png|webp|avif)$/i;
const UNDATED = '1970-01-01T00:00:00.000Z';

export async function readFolderPosts(postsDir) {
  let names = [];
  try { names = await readdir(postsDir); } catch { return []; }
  const posts = [];
  for (const name of names.sort()) {
    const dir = path.join(postsDir, name);
    if (!(await stat(dir)).isDirectory()) continue;
    let caption = '';
    try { caption = await readFile(path.join(dir, 'post.md'), 'utf8'); } catch { continue; }
    let meta = {};
    try { meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')); } catch (err) {
      if (err.code !== 'ENOENT') throw new Error(`content/posts/${name}/meta.json is not valid JSON: ${err.message}`);
    }
    const files = (await readdir(dir)).filter((f) => IMAGE.test(f)).sort();
    const logoFile = meta.logo && files.includes(meta.logo) ? meta.logo : null;
    const images = files.filter((f) => f !== logoFile && !/^logo\./i.test(f)).map((f) => ({ file: path.join(dir, f), alt: '' }));
    // A post with no date gets one fixed, very old date, so it always sorts after dated posts
    // and never moves. The file's own timestamp would not do: on the build server every file
    // carries the time of the checkout, which changes on each run.
    const dated = Boolean(meta.date) && !Number.isNaN(Date.parse(meta.date));
    posts.push({
      id: name,
      source: 'folder',
      undated: !dated,
      caption: caption.replace(/^\ufeff/, ''),
      date: dated ? new Date(meta.date).toISOString() : UNDATED,
      permalink: meta.permalink || null,
      images,
      logoFile: logoFile ? path.join(dir, logoFile) : null,
      meta,
    });
  }
  return posts;
}
