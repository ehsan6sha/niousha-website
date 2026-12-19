// Makes the drawing data for the "how it was made" sketch of the Parastoo Dance Studio mark
// (content/process/parastoo-dance-studio.json) from the logo picture
// content/posts/parastoo-dance-studio/00.png. Run it once, and again only if that picture or the
// choices below change:
//   node scripts/make-process-parastoo-dance-studio.mjs
//
// The mark is پ (pe) and a circle. Three pages of the sketchbook:
//   1 پ is written lying down, as a letter is, with its three dots below it. The dots are rubbed out
//     and set on the letter's own line, one after another, and then the letter is turned upright.
//   2 The circle came from a photo on Instagram: a dancer in a white skirt, seen from above, turning
//     in sama, the skirt opened into a circle. A print of that post is taped in, the skirt's hem is
//     traced in pencil and inked as the circle, and the print is taken off the page.
//   3 On the mark's green, the circle and the letter come together.
// The shapes of the letter, its squares and the circle are traced from the picture (its pixels,
// 1200 x 1200). The post is drawn, not the photo itself: what it shows is the dancer, from above.
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'content', 'posts', 'parastoo-dance-studio', '00.png');
const out = path.join(root, 'content', 'process', 'parastoo-dance-studio.json');

const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const BG_R = 24, GOLD_R = 218; // the red of the green ground and of the gold
const TEXT_TOP = 945; // the words under the mark start here
const v = new Float32Array(W * H); // how much gold covers each pixel, 0 to 1
for (let y = 0; y < TEXT_TOP; y++) for (let x = 0; x < W; x++) v[y * W + x] = Math.max(0, Math.min(1, (data[(y * W + x) * 3] - BG_R) / (GOLD_R - BG_R)));
const gold = (q) => v[q] > 0.5;

// ---- the three squares: measured on the picture, tilted 16.5 degrees, corner to corner
const SQ_ANGLE = (-16.5 * Math.PI) / 180;
const quads = [
  [[595, 501], [632.5, 490], [643.75, 523.75], [606, 536]],
  [[568.75, 548.75], [606.25, 537.5], [618.75, 571.25], [581.25, 582.5]],
  [[546.25, 593.75], [583.75, 583.75], [595, 618.75], [557.5, 630]],
];
const inside = (p, [x, y]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const grow = (p, k) => { const cx = p.reduce((a, q) => a + q[0], 0) / 4, cy = p.reduce((a, q) => a + q[1], 0) / 4; return p.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); };
const squares = quads.map((q) => {
  const big = grow(q, 1.2);
  let sx = 0, sy = 0, n = 0, cov = 0;
  for (let y = 470; y < 650; y++) for (let x = 530; x < 660; x++) if (inside(big, [x + 0.5, y + 0.5])) { const c = v[y * W + x]; cov += c; sx += c * x; sy += c * y; n++; }
  const c = [sx / cov + 0.5, sy / cov + 0.5], side = Math.sqrt(cov);
  const h = side / 2, cs = Math.cos(SQ_ANGLE), sn = Math.sin(SQ_ANGLE);
  return { c, side, pts: [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => [c[0] + a * cs - b * sn, c[1] + a * sn + b * cs]) };
});
const nearSquares = (x, y) => quads.some((q) => inside(grow(q, 1.45), [x, y]));

