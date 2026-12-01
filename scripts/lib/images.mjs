// Image pipeline: every source image becomes a few small WebP files named by content hash.
// A file that already exists is never re-encoded, so re-running a sync changes nothing in git.
import { createHash } from 'node:crypto';
import { access, mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { pickDominant } from './palette.mjs';

export const SQUARE_SIZES = [160, 320, 640]; // dots, tiles, minis, bubbles
export const VIEW_SIZES = [900, 1600]; // full-size viewer

const exists = (p) => access(p).then(() => true, () => false);

/**
 * @param {Buffer} buffer the original image bytes
 * @param {{mediaDir: string, contain?: boolean}} options contain: show the whole image on white (logos)
 * @returns {Promise<{hash:string,w:number,h:number,sq:Record<string,string>,view:Array<{w:number,h:number,src:string}>,dominant:number[]}>}
 */
export async function processImage(buffer, { mediaDir, contain = false }) {
  await mkdir(mediaDir, { recursive: true });
  const hash = createHash('sha1').update(buffer).update(contain ? 'contain' : '').digest('hex').slice(0, 12);
  const base = () => sharp(buffer, { failOn: 'error' }).rotate();
  const info = await base().metadata();
  const swap = (info.orientation || 1) >= 5;
  const w = swap ? info.height : info.width;
  const h = swap ? info.width : info.height;
  if (!w || !h) throw new Error('image has no dimensions');

  const sq = {};
  for (const size of SQUARE_SIZES) {
    const side = Math.min(size, contain ? Math.max(w, h) : Math.min(w, h));
    const name = `${hash}-s${size}.webp`;
    const file = path.join(mediaDir, name);
    if (!(await exists(file))) {
      await base()
        .resize(side, side, contain ? { fit: 'contain', background: '#ffffff' } : { fit: 'cover', position: 'centre' })
        .flatten({ background: '#ffffff' })
        .webp({ quality: 74, effort: 5 })
        .toFile(file);
    }
    sq[size] = `media/${name}`;
  }

  const view = [];
  for (const size of VIEW_SIZES) {
    const scale = Math.min(1, size / Math.max(w, h));
    const vw = Math.round(w * scale);
    const vh = Math.round(h * scale);
    if (view.some((v) => v.w === vw)) continue; // source smaller than this size: nothing new to offer
    const name = `${hash}-v${size}.webp`;
    const file = path.join(mediaDir, name);
    if (!(await exists(file))) {
      await base().resize(vw, vh, { fit: 'fill' }).flatten({ background: '#ffffff' }).webp({ quality: 80, effort: 5 }).toFile(file);
    }
    view.push({ w: vw, h: vh, src: `media/${name}` });
  }

  const { data, info: rawInfo } = await base().resize(48, 48, { fit: 'cover' }).flatten({ background: '#ffffff' }).raw().toBuffer({ resolveWithObject: true });
  const dominant = pickDominant(data, rawInfo.channels);
  return { hash, w, h, sq, view, dominant };
}

/** A small logo plate image (shown at a fixed height on a white card). */
export async function processLogo(buffer, { mediaDir, height = 50 }) {
  await mkdir(mediaDir, { recursive: true });
  const hash = createHash('sha1').update(buffer).update('logo' + height).digest('hex').slice(0, 12);
  const name = `${hash}-logo.webp`;
  const file = path.join(mediaDir, name);
  const target = Math.round(height * 2);
  // Dimensions come from the source bytes, never from re-opening the written file
  // (sharp keeps a handle on files it reads, which locks them on Windows).
  const info = await sharp(buffer).metadata();
  const swap = (info.orientation || 1) >= 5;
  const ratio = swap ? info.height / info.width : info.width / info.height;
  if (!(await exists(file))) {
    const out = await sharp(buffer).rotate().resize({ height: target, withoutEnlargement: true }).flatten({ background: '#ffffff' }).webp({ quality: 86, effort: 5 }).toBuffer();
    await writeFile(file, out);
  }
  return { src: `media/${name}`, w: Math.round(ratio * height), h: height };
}

/** Deletes files in mediaDir that no item refers to any more. Returns the names removed. */
export async function pruneMedia(mediaDir, keep) {
  const wanted = new Set([...keep].map((p) => path.basename(p)));
  const removed = [];
  let names = [];
  try { names = await readdir(mediaDir); } catch { return removed; }
  for (const name of names) {
    if (!name.endsWith('.webp') || wanted.has(name)) continue;
    await unlink(path.join(mediaDir, name));
    removed.push(name);
  }
  return removed;
}
