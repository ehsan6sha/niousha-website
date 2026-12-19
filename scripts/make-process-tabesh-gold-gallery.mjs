// Makes the drawing data for the "how it was made" sketch of the Tabesh table mark
// (content/process/tabesh-gold-gallery.json). Run it once, and again only if the shapes or the
// choices below change:
//   node scripts/make-process-tabesh-gold-gallery.mjs
//
// The mark was worked out with AI in a design chat. The shapes are that chat's own drawings of each
// step (scripts/process-sources/tabesh-gold-gallery.board.json, in a 256-unit box), so every page
// of the sketchbook shows them as they were. Five pages:
//   1 The frame: the step-cut tablet (Darya-ye Noor) and the oval (Noor-ol-Ein) pencilled over each
//     other, the marker going round the outline they share, the pencil rubbed out.
//   2 The table: the steps pencilled inside the frame, the marker drawing only the table, the steps
//     rubbed out, and the gold edge facing the light.
//   3 The name, on a navy page: the mark in ivory and gold, the eraser cutting the two gaps that
//     leave ت, and two diamond dots set in the cut up the side.
//   4 The dot, close up, last of all: a pencil sketches the sparkle (four points, sides drawn in),
//     the eraser rubs the diamonds out, and the gold marker sets two sparkles in their place.
//   5 The finished mark.
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'scripts', 'process-sources', 'tabesh-gold-gallery.board.json');
const out = path.join(root, 'content', 'process', 'tabesh-gold-gallery.json');
const B = JSON.parse(await readFile(src, 'utf8'));

// ---- geometry: the board's paths are "M x,y x,y ... Z" polygons (implicit lines)
const polys = (d) => d.split(/(?=M)/).filter((s) => s.trim()).map((s) => {
  const n = s.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const pts = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
  return pts;
});
const r1 = (v) => Math.round(v * 10) / 10;
/** A path moved onto the page: scaled by k about the board point o, which lands on the page point at. */
const place = (k, o, at) => ({
  pt: ([x, y]) => [r1(at[0] + (x - o[0]) * k), r1(at[1] + (y - o[1]) * k)],
  d(d) { return polys(d).map((p) => 'M' + p.map((q) => this.pt(q).join(' ')).join(' ') + 'Z').join(''); },
});
/** How far along a ray from c at angle a each edge of the polygons is met. */
function hits(ps, c, a) {
  const dx = Math.cos(a), dy = Math.sin(a), found = [];
  for (const p of ps) for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    const ex = x2 - x1, ey = y2 - y1, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - c[0]) * ey - (y1 - c[1]) * ex) / den, u = ((x1 - c[0]) * dy - (y1 - c[1]) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1) found.push(t);
  }
  return found.sort((m, n) => n - m);
}
/**
 * The pen's way round a shape, even in angle, from a0 to a1 about c: on its outermost line
 * ('outer'), or halfway between its two outermost lines, the middle of a band ('mid').
 */
function track(d, c, a0, a1, mode, n = 48) {
  const ps = polys(d), pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, h = hits(ps, c, a);
    if (!h.length) { pts.push(null); continue; }
    const r = mode === 'mid' && h.length > 1 ? (h[0] + h[1]) / 2 : h[0];
    pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]);
  }
  // a ray that misses (past the end of an open shape) keeps the nearest point found
  for (let i = 0; i < pts.length; i++) if (!pts[i]) pts[i] = pts.slice(0, i).reverse().find(Boolean) || pts.find(Boolean);
  return pts;
}
const deg = (x) => (x * Math.PI) / 180;

// ---- where the steps sit on the page (the page is 1080 square)
const S = 3.84; // the finished mark fills the page as it fills its picture (84% of the height)
const main = place(S, [128, 128], [540, 540]);
const [vx, vy, vw] = B.detailView; // the close-up of the dot, nine times larger, a little right of centre
const near = place(9, [vx + vw / 2, vy + vw / 2], [610, 540]);
const sketch = place(1.9, [128, 128], [300, 520]); // the sparkle pencilled beside it

