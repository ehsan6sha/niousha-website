// Colour helpers: contrast, dominant colour of an image, and a text-safe palette.

const WHITE = '#ffffff';
const INK = '#121413';
const NEUTRAL = [43, 42, 40]; // used when an image has no real colour of its own
const MIN_CONTRAST = 4.5;

export function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

export function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours, from 1 to 21. */
export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/**
 * Turns one colour into the set a project page needs.
 *   dot    the colour as found (the dot on the lettering)
 *   bg     page background: the same colour, darkened only if no text colour is readable on it
 *   fg     body text: white or ink, whichever reads better
 *   accent small label text: a tint between fg and bg that still passes contrast
 */
export function fitPalette(rgb) {
  const dot = rgbToHex(rgb);
  let bgRgb = rgb.slice();
  let bg = rgbToHex(bgRgb);
  const best = () => (contrast(WHITE, bg) >= contrast(INK, bg) ? WHITE : INK);
  let fg = best();
  // A narrow band of mid-tones is readable with neither white nor ink: darken until white works.
  for (let i = 0; i < 60 && contrast(fg, bg) < MIN_CONTRAST; i++) {
    bgRgb = bgRgb.map((v) => v * 0.96);
    bg = rgbToHex(bgRgb);
    fg = WHITE;
  }
  let accent = fg;
  for (const t of [0.28, 0.2, 0.12, 0.06]) {
    const candidate = rgbToHex(mix(hexToRgb(fg), hexToRgb(bg), t));
    if (contrast(candidate, bg) >= MIN_CONTRAST) { accent = candidate; break; }
  }
  return { dot, bg, fg, accent };
}

/**
 * The colour that best represents an image: the most common vivid colour,
 * so a bright subject wins over a larger area of white or grey background.
 * @param {Uint8Array} pixels raw pixel data
 * @param {number} channels 3 (RGB) or 4 (RGBA)
 */
export function pickDominant(pixels, channels = 3) {
  const buckets = new Map();
  for (let i = 0; i + 2 < pixels.length; i += channels) {
    if (channels === 4 && pixels[i + 3] < 128) continue;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const key = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4);
    let bucket = buckets.get(key);
    if (!bucket) { bucket = { n: 0, r: 0, g: 0, b: 0 }; buckets.set(key, bucket); }
    bucket.n++; bucket.r += r; bucket.g += g; bucket.b += b;
  }
  let winner = null;
  let winnerScore = -1;
  let winnerSat = 0;
  for (const bucket of buckets.values()) {
    const r = bucket.r / bucket.n;
    const g = bucket.g / bucket.n;
    const b = bucket.b / bucket.n;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const value = max / 255;
    // Vividness counts far more than area; near-black colours count for little.
    const score = bucket.n * (Math.pow(sat, 1.5) + 0.02) * (0.25 + 0.75 * value);
    if (score > winnerScore) { winnerScore = score; winner = [r, g, b]; winnerSat = sat; }
  }
  if (!winner || winnerSat < 0.12) return NEUTRAL.slice();
  return winner.map(Math.round);
}
