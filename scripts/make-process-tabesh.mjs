// Makes the drawing data for the "how it was made" sketch of the Tabesh swirl
// (content/process/tabesh.json) from the logo picture content/posts/tabesh/00.png. Run it once, and
// again only if that picture or the choices below change:
//   node scripts/make-process-tabesh.mjs
//
// The swirl is one word, تابش, written upright in Kereshmeh style with a calligraphy marker, its dots
// removed, then turned a quarter at a time about one point. In the picture each arm is two pieces of
// ink («تا», the long stroke, and «بش», the inner shape), and the sweep at the end of «بش» runs on
// through the centre into the opposite arm. So the word is traced once from the top arm, and the
// rest of its sweep is the opposite arm's sweep, turned back.
//
// Everything is in the picture's own pixels (1200 x 1200). The dots are where they are on
// Niousha's process sheet (content/posts/tabesh/02.jpg, first row), lined up with the top arm.
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'content', 'posts', 'tabesh', '00.png');
const out = path.join(root, 'content', 'process', 'tabesh.json');

const CX = 596, CY = 598; // the point the word turns about (found by testing the picture's symmetry)
const CUT = 10; // the arms touch at the centre: they are told apart outside this circle

const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const lum = (i) => 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
const paperL = lum(0);
let inkL = 255;
for (let i = 0; i < data.length; i += 3) inkL = Math.min(inkL, lum(i));
const v = new Float32Array(W * H); // how much ink covers each pixel, 0 to 1
for (let p = 0; p < W * H; p++) v[p] = Math.max(0, Math.min(1, (paperL - lum(p * 3)) / (paperL - inkL)));

/** The pixels of one piece of ink, found by filling from a point inside it. */
function piece(sx, sy) {
  const m = new Uint8Array(W * H);
  const st = [sy * W + sx];
  while (st.length) {
    const q = st.pop();
    if (m[q] || v[q] <= 0.5) continue;
    const x = q % W, y = (q / W) | 0;
    if (Math.hypot(x - CX, y - CY) < CUT) continue;
    m[q] = 1;
    if (x > 0) st.push(q - 1);
    if (x < W - 1) st.push(q + 1);
    if (y > 0) st.push(q - W);
    if (y < H - 1) st.push(q + W);
  }
  return m;
}

/** The ink coverage of one piece and its soft edge (2 px around it), nothing else. */
function field(m) {
  const f = new Float32Array(W * H);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    let near = false;
    for (let b = -2; b <= 2 && !near; b++) for (let a = -2; a <= 2; a++) if (m[(y + b) * W + x + a]) { near = true; break; }
    if (near && Math.hypot(x - CX, y - CY) >= CUT - 1) f[y * W + x] = v[y * W + x];
  }
  return f;
}

/** The outline at coverage 0.5 (marching squares), as closed rings of points between pixels. */
function rings(f) {
  const lvl = 0.5;
  const val = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : f[y * W + x]);
  const at = (x0, y0, v0, x1, y1, v1) => { const t = (lvl - v0) / (v1 - v0); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; };
  const key = (p) => p[0].toFixed(3) + ',' + p[1].toFixed(3);
  const segs = [];
  for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) {
    const a = val(x, y), b = val(x + 1, y), c = val(x + 1, y + 1), d = val(x, y + 1);
    const n = (a > lvl ? 8 : 0) | (b > lvl ? 4 : 0) | (c > lvl ? 2 : 0) | (d > lvl ? 1 : 0);
    if (n === 0 || n === 15) continue;
    const T = at(x, y, a, x + 1, y, b), R = at(x + 1, y, b, x + 1, y + 1, c), B = at(x, y + 1, d, x + 1, y + 1, c), L = at(x, y, a, x, y + 1, d);
    const pairs = { 1: [[B, L]], 2: [[R, B]], 3: [[R, L]], 4: [[T, R]], 5: [[T, L], [B, R]], 6: [[T, B]], 7: [[T, L]], 8: [[L, T]], 9: [[B, T]], 10: [[L, B], [R, T]], 11: [[R, T]], 12: [[L, R]], 13: [[B, R]], 14: [[L, B]] }[n];
    for (const [p, q] of pairs) segs.push([p, q]);
  }
  // walk the segments as a graph: each corner point joins two of them
  const by = new Map();
  segs.forEach((s, i) => { for (const p of s) { const k = key(p); if (!by.has(k)) by.set(k, []); by.get(k).push(i); } });
  const used = new Uint8Array(segs.length);
  const out = [];
  for (let i0 = 0; i0 < segs.length; i0++) {
    if (used[i0]) continue;
    used[i0] = 1;
    const ring = [segs[i0][0]];
    let cur = segs[i0][1];
    for (;;) {
      ring.push(cur);
      const next = (by.get(key(cur)) || []).find((j) => !used[j]);
      if (next === undefined) break;
      used[next] = 1;
      cur = key(segs[next][0]) === key(cur) ? segs[next][1] : segs[next][0];
    }
    if (ring.length > 20) out.push(ring);
  }
  return out;
}