const items = [];
/** A shape on page p; `w` gives its sweep: centre (board units), start and end angle, pen mode. */
function shape(id, p, pl, d, c, o = {}) {
  const it = { id, p, d: pl.d(d), c, ...(o.a ? { a: o.a } : {}), ...(o.lw ? { lw: o.lw } : {}), ...(o.show ? { show: 1 } : {}) };
  if (o.pop) it.pop = pl.pt(o.pop);
  if (o.w) {
    const [cx, cy, a0, a1, mode] = o.w;
    it.w = { c: pl.pt([cx, cy]), a0: r1(a0 * 1000) / 1000, a1: r1(a1 * 1000) / 1000, track: track(d, [cx, cy], a0, a1, mode).map(pl.pt) };
  }
  items.push(it);
  return id;
}
const ROUND = [-Math.PI / 2, (3 * Math.PI) / 2]; // all the way round, from the top, clockwise
const centreOf = (d) => { const p = polys(d)[0], xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };

// 1 The frame
shape('tablet', 0, main, B.tablet, 'pencil', { a: 0.85, w: [128, 128, ...ROUND, 'outer'] });
shape('oval', 0, main, B.oval, 'pencil', { a: 0.85, w: [128, 128, deg(-90), deg(270), 'outer'] });
shape('frame1', 0, main, B.frame, 'ink', { w: [128, 128, ...ROUND, 'mid'] });
// 2 The table
shape('frame2', 1, main, B.frame, 'ink', { show: 1 });
shape('steps', 1, main, B.steps, 'pencil', { a: 0.85, w: [128, 128, ...ROUND, 'outer'] });
shape('table', 1, main, B.table, 'ink', { w: [128, 128, ...ROUND, 'mid'] });
// the edge facing the light: from its left end along the top, round the corner and down the side
shape('edge', 1, main, B.edge, 'gold', { w: [128, 128, deg(-107.5), deg(3.5), 'mid'] });
// 3 The name: the mark whole, with the two pieces the cuts take still in place; then the two
// diamond dots set in the cut up the side
shape('mark', 2, main, B.mark, 'ivory', { show: 1 });
const gapBottom = 'M107,190 113.8,190 113.8,198 107,198Z'; // overlapping their neighbours a little: no seam
const gapSide = 'M164,129.6 172,129.6 172,163.9 164,163.9Z';
shape('gapB', 2, main, gapBottom, 'ivory', { show: 1 });
shape('gapS', 2, main, gapSide, 'ivory', { show: 1 });
shape('edge3', 2, main, B.edge, 'gold', { show: 1 });
B.diamonds.forEach((d, i) => shape(`dia${i}`, 2, main, d, 'gold', { pop: centreOf(d) }));
// 4 The dot, close up, last: a pencil sketches the sparkle beside the diamonds, the eraser rubs the
// diamonds out, and the gold marker sets two sparkles in their place: same places, same weight
shape('dNavy', 3, near, B.detailNavy, 'ink', { show: 1 });
shape('dEdge', 3, near, B.edge, 'gold', { show: 1 });
B.diamonds.forEach((d, i) => shape(`dDia${i}`, 3, near, d, 'gold', { show: 1 }));
shape('sketch', 3, sketch, B.sparkleBig, 'pencil', { lw: 2.2 / 1.9 * 2, a: 0.9, w: [128, 128, ...ROUND, 'outer'] });
B.sparkles.forEach((d, i) => shape(`dsp${i}`, 3, near, d, 'gold', { pop: centreOf(d) }));
// 5 The finished mark
shape('mark5', 4, main, B.mark, 'ivory', { show: 1 });
shape('edge5', 4, main, B.edge, 'gold', { show: 1 });
B.sparkles.forEach((d, i) => shape(`sp${i}`, 4, main, d, 'gold', { show: 1 }));

