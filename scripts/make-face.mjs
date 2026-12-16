// Makes the picture that sits in the round head of the meem in «فاطمی» on the home page
// (content/assets/face.jpg) from a portrait photo: a square around the face, toned to the page
// (a little warmer, softer highlights) and fading at its rim into the black of the lettering
// (#121413), so it blends into the letter around it.
//
// Run it once, only if the photo changes:  node scripts/make-face.mjs <photo.jpg> [cx cy size]
// cx, cy: the middle of the face in the photo, in pixels; size: the side of the square to take.
// The defaults suit the 640 x 640 photo it was first made from.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'content', 'assets', 'face.jpg');
const [photo, cxArg, cyArg, sizeArg] = process.argv.slice(2);
if (!photo) {
  console.error('Usage: node scripts/make-face.mjs <photo.jpg> [cx cy size]');
  process.exit(1);
}
const INK = '#121413';
const SIDE = 320; // pixels of the result; the meem is about 100 px wide on a big screen (200 at 2x)

const meta = await sharp(photo).rotate().metadata();
// tight on the face (hair to chin), so it still reads where the meem is only about 60 px wide
const cx = Number(cxArg ?? 297), cy = Number(cyArg ?? 180), size = Number(sizeArg ?? 250);
const half = Math.round(size / 2);
const left = Math.max(0, Math.min(meta.width - size, Math.round(cx - half)));
const top = Math.max(0, Math.min(meta.height - size, Math.round(cy - half)));

const toned = await sharp(photo)
  .rotate()
  .extract({ left, top, width: size, height: size })
  .resize(SIDE, SIDE, { kernel: 'lanczos3' })
  // warmer and a touch less saturated, highlights brought down so the white wall does not glare
  .recomb([[1.03, 0.02, 0], [0.01, 1.0, 0], [0, 0.02, 0.93]])
  .modulate({ saturation: 0.9 })
  .linear(0.93, 6)
  .toBuffer();

// The rim: clear in the middle, then fading to the ink, solid ink at the circle's edge and in the
// corners beyond it (the page clips the picture to the circle).
const shade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}">
<defs><radialGradient id="g" cx="50%" cy="50%" r="50%">
<stop offset="0.6" stop-color="${INK}" stop-opacity="0"/>
<stop offset="0.78" stop-color="${INK}" stop-opacity="0.35"/>
<stop offset="0.91" stop-color="${INK}" stop-opacity="0.8"/>
<stop offset="1" stop-color="${INK}" stop-opacity="1"/>
</radialGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>
</svg>`);
await sharp(toned)
  .composite([{ input: shade }])
  .flatten({ background: INK })
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile(out);
console.log(`Wrote ${path.relative(root, out)} from ${size} x ${size} px at (${left}, ${top}) of ${meta.width} x ${meta.height}.`);