// ---- circles fitted to points (least squares)
function fitCircle(pts) {
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, sz = 0;
  for (const [x, y] of pts) { const z = x * x + y * y; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; sz += z; }
  const n = pts.length;
  // solve [sxx sxy sx; sxy syy sy; sx sy n] [a b c] = [sxz syz sz]
  const M = [[sxx, sxy, sx, sxz], [sxy, syy, sy, syz], [sx, sy, n, sz]];
  for (let i = 0; i < 3; i++) { const p = M[i][i]; for (let j = i; j < 4; j++) M[i][j] /= p; for (let k = 0; k < 3; k++) if (k !== i) { const f = M[k][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; } }
  const [a, b, c] = [M[0][3], M[1][3], M[2][3]];
  const cx = a / 2, cy = b / 2;
  return { c: [cx, cy], r: Math.sqrt(c + cx * cx + cy * cy) };
}

// the letter's line: the middle of its run of gold, row by row, away from the circle's crossings
const mids = [];
{
  // followed down from its top end: on each row, the run of gold nearest to where the line was heading
  let px = 680, py = 140, slope = 0.5;
  for (let y = 140; y < 915; y += 2) {
    const skip = (y > 250 && y < 310) || (y > 470 && y < 660) || (y > 780 && y < 830);
    const runs = []; let s = -1;
    for (let x = 0; x <= W; x++) { const on = x < W && gold(y * W + x); if (on && s < 0) s = x; if (!on && s >= 0) { runs.push([s, x - 1]); s = -1; } }
    const want = px + slope * (y - py);
    const best = runs.map((r) => [(r[0] + r[1]) / 2 + 0.5, r[1] - r[0]]).sort((m, n) => Math.abs(m[0] - want) - Math.abs(n[0] - want))[0];
    if (skip || !best || Math.abs(best[0] - want) > 14 || best[1] > 40) continue;
    if (y - py <= 12) slope = slope * 0.6 + ((best[0] - px) / (y - py || 1)) * 0.4;
    px = best[0]; py = y;
    mids.push([best[0], y + 0.5]);
  }
}// The line is an S, not an arc: a smooth curve x(y) through those middles (least squares, degree 7)
function fitPoly(pts, deg) {
  const ym = 525, ys = 400, n = deg + 1;
  const A = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  for (const [x, y] of pts) { const t = (y - ym) / ys, pw = Array.from({ length: n }, (_, k) => t ** k); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += pw[i] * pw[j]; A[i][n] += pw[i] * x; } }
  for (let i = 0; i < n; i++) { const p = A[i][i]; for (let j = i; j <= n; j++) A[i][j] /= p; for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } }
  const c = A.map((r) => r[n]);
  return (y) => c.reduce((s, ck, k) => s + ck * ((y - ym) / ys) ** k, 0);
}
const xAt = fitPoly(mids, 7);
const worst = Math.max(...mids.map(([x, y]) => Math.abs(x - xAt(y))));
if (process.env.DEBUG_MIDS) console.log(mids.map(([x, y]) => `y${y|0} x${x.toFixed(0)} fit${xAt(y).toFixed(0)}`).join('  '));
// where the line starts and ends: the last rows with gold on the curve
let yTop = 140, yBot = 915;
while (yTop > 90 && gold((yTop - 1) * W + Math.round(xAt(yTop - 1)))) yTop--;
while (yBot < TEXT_TOP - 1 && gold((yBot + 1) * W + Math.round(xAt(yBot + 1)))) yBot++;
const CL = []; // the centreline, top to bottom, every pixel row
for (let y = yTop; y <= yBot; y++) CL.push([xAt(y + 0.5), y + 0.5]);
const dCL = (x, y) => { let m = Infinity; const i0 = Math.max(0, Math.floor(y - yTop) - 40), i1 = Math.min(CL.length - 1, Math.floor(y - yTop) + 40); for (let i = i0; i <= i1; i++) m = Math.min(m, Math.hypot(x - CL[i][0], y - CL[i][1])); return m; };
const DIST = new Float32Array(W * H).fill(Infinity); // each pixel's distance from the centreline (near it only)
for (let y = Math.max(0, yTop - 30); y < Math.min(TEXT_TOP, yBot + 30); y++) { const cx = xAt(y + 0.5); for (let x = Math.max(0, Math.floor(cx - 60)); x < Math.min(W, cx + 60); x++) DIST[y * W + x] = dCL(x + 0.5, y + 0.5); }
const HW = 10.5; // the letter's half-width, and a little more: its own gold, not the circle's
// the circle: every gold pixel that is not the letter or its squares
const ringPts = [];
for (let y = 0; y < TEXT_TOP; y += 2) for (let x = 0; x < W; x += 2) if (gold(y * W + x) && DIST[y * W + x] > 28 && !nearSquares(x, y)) ringPts.push([x + 0.5, y + 0.5]);
const RING = fitCircle(ringPts);
const dRing = (x, y) => Math.hypot(x - RING.c[0], y - RING.c[1]) - RING.r;