// ---- the timeline, at a natural pace, then sped up evenly to fit
const mid = (pl, pt) => pl.pt(pt);
const PACE = [
  // 1 The frame
  { k: 'draw', i: 'tablet', tool: 'pencil', d: 0.85 }, // the hand comes on with the drawing itself
  { k: 'draw', i: 'oval', d: 0.65 },
  { k: 'tool', tool: 'marker', d: 0.35 },
  { k: 'draw', i: 'frame1', d: 1.0 },
  { k: 'tool', tool: 'eraser', d: 0.35 },
  { k: 'erase', i: ['tablet', 'oval'], at: mid(main, [128, 128]), r: [150, 260], d: 0.6 },
  { k: 'turn', d: 0.75 },
  // 2 The table
  { k: 'draw', i: 'steps', tool: 'pencil', d: 0.8 },
  { k: 'tool', tool: 'marker', d: 0.35 },
  { k: 'draw', i: 'table', d: 0.75 },
  { k: 'tool', tool: 'eraser', d: 0.35 },
  { k: 'erase', i: ['steps'], at: mid(main, [128, 128]), r: [150, 230], d: 0.5 },
  { k: 'tool', tool: 'marker', tip: 'gold', d: 0.35 },
  { k: 'draw', i: 'edge', d: 0.6 },
  { k: 'turn', d: 0.75 },
  // 3 The name: the cuts, then the diamond dots in the side cut
  { k: 'erase', tool: 'eraser', i: ['gapB'], at: mid(main, [110.4, 194]), r: [10, 8], d: 0.45 },
  { k: 'erase', i: ['gapS'], at: mid(main, [168, 146.7]), r: [8, 46], d: 0.45 },
  { k: 'tool', tool: 'marker', tip: 'gold', d: 0.35 },
  { k: 'pop', i: 'dia0', d: 0.26 },
  { k: 'pop', i: 'dia1', d: 0.26 },
  { k: 'turn', d: 0.75 },
  // 4 The dot, close up: diamonds become sparkles
  { k: 'draw', i: 'sketch', tool: 'pencil', d: 0.85 },
  { k: 'tool', tool: 'eraser', d: 0.35 },
  { k: 'erase', i: ['dDia0', 'dDia1'], at: mid(near, [168, 146.5]), r: [26, 70], d: 0.55 },
  { k: 'tool', tool: 'marker', tip: 'gold', d: 0.35 },
  { k: 'pop', i: 'dsp0', d: 0.26 },
  { k: 'pop', i: 'dsp1', d: 0.26 },
  { k: 'turn', d: 0.75 },
  // 5 The finished mark, held a moment
  { k: 'leave', d: 0.5 },
];const LENGTH = 9.6; // seconds, the whole motion
const speed = PACE.reduce((a, s) => a + s.d, 0) / LENGTH;
const steps = PACE.map((s) => ({ ...s, d: Math.round((s.d / speed) * 1000) / 1000 }));

const scene = {
  v: 1,
  kind: 'pages',
  note: 'Made by scripts/make-process-tabesh-gold-gallery.mjs from scripts/process-sources/tabesh-gold-gallery.board.json. Coordinates are page pixels (1080 square).',
  box: [0, 0, 1080, 1080],
  colors: { paper: '#f5f0e6', rule: '#e3dbcb', pencil: '#7d7b77', ink: '#1d2b45', gold: '#c69c5d', ivory: '#f4efe7', navy: '#1d2b45' },
  pages: [{ bg: 'paper' }, { bg: 'paper' }, { bg: 'navy', rule: 'rgba(255,255,255,.035)' }, { bg: 'paper' }, { bg: 'navy', rule: 'rgba(255,255,255,.035)' }],
  items,
  steps,
  // the project's photographed process sheet (its third picture, 02.jpg): the film lays it out with
  // the sketches behind the finished work, and leaves it out of the pieces
  photos: [2],
};
const json = JSON.stringify(scene);
await writeFile(out, json + '\n');
console.log(`Wrote ${path.relative(root, out)} (${(json.length / 1024).toFixed(1)} KB): ${items.length} shapes on ${scene.pages.length} pages, ${steps.length} steps, ${steps.reduce((a, s) => a + s.d, 0).toFixed(2)} s (natural pace ${(speed * LENGTH).toFixed(1)} s, x${speed.toFixed(2)}).`);
