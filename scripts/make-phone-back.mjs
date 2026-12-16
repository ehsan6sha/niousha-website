// Makes the picture on the back of the phone (content/assets/phone-back.jpg) from the photo of
// the laptop lid: four of the lid's stickers on the lid's own dark grey, in the phone's
// proportions. Run it once, and again only if the lid photo changes:
//   node scripts/make-phone-back.mjs
// The boxes below are where the stickers are in content/assets/lid.jpg (1600 x 995). Each sticker
// is cut out along its own edge: the plain grey of the lid around it is found by filling inwards
// from the edges of its box. The photo is stored upside down (the lid is drawn turned round), so
// each sticker is turned 180 degrees. The result can be replaced by any photo of a phone's back in
// the same proportions (9 : 19.3).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lid = path.join(root, 'content', 'assets', 'lid.jpg');
const out = path.join(root, 'content', 'assets', 'phone-back.jpg');

const W = 600;
const H = Math.round((W * 19.3) / 9); // 1287
// A strip of the lid with nothing on it, stretched to the whole back: the same grey and the same
// light falling across it.
const PLAIN = { left: 360, top: 0, width: 100, height: 840 };
// Each sticker: its box on the lid, how much bigger it is drawn, and where its box's top-left corner
// goes on the back (upright). The top-left of the back is kept clear for the camera.
const STICKERS = [
  { name: 'yellow waves sign', box: { left: 868, top: 306, width: 192, height: 188 }, scale: 1.2, at: [314, 250] },
  { name: 'red scooter', box: { left: 478, top: 152, width: 228, height: 165 }, scale: 1.2, at: [50, 500] },
  { name: 'shield', box: { left: 462, top: 440, width: 185, height: 180 }, scale: 1.2, at: [330, 690] },
  { name: 'teal cup label', box: { left: 744, top: 682, width: 260, height: 140 }, scale: 1.2, at: [92, 960] },
];

/** Is this pixel the lid's plain grey (dark and colourless)? */
const plain = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) < 22 && (r + g + b) / 3 < 112;

/** Cuts one sticker out of the lid: its pixels, with the lid around it made transparent. */
async function cutOut(box) {
  const { data, info } = await sharp(lid).extract(box).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (seen[i]) return;
    const o = i * 4;
    if (!plain(data[o], data[o + 1], data[o + 2])) return;
    seen[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % w;
    const y = (i - x) / w;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  // the lid around the sticker is see-through; the sticker keeps a soft edge of about one pixel
  const alpha = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = seen[i] ? 0 : 255;
  const soft = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } }).blur(0.8).raw().toBuffer({ resolveWithObject: true });
  const step = soft.info.channels; // sharp may hand the mask back with more than one channel
  for (let i = 0; i < w * h; i++) data[i * 4 + 3] = soft.data[i * step];
  // turned upright in a second step: sharp would otherwise turn the whole photo before cutting
  const cut = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  return sharp(cut).rotate(180);
}

const background = await sharp(lid).extract(PLAIN).resize(W, H, { fit: 'fill', kernel: 'cubic' }).blur(2).toBuffer();
const layers = [];
for (const s of STICKERS) {
  const w = Math.round(s.box.width * s.scale);
  const h = Math.round(s.box.height * s.scale);
  const sticker = await (await cutOut(s.box)).resize(w, h).png().toBuffer();
  layers.push({ input: sticker, left: s.at[0], top: s.at[1] });
}
await sharp(background).composite(layers).jpeg({ quality: 88, mozjpeg: true }).toFile(out);
console.log(`Wrote ${path.relative(root, out)} (${W} x ${H}) with ${STICKERS.map((s) => s.name).join(', ')}.`);