const mask = (test) => { const m = new Uint8Array(W * H); for (let y = 0; y < TEXT_TOP; y++) for (let x = 0; x < W; x++) if (test(x + 0.5, y + 0.5, y * W + x)) m[y * W + x] = 1; return m; };
// where the circle crosses the letter, only the letter's own width (about 15 px) is the letter's
const strokeM = mask((x, y, q) => gold(q) && DIST[q] < (Math.abs(dRing(x, y)) < 16 ? 8 : HW) && !nearSquares(x, y));
const ringM = mask((x, y, q) => gold(q) && Math.abs(dRing(x, y)) < 34 && DIST[q] >= HW && !nearSquares(x, y));
// the letter before its dots were set in it: one unbroken line through where the squares are
const whole = new Float32Array(W * H);
for (let q = 0; q < W * H; q++) if (strokeM[q]) whole[q] = v[q];
for (let y = 470; y < 660; y++) for (let x = 520; x < 670; x++) if (nearSquares(x + 0.5, y + 0.5)) whole[y * W + x] = Math.max(whole[y * W + x], Math.max(0, Math.min(1, 9.5 - DIST[y * W + x])));
// the circle alone: its band carried on through where the letter crosses it, at its own width there
const ringBand = (() => {
  const N = 360, lo = new Array(N).fill(Infinity), hi = new Array(N).fill(-Infinity);
  for (let q = 0; q < W * H; q++) if (ringM[q] && v[q] > 0.7) { const x = (q % W) + 0.5, y = ((q / W) | 0) + 0.5, k = ((Math.round((Math.atan2(y - RING.c[1], x - RING.c[0]) * N) / (2 * Math.PI)) % N) + N) % N, r = Math.hypot(x - RING.c[0], y - RING.c[1]); lo[k] = Math.min(lo[k], r); hi[k] = Math.max(hi[k], r); }
  const fill = (arr) => arr.map((val, k) => { if (isFinite(val)) return val; let a = 1; while (!isFinite(arr[(k - a + N) % N]) || !isFinite(arr[(k + a) % N])) a++; return (arr[(k - a + N) % N] + arr[(k + a) % N]) / 2; });
  return { N, lo: fill(lo), hi: fill(hi) };
})();
const ringF = (() => {
  const f = new Float32Array(W * H);
  for (let y = 2; y < TEXT_TOP - 2; y++) for (let x = 2; x < W - 2; x++) {
    const q = y * W + x;
    let near = false;
    for (let b = -2; b <= 2 && !near; b++) for (let a = -2; a <= 2; a++) if (ringM[q + b * W + a]) { near = true; break; }
    if (near && DIST[q] >= HW - 2) f[q] = v[q];
    if (DIST[q] < HW + 2) { // under the letter: the circle's own band at this angle
      const px = x + 0.5 - RING.c[0], py = y + 0.5 - RING.c[1], r = Math.hypot(px, py);
      const k = ((Math.round((Math.atan2(py, px) * ringBand.N) / (2 * Math.PI)) % ringBand.N) + ringBand.N) % ringBand.N;
      f[q] = Math.max(f[q], Math.max(0, Math.min(1, Math.min(r - ringBand.lo[k], ringBand.hi[k] - r) + 0.5)));
    }
  }
  return f;
})();

// ---- outlines (marching squares, simplified, smoothed), as in make-process-tabesh.mjs
function field(m) {
  const f = new Float32Array(W * H);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    let near = false;
    for (let b = -2; b <= 2 && !near; b++) for (let a = -2; a <= 2; a++) if (m[(y + b) * W + x + a]) { near = true; break; }
    if (near) f[y * W + x] = v[y * W + x];
  }
  return f;
}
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
  const by = new Map();
  segs.forEach((s, i) => { for (const p of s) { const k = key(p); if (!by.has(k)) by.set(k, []); by.get(k).push(i); } });
  const used = new Uint8Array(segs.length);
  const res = [];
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
    if (ring.length > 12) res.push(ring);
  }
  return res;
}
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
    for (let n = i + 1; n < j; n++) { const d = Math.abs((x2 - x1) * (y1 - pts[n][1]) - (x1 - pts[n][0]) * (y2 - y1)) / len; if (d > md) { md = d; mi = n; } }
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
function smoothPath(pts) {
  const n = pts.length;
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d + 'Z';
}
const outline = (f, eps) => rings(f).map((r) => smoothPath(simplifyRing(r, eps))).join('');
const poly = (pts) => 'M' + pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join(' ') + 'Z';

const strokePath = outline(field(strokeM), 0.6);
const wholePath = outline(whole, 0.6);
const ringPath = outline(ringF, 0.7);