/** Fewer points along a line, keeping it within eps pixels (Ramer-Douglas-Peucker). */
function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [i, j] = st.pop();
    const [x1, y1] = pts[i], [x2, y2] = pts[j];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
    let md = 0, mi = -1;
    for (let n = i + 1; n < j; n++) {
      const d = Math.abs((x2 - x1) * (y1 - pts[n][1]) - (x1 - pts[n][0]) * (y2 - y1)) / len;
      if (d > md) { md = d; mi = n; }
    }
    if (md > eps) { keep[mi] = 1; st.push([i, mi], [mi, j]); }
  }
  return pts.filter((_, n) => keep[n]);
}
function simplifyRing(r, eps) {
  let far = 0, fd = 0;
  r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > fd) { fd = d; far = i; } });
  return simplify(r.slice(0, far + 1), eps).concat(simplify(r.slice(far), eps).slice(1, -1));
}

const r1 = (x) => Math.round(x * 10) / 10;
/** A closed ring of points as a smooth SVG path (Catmull-Rom curves through the points). */
function smoothPath(pts) {
  const n = pts.length;
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d + 'Z';
}

/** The centreline of a piece (Zhang-Suen thinning) and the path along it between two points. */
function centreline(m) {
  const s = new Uint8Array(m);
  const at = (x, y) => s[y * W + x];
  for (let changed = true; changed;) {
    changed = false;
    for (const step of [0, 1]) {
      const del = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (!at(x, y)) continue;
        const P = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
        const B = P.reduce((a, b) => a + b, 0);
        if (B < 2 || B > 6) continue;
        let A = 0;
        for (let i = 0; i < 8; i++) if (!P[i] && P[(i + 1) % 8]) A++;
        if (A !== 1) continue;
        if (step === 0 ? (P[0] * P[2] * P[4] || P[2] * P[4] * P[6]) : (P[0] * P[2] * P[6] || P[0] * P[4] * P[6])) continue;
        del.push(y * W + x);
      }
      if (del.length) { changed = true; for (const q of del) s[q] = 0; }
    }
  }
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  const nb = (q) => { const x = q % W, y = (q / W) | 0; return N8.map(([a, b]) => (y + b) * W + x + a).filter((r) => s[r]); };
  const pix = [];
  for (let q = 0; q < W * H; q++) if (s[q]) pix.push(q);
  const nearest = ([x, y]) => pix.reduce((b, q) => { const d = Math.hypot(q % W - x, ((q / W) | 0) - y); return d < b[1] ? [q, d] : b; }, [-1, 1e9])[0];
  // the half width of the ink at a point: distance to the nearest paper
  const half = (x, y) => {
    for (let r = 1; r < 80; r++) for (let a = 0; a < 48; a++) {
      const X = Math.round(x + r * Math.cos(a * Math.PI / 24)), Y = Math.round(y + r * Math.sin(a * Math.PI / 24));
      if (!m[Y * W + X]) return r - 0.5;
    }
    return 80;
  };
  return (from, to) => {
    const a = nearest(from), z = nearest(to);
    const prev = new Map([[a, -1]]);
    const queue = [a];
    while (queue.length) { const q = queue.shift(); if (q === z) break; for (const r of nb(q)) if (!prev.has(r)) { prev.set(r, q); queue.push(r); } }
    const line = [];
    for (let q = z; q !== -1; q = prev.get(q)) line.push([q % W, (q / W) | 0]);
    line.reverse();
    // every 4th pixel, smoothed a little, with the half width there
    const pts = line.filter((_, i) => i % 4 === 0 || i === line.length - 1);
    return pts.map(([x, y], i) => {
      const p0 = pts[Math.max(0, i - 1)], p2 = pts[Math.min(pts.length - 1, i + 1)];
      const sx = (p0[0] + 2 * x + p2[0]) / 4, sy = (p0[1] + 2 * y + p2[1]) / 4;
      return [r1(sx), r1(sy), r1(half(x, y))];
    });
  };
}

const turn = ([x, y], deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [CX + c * (x - CX) - s * (y - CY), CY + s * (x - CX) + c * (y - CY)]; };