// ---- the pen's ways: along the letter from its top end (its right end, lying down), and round the circle
function wayAlong(m, c, a0, a1, fallback, n = 64) {
  const sums = Array.from({ length: n + 1 }, () => [0, 0]);
  for (let q = 0; q < W * H; q++) if (m[q]) {
    const x = (q % W) + 0.5, y = ((q / W) | 0) + 0.5;
    let a = Math.atan2(y - c[1], x - c[0]);
    while (a < Math.min(a0, a1) - 0.01) a += 2 * Math.PI;
    while (a > Math.max(a0, a1) + 0.01) a -= 2 * Math.PI;
    const k = Math.round(((a - a0) / (a1 - a0)) * n);
    if (k < 0 || k > n) continue;
    sums[k][0] += Math.hypot(x - c[0], y - c[1]) * v[q]; sums[k][1] += v[q];
  }
  return sums.map(([s, w], k) => { const a = a0 + ((a1 - a0) * k) / n, r = w > 2 ? s / w : fallback; return [r1(c[0] + Math.cos(a) * r), r1(c[1] + Math.sin(a) * r)]; });
}
// the pen goes down the letter's centreline from its top end; what it has drawn is the sweep of a
// line turning about a point on the hollow side of the S, far enough away that it meets the letter
// once at every angle
const O = (() => { const f = fitCircle(mids); return f.c; })();
const angOf = (p) => Math.atan2(p[1] - O[1], p[0] - O[0]);
const topEnd = CL[0], botEnd = CL[CL.length - 1];
const L0 = angOf(topEnd), L1 = angOf(botEnd);
const angs = CL.map(angOf);
for (let i = 1; i < angs.length; i++) if ((angs[i] - angs[i - 1]) * (L1 - L0) < 0) throw new Error(`the letter turns back on itself as seen from ${O.map(Math.round)} at row ${CL[i][1]}`);
const lineTrack = Array.from({ length: 65 }, (_, k) => { const a = L0 + ((L1 - L0) * k) / 64; let i = 0; while (i < angs.length - 2 && (angs[i + 1] - a) * (L1 - L0) < 0) i++; const u = (a - angs[i]) / (angs[i + 1] - angs[i] || 1); return [r1(lerp2(CL[i][0], CL[i + 1][0], u)), r1(lerp2(CL[i][1], CL[i + 1][1], u))]; });
function lerp2(p, q, u) { return p + (q - p) * Math.max(0, Math.min(1, u)); }
const lineWay = { c: O.map(r1), a0: r1(L0 * 1000) / 1000, a1: r1(L1 * 1000) / 1000, track: lineTrack };
const RING_A = [-Math.PI / 2, (3 * Math.PI) / 2];
const ringWay = { c: RING.c.map(r1), a0: r1(RING_A[0] * 1000) / 1000, a1: r1(RING_A[1] * 1000) / 1000, track: wayAlong(ringM, RING.c, RING_A[0], RING_A[1], RING.r) };

// ---- lying down: turned so the pen goes from right to left along it and the bowl hangs below
const C = RING.c;
const phi = Math.atan2(botEnd[1] - topEnd[1], botEnd[0] - topEnd[0]);
const FROM = Math.PI - phi; // radians; the turn back to upright is the last move on page 1
const turnPt = ([x, y], r) => [C[0] + Math.cos(r) * (x - C[0]) - Math.sin(r) * (y - C[1]), C[1] + Math.sin(r) * (x - C[0]) + Math.cos(r) * (y - C[1])];
const lying = lineWay.track.map((p) => turnPt(p, FROM));
const low = lying.reduce((m, p) => (p[1] > m[1] ? p : m));
// پ's three dots, two over one, under the lowest point of the bowl: the same squares, turned with it
const side = squares[0].side, tilt = SQ_ANGLE + FROM;
const sq = ([cx, cy]) => { const h = side / 2, cs = Math.cos(tilt), sn = Math.sin(tilt); return poly([[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => [cx + a * cs - b * sn, cy + a * sn + b * cs])); };
const gap = side * 1.62, below = [[low[0] + gap / 2, low[1] + 78], [low[0] - gap / 2, low[1] + 78], [low[0], low[1] + 78 + side * 1.3]];

// ---- her Instagram: the reel on a phone, and the frame it was drawn from
// The frame is a still from the studio's reel on Instagram (prst.dance): the dancer turning in a
// field, her white skirt and sleeves swept out round her. It is drawn out of the phone onto the
// page, the sweep is followed in pencil, and that sweep is inked as the mark's circle.
const R = RING.r;
const FRAME = path.join(root, 'scripts', 'process-sources', 'parastoo-dance-studio.reel-frame.jpg');
const fr = await sharp(FRAME).raw().toBuffer({ resolveWithObject: true });
const FW = fr.info.width, FH = fr.info.height;
// the white of the skirt and sleeves: its extent is the sweep the pencil follows
let wx0 = FW, wx1 = 0, wy0 = FH, wy1 = 0;
for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const i = (y * FW + x) * fr.info.channels, r = fr.data[i], g = fr.data[i + 1], b = fr.data[i + 2]; if (r > 205 && g > 205 && b > 205 && Math.max(r, g, b) - Math.min(r, g, b) < 28) { wx0 = Math.min(wx0, x); wx1 = Math.max(wx1, x); wy0 = Math.min(wy0, y); wy1 = Math.max(wy1, y); } }
const sweep = { c: [(wx0 + wx1) / 2, (wy0 + wy1) / 2], rx: (wx1 - wx0) / 2, ry: (wy1 - wy0) / 2 };
const k = (R * 1.04) / sweep.rx; // the print's scale: the sweep as wide as the circle, a little more
const shot = [C[0] - sweep.c[0] * k, C[1] - sweep.c[1] * k, FW * k, FH * k].map(r1);
const pic = 'data:image/webp;base64,' + (await sharp(FRAME).resize(Math.round(FW * 0.62)).webp({ quality: 58 }).toBuffer()).toString('base64');
// the phone, standing on the right of the page, showing the reel
const PH = [760, 120, 310, 640], SC = [PH[0] + 12, PH[1] + 12, PH[2] - 24, PH[3] - 24];
const vidH = (SC[2] * FH) / FW, vid = [SC[0], SC[1] + (SC[3] - vidH) / 2 - 20, SC[2], vidH].map(r1);
const rect = (x, y, w, h, rr = 0) => rr ? `M${r1(x + rr)} ${r1(y)}H${r1(x + w - rr)}A${rr} ${rr} 0 0 1 ${r1(x + w)} ${r1(y + rr)}V${r1(y + h - rr)}A${rr} ${rr} 0 0 1 ${r1(x + w - rr)} ${r1(y + h)}H${r1(x + rr)}A${rr} ${rr} 0 0 1 ${r1(x)} ${r1(y + h - rr)}V${r1(y + rr)}A${rr} ${rr} 0 0 1 ${r1(x + rr)} ${r1(y)}Z` : `M${r1(x)} ${r1(y)}H${r1(x + w)}V${r1(y + h)}H${r1(x)}Z`;
const circ = (cx, cy, r, n = 40) => poly(Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }));
const line = (pts) => 'M' + pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join('L');
const heart = (x, y, s) => `M${r1(x)} ${r1(y + 0.3 * s)}C${r1(x)} ${r1(y - 0.1 * s)} ${r1(x + 0.5 * s)} ${r1(y - 0.1 * s)} ${r1(x + 0.5 * s)} ${r1(y + 0.22 * s)}C${r1(x + 0.5 * s)} ${r1(y - 0.1 * s)} ${r1(x + s)} ${r1(y - 0.1 * s)} ${r1(x + s)} ${r1(y + 0.3 * s)}C${r1(x + s)} ${r1(y + 0.62 * s)} ${r1(x + 0.5 * s)} ${r1(y + 0.85 * s)} ${r1(x + 0.5 * s)} ${r1(y + s)}C${r1(x + 0.5 * s)} ${r1(y + 0.85 * s)} ${r1(x)} ${r1(y + 0.62 * s)} ${r1(x)} ${r1(y + 0.3 * s)}Z`;
const ix = SC[0] + SC[2] - 34, iy = vid[1] + vid[3] + 24;
const phone = [
  { c: 'shadow', d: rect(PH[0] + 9, PH[1] + 12, PH[2], PH[3], 44) },
  { c: 'phone', d: rect(PH[0], PH[1], PH[2], PH[3], 44) },
  { c: 'screen', d: rect(SC[0], SC[1], SC[2], SC[3], 34) },
  { c: 'phone', d: rect(PH[0] + PH[2] / 2 - 46, SC[1] + 10, 92, 22, 11) },
  { c: 'white', text: 'Reels', at: [SC[0] + 22, SC[1] + 62], size: 26, weight: 700 },
  // the account, over the video: its round picture (the mark) and its name
  { c: 'green', d: circ(SC[0] + 38, vid[1] - 34, 19) },
  { c: 'gold', d: circ(SC[0] + 38, vid[1] - 34, 12), lw: 3 },
  { c: 'white', text: 'prst.dance', at: [SC[0] + 66, vid[1] - 34], size: 21, weight: 600 },
  // under it: like, comment, share, and the caption
  { c: 'white', d: heart(SC[0] + 22, iy, 26), lw: 3.5 },
  { c: 'white', d: circ(SC[0] + 76, iy + 13, 13, 28), lw: 3.5 },
  { c: 'white', d: line([[SC[0] + 108, iy + 2], [SC[0] + 136, iy], [SC[0] + 122, iy + 27], [SC[0] + 118, iy + 12], [SC[0] + 108, iy + 2]]), lw: 3.5 },
  { c: 'white', d: line([[ix, iy], [ix + 20, iy], [ix + 20, iy + 28], [ix + 10, iy + 20], [ix, iy + 28], [ix, iy]]), lw: 3.5 },
  { c: 'dim', d: rect(SC[0] + 22, iy + 52, 120, 13, 6.5) },
  { c: 'dim', d: rect(SC[0] + 22, iy + 76, 210, 11, 5.5) },
];
// the sweep, as the pencil follows it: an ellipse round the skirt and sleeves, a little tilted
const TILT = (-4 * Math.PI) / 180, ex = sweep.rx * k * 1.02, ey = sweep.ry * k * 1.06;
const ellAt = (a) => { const x = Math.cos(a) * ex, y = Math.sin(a) * ey; return [C[0] + x * Math.cos(TILT) - y * Math.sin(TILT), C[1] + x * Math.sin(TILT) + y * Math.cos(TILT)]; };
const ellAng = (a) => { const p = ellAt(a); return Math.atan2(p[1] - C[1], p[0] - C[0]); };
// the pen's way round it, at even angles about the centre (as the wedge opens)
const hemTrack = Array.from({ length: 73 }, (_, i) => { const want = RING_A[0] + ((RING_A[1] - RING_A[0]) * i) / 72; let best = 0, bd = 9; for (let j = 0; j < 720; j++) { const a = (j / 720) * 2 * Math.PI, d = Math.abs(Math.atan2(Math.sin(ellAng(a) - want), Math.cos(ellAng(a) - want))); if (d < bd) { bd = d; best = a; } } return ellAt(best).map(r1); });
const hemPath = poly(Array.from({ length: 96 }, (_, i) => ellAt((i / 96) * 2 * Math.PI)));
// ---- the shapes, page by page
const items = [];
const add = (it) => { items.push(it); return it.id; };
// 1 the letter
add({ id: 'pe', p: 0, g: 'pe', d: wholePath, c: 'ink', w: lineWay });
below.forEach((pt, i) => add({ id: `low${i}`, p: 0, d: sq(pt), c: 'ink', pop: pt.map(r1) }));
squares.forEach((s, i) => add({ id: `dot${i}`, p: 0, g: 'pe', d: poly(s.pts), c: 'ink', pop: s.c.map(r1) }));
// 2 the reel, the frame and the circle
const phoneIds = phone.map((o, i) => add({ id: `phone${i}`, p: 1, show: 1, ...o }));
add({ id: 'frame', p: 1, img: pic, from: vid, rect: shot, mat: 14, show: 1 });
add({ id: 'hem', p: 1, d: hemPath, c: 'lead', lw: 4.5, w: { c: C.map(r1), a0: ringWay.a0, a1: ringWay.a1, track: hemTrack } });
add({ id: 'ring', p: 1, d: ringPath, c: 'gold', eo: 1, w: ringWay });
// 3 together
add({ id: 'ring3', p: 2, same: 'ring', c: 'gold', eo: 1, show: 1 });
add({ id: 'pe3', p: 2, d: strokePath, c: 'gold', w: lineWay });
squares.forEach((s, i) => add({ id: `sq${i}`, p: 2, d: poly(s.pts), c: 'gold', pop: s.c.map(r1) }));