// ---- the two pieces of the top arm, and the pen's paths through them (in writing order)
const tailMask = piece(600, 300); // «تا»: the long stroke
const bodyMask = piece(560, 440); // «بش»: the inner shape
const outline = (m) => rings(field(m)).map((r) => smoothPath(simplifyRing(r, 0.35))).join('');
const tailPath = centreline(tailMask);
const bodyPath = centreline(bodyMask);
// ت at the hook, then the alef rises from the join to its fine tip
const strokeTa = tailPath([679, 483], [583, 99]);
// ب from its hook, along the teeth of ش, to the curl at the top
const strokeBe = bodyPath([642, 521], [486, 395]);
// the sweep of ش, from the teeth down through the centre
const sweepIn = bodyPath([518, 449], [600, 586]);
// beyond the centre the sweep follows the opposite arm's sweep (the same line turned 180 degrees),
// thinning to a hairline; that part of the ink is hidden inside the opposite arm in the logo
const sweepOut = sweepIn.slice().reverse().map(([x, y]) => turn([x, y], 180));
const outLen = sweepOut.length;
const sweepOutPts = sweepOut.map(([x, y], i) => [r1(x), r1(y), r1(2.4 * (1 - i / outLen) + 0.4)]);
const strokeSweep = sweepIn.concat([[CX, CY, 2.2]], sweepOutPts);
// the hairline beyond the centre as a shape of its own: the line, widened by its half width
function ribbon(pts) {
  const left = [], right = [];
  pts.forEach(([x, y, h], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    left.push([x - dy / len * h, y + dx / len * h]);
    right.push([x + dy / len * h, y - dx / len * h]);
  });
  const tip = pts[pts.length - 1];
  return smoothPath(left.concat([[tip[0], tip[1]]], right.reverse()));
}
const sweepShape = ribbon([[CX, CY, 2.2]].concat(sweepOutPts));

// ---- dots (from the process sheet, lined up with this arm): ت, ب, then ش; each a marker's rhombus
const dot = (x, y, group) => ({ x, y, group, a: 70, w: 34, h: 24 });
const dots = [
  dot(709, 371, 0), dot(707, 411, 0), // ت
  dot(583, 617, 1), // ب
  dot(544, 316, 2), dot(529, 357, 2), dot(560, 360, 2), // ش
];
// pencil rings round each group of dots, as on her sheet; the eraser then rubs out each group
const ringsAround = [{ x: 708, y: 391, r: 44 }, { x: 583, y: 617, r: 27 }, { x: 544, y: 343, r: 52 }];

// ---- the timeline: each step and how long it takes, in seconds
// written at a natural pace, then played faster as a whole so it all takes under 10 seconds
const PACE = [
  { k: 'enter', tool: 'marker', d: 0.5 },
  { k: 'write', s: 0, d: 1.5 },
  { k: 'write', s: 1, d: 1.15 },
  { k: 'write', s: 2, d: 0.8 },
  ...dots.map((_, i) => ({ k: 'dot', i, d: 0.18 })),
  { k: 'tool', tool: 'pencil', d: 0.5 },
  ...ringsAround.map((_, i) => ({ k: 'ring', i, d: 0.32 })),
  { k: 'tool', tool: 'eraser', d: 0.45 },
  ...ringsAround.map((_, i) => ({ k: 'erase', i, d: 0.42 })),
  { k: 'leave', d: 0.35 },
  { k: 'pin', d: 0.4 },
  { k: 'swing', to: 90, d: 0.6 }, { k: 'wait', d: 0.12 },
  { k: 'swing', to: 180, d: 0.6 }, { k: 'wait', d: 0.12 },
  { k: 'swing', to: 270, d: 0.6 }, { k: 'fade', d: 0.35 },
  { k: 'turn', d: 0.9 },
  { k: 'ink', d: 1.2 },
];
const LENGTH = 9.6; // seconds, the whole motion
const speed = PACE.reduce((a, s) => a + s.d, 0) / LENGTH;
const steps = PACE.map((s) => ({ ...s, d: Math.round((s.d / speed) * 1000) / 1000 }));

const scene = {
  v: 1,
  note: 'Made by scripts/make-process-tabesh.mjs from content/posts/tabesh/00.png. Coordinates are the picture\'s pixels.',
  box: [60, 60, 1080, 1080],
  centre: [CX, CY],
  turns: [0, 90, 180, 270],
  colors: { paper: '#f5f0e6', rule: '#e3dbcb', pencil: '#7d7b77', ink: '#1d2b45', page: '#d4c6ac', pageInk: '#1d2b45' },
  pieces: [outline(tailMask), outline(bodyMask), sweepShape],
  strokes: [strokeTa, strokeBe, strokeSweep],
  dots,
  rings: ringsAround,
  steps,
};
const json = JSON.stringify(scene);
await writeFile(out, json + '\n');
console.log(`Wrote ${path.relative(root, out)} (${(json.length / 1024).toFixed(1)} KB): ${scene.strokes.map((s) => s.length).join(' + ')} pen points, ${steps.length} steps, ${steps.reduce((a, s) => a + s.d, 0).toFixed(1)} s.`);