// ---- the timeline, at a natural pace, then sped up evenly to fit
const mid3 = below.reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3], [0, 0]).map(r1);
const PACE = [
  // 1 the letter, lying down, then upright
  { k: 'enter', tool: 'marker', d: 0.4 },
  { k: 'draw', i: 'pe', d: 1.1 },
  { k: 'pop', i: 'low0', d: 0.24 }, { k: 'pop', i: 'low1', d: 0.24 }, { k: 'pop', i: 'low2', d: 0.24 },
  { k: 'tool', tool: 'eraser', d: 0.35 },
  { k: 'erase', i: ['low0', 'low1', 'low2'], at: mid3, r: [side * 1.3, side * 1.1], d: 0.5 },
  { k: 'tool', tool: 'marker', d: 0.35 },
  { k: 'pop', i: 'dot0', d: 0.24 }, { k: 'pop', i: 'dot1', d: 0.24 }, { k: 'pop', i: 'dot2', d: 0.24 },
  { k: 'spin', g: 'pe', to: 0, d: 1.0 },
  { k: 'turn', d: 0.75 },
  // 2 her reel: the frame drawn out of it, its sweep followed, inked as the circle, the print taken off
  { k: 'take', i: 'frame', tool: 'hand', fade: phoneIds, d: 1.4 },
  { k: 'draw', i: 'hem', tool: 'pencil', d: 0.9 },
  { k: 'tool', tool: 'marker', tip: 'gold', d: 0.35 },
  { k: 'draw', i: 'ring', d: 1.1 },
  { k: 'erase', i: ['frame', 'hem'], quiet: 1, d: 0.6 },
  { k: 'turn', d: 0.75 },
  // 3 together
  { k: 'draw', i: 'pe3', tool: 'marker', tip: 'gold', d: 0.9 },
  { k: 'pop', i: 'sq0', d: 0.24 }, { k: 'pop', i: 'sq1', d: 0.24 }, { k: 'pop', i: 'sq2', d: 0.24 },
  { k: 'leave', d: 0.35 },
];
const LENGTH = 9.6; // seconds, the whole motion
const speed = PACE.reduce((a, s) => a + s.d, 0) / LENGTH;
const steps = PACE.map((s) => ({ ...s, d: Math.round((s.d / speed) * 1000) / 1000 }));

const scene = {
  v: 1,
  kind: 'pages',
  note: 'Made by scripts/make-process-parastoo-dance-studio.mjs from content/posts/parastoo-dance-studio/00.png and a frame of the studio\'s reel on Instagram (scripts/process-sources/parastoo-dance-studio.reel-frame.jpg). Coordinates are the logo picture\'s pixels.',
  box: [60, -15, 1080, 1080],
  colors: {
    paper: '#f5f0e6', rule: '#e3dbcb', pencil: '#7d7b77', ink: '#182e2b', gold: '#dc942c', green: '#182e2b',
    lead: '#4f4d49', shadow: 'rgba(40,30,20,.18)', phone: '#1c1c1e', screen: '#000000', white: '#ffffff', dim: 'rgba(255,255,255,.5)',
  },
  groups: { pe: { c: C.map(r1), from: r1((FROM * 180) / Math.PI) } },
  pages: [{ bg: 'paper' }, { bg: 'paper' }, { bg: 'green', rule: 'rgba(255,255,255,.035)' }],
  items,
  steps,
};
const json = JSON.stringify(scene);
const picKB = pic.length / 1024;
await writeFile(out, json + '\n');
console.log(`letter line: ${mids.length} rows, off the fitted curve by ${worst.toFixed(1)} px at most, rows ${yTop}-${yBot}; sweep centre ${O.map(Math.round)}; circle: centre ${RING.c.map(Math.round)} r ${Math.round(RING.r)}; turned ${(FROM * 180 / Math.PI).toFixed(1)} deg; squares ${squares.map((s) => s.side.toFixed(1)).join(', ')} px`);
console.log(`Wrote ${path.relative(root, out)} (${(json.length / 1024).toFixed(1)} KB, of which the frame ${picKB.toFixed(1)} KB): ${items.length} shapes on ${scene.pages.length} pages, ${steps.length} steps, ${steps.reduce((a, s) => a + s.d, 0).toFixed(2)} s (natural pace ${(speed * LENGTH).toFixed(1)} s, x${speed.toFixed(2)}).`);
