// Makes the mockups a logo's film shows after her own pieces: the finished mark on objects (a tote
// bag, a sign, a paper bag...). Run it once, and again only if a mark or a scene below changes:
//   node scripts/make-mockups.mjs [id ...]
//
// Writes content/mockups/<id>/NN-<object>.jpg and content/mockups/<id>/meta.json (the pictures and
// their alt text, which says "mockup"). The build turns them into the sizes the film uses.
//
// The marks are hers, unchanged: for Parastoo, Tabesh and Tabesh Gold Gallery the very outlines her
// drawings end on (content/process/<id>.json); for Melino and Nirvana their logo board with its white
// background taken out. Nothing is downloaded: each object is drawn here in HTML and CSS and
// photographed by the Chromium that the browser tests use.
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = 1200, H = 1500;

// ---- the marks, as SVG (her outlines) or PNG (a board with its white keyed out)
const readScene = async (id) => JSON.parse(await readFile(path.join(root, 'content', 'process', `${id}.json`), 'utf8'));
const svgOf = (inner) => `<svg xmlns="http://www.w3.org/2000/svg"><g>${inner}</g></svg>`;

async function markParastoo() {
  const sc = await readScene('parastoo-dance-studio');
  const by = Object.fromEntries(sc.items.map((i) => [i.id, i]));
  const p = (it, eo) => `<path d="${it.d}"${eo ? ' fill-rule="evenodd"' : ''}/>`;
  return { kind: 'svg', svg: svgOf(p(by.ring, true) + p(by.pe3) + ['sq0', 'sq1', 'sq2'].map((k) => p(by[k])).join('')) };
}
async function markTabesh() {
  const sc = await readScene('tabesh');
  const [cx, cy] = sc.centre;
  const word = sc.pieces.map((d) => `<path d="${d}"/>`).join('');
  return { kind: 'svg', svg: svgOf(sc.turns.map((deg) => `<g transform="rotate(${deg} ${cx} ${cy})">${word}</g>`).join('')) };
}
async function markGallery() {
  const sc = await readScene('tabesh-gold-gallery');
  const by = Object.fromEntries(sc.items.map((i) => [i.id, i]));
  // two colours: the frame and table in ivory, the edge and the sparkles in gold (a single colour
  // where an object prints in one)
  const two = `<path class="a" d="${by.mark5.d}"/><path class="b" d="${by.edge5.d}"/><path class="b" d="${by.sp0.d}"/><path class="b" d="${by.sp1.d}"/>`;
  return { kind: 'svg', svg: svgOf(two) };
}
/** A board on white, keyed: alpha from the distance to white, the colour un-mixed from the white. */
async function markKeyed(file) {
  const { data, info } = await sharp(path.join(root, 'content', 'posts', file)).flatten({ background: '#ffffff' }).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, j = 0; i < data.length; i += info.channels, j += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const d = Math.max(255 - r, 255 - g, 255 - b);
    const a = Math.min(1, Math.max(0, (d - 10) / 70));
    const un = (c) => (a > 0 ? Math.round(Math.min(255, Math.max(0, (c - (1 - a) * 255) / a))) : 0);
    out[j] = un(r); out[j + 1] = un(g); out[j + 2] = un(b); out[j + 3] = Math.round(a * 255);
  }
  const png = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 0 }).png().toBuffer();
  const m = await sharp(png).metadata();
  return { kind: 'png', uri: `data:image/png;base64,${png.toString('base64')}`, w: m.width, h: m.height };
}

// ---- the objects. Each returns the scene's HTML; a [data-mark] element gets the mark as a mask over
// its own background (a flat ink, or a foil gradient), a [data-mark-img] element shows it in its own
// colours.
const NOISE = (f, o, seed = 3) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='3' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${o} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`)}")`;
const WEAVE = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='6' height='6'><rect width='6' height='6' fill='none'/><path d='M0 1.5h6M0 4.5h6' stroke='rgba(0,0,0,.07)' stroke-width='1'/><path d='M1.5 0v6M4.5 0v6' stroke='rgba(255,255,255,.06)' stroke-width='1'/></svg>`)}")`;
const FOIL = (a, b, c) => `linear-gradient(115deg, ${a} 0%, ${b} 28%, ${c} 46%, ${b} 60%, ${a} 82%, ${b} 100%)`;

const studio = (top, bottom) => `<div style="position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 30%, ${top}, ${bottom})"></div><div style="position:absolute;inset:0;background:${NOISE(0.8, 0.06)};opacity:.9"></div>`;

const scenes = {
  // a canvas tote bag, hanging straight, the mark printed on it
  tote: ({ fabric, ink, back = ['#ece8e1', '#cfc8bd'], markW = 0.5, blend = 'multiply' }) => `
    ${studio(back[0], back[1])}
    <div style="position:absolute;left:50%;top:1300px;width:760px;height:90px;translate:-50% 0;background:radial-gradient(closest-side, rgba(0,0,0,.32), rgba(0,0,0,0));filter:blur(6px)"></div>
    <svg style="position:absolute;left:0;top:0" width="${W}" height="${H}">
      <defs><linearGradient id="hs" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>
      <path d="M430 560 C 430 250, 520 190, 600 190 C 680 190, 770 250, 770 560" fill="none" stroke="${fabric}" stroke-width="46" stroke-linecap="round"/>
      <path d="M430 560 C 430 250, 520 190, 600 190 C 680 190, 770 250, 770 560" fill="none" stroke="url(#hs)" stroke-width="46"/>
      <path d="M430 560 C 430 250, 520 190, 600 190 C 680 190, 770 250, 770 560" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="2" stroke-dasharray="7 6" transform="translate(0,-15)"/>
    </svg>
    <div style="position:absolute;left:250px;top:470px;width:700px;height:830px;border-radius:10px 10px 22px 22px;background:${fabric};box-shadow:0 40px 70px -40px rgba(0,0,0,.55);overflow:hidden">
      <div data-mark style="position:absolute;left:50%;top:52%;width:${Math.round(700 * markW)}px;height:${Math.round(700 * markW * 1.1)}px;translate:-50% -50%;background:${ink};mix-blend-mode:${blend};opacity:.94"></div>
      <div style="position:absolute;inset:0;background:${WEAVE}"></div>
      <div style="position:absolute;inset:0;background:${NOISE(0.9, 0.18, 5)};mix-blend-mode:multiply"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(90deg, rgba(0,0,0,.2), rgba(255,255,255,.07) 30%, rgba(255,255,255,.04) 62%, rgba(0,0,0,.24)),linear-gradient(180deg, rgba(0,0,0,.18), rgba(0,0,0,0) 12%, rgba(0,0,0,0) 80%, rgba(0,0,0,.2))"></div>
      <div style="position:absolute;left:0;right:0;top:46px;border-top:2px dashed rgba(0,0,0,.16)"></div>
      <div style="position:absolute;left:130px;top:-20px;width:80px;height:120px;background:rgba(0,0,0,.12);filter:blur(10px)"></div>
      <div style="position:absolute;right:130px;top:-20px;width:80px;height:120px;background:rgba(0,0,0,.12);filter:blur(10px)"></div>
    </div>`,

  // the mark as raised letters on a painted wall, lit from above
  wall: ({ wall, face, side, markW = 0.56 }) => `
    <div style="position:absolute;inset:0;background:${wall}"></div>
    <div style="position:absolute;inset:0;background:${NOISE(0.55, 0.22, 9)};mix-blend-mode:multiply"></div>
    <div style="position:absolute;inset:0;background:radial-gradient(70% 45% at 50% 6%, rgba(255,240,210,.34), rgba(255,240,210,0) 70%),linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,.35))"></div>
    <div style="position:absolute;left:50%;top:43%;width:${Math.round(W * markW)}px;height:${Math.round(W * markW)}px;translate:-50% -50%;filter:drop-shadow(0 26px 18px rgba(0,0,0,.42)) drop-shadow(0 4px 3px rgba(0,0,0,.35))">
      ${[6, 5, 4, 3, 2, 1].map((k) => `<div data-mark style="position:absolute;inset:0;translate:${k * 0.6}px ${k}px;background:${side}"></div>`).join('')}
      <div data-mark style="position:absolute;inset:0;background:${face}"></div>
    </div>
    <div style="position:absolute;left:0;right:0;bottom:0;height:150px;background:linear-gradient(180deg,#8a7a68,#6e604f)"></div>
    <div style="position:absolute;left:0;right:0;bottom:150px;height:14px;background:linear-gradient(180deg,#f2ece2,#d9d0c2)"></div>
    <div style="position:absolute;left:0;right:0;bottom:0;height:150px;background:repeating-linear-gradient(90deg, rgba(0,0,0,0) 0 236px, rgba(0,0,0,.18) 236px 239px),${NOISE(0.4, 0.25, 2)};mix-blend-mode:multiply"></div>`,

  // a paper shopping bag in three quarters, rope handles, the mark in foil
  bag: ({ paper, sideShade = 'rgba(0,0,0,.28)', foil, back = ['#efebe4', '#d4cdc1'], markW = 0.46, rope = '#d8c39a' }) => `
    ${studio(back[0], back[1])}
    <div style="position:absolute;left:50%;top:1320px;width:860px;height:90px;translate:-50% 0;background:radial-gradient(closest-side, rgba(0,0,0,.34), rgba(0,0,0,0));filter:blur(8px)"></div>
    <div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;perspective:2200px">
      <div style="position:absolute;left:300px;top:420px;width:560px;height:900px;transform-style:preserve-3d;transform:rotateY(-24deg) rotateX(2deg)">
        <div style="position:absolute;inset:0;background:${paper};backface-visibility:hidden">
          <div data-mark style="position:absolute;left:50%;top:50%;width:${Math.round(560 * markW)}px;height:${Math.round(560 * markW * 1.25)}px;translate:-50% -50%;background:${foil}"></div>
          <div style="position:absolute;inset:0;background:${NOISE(0.7, 0.16, 4)};mix-blend-mode:multiply"></div>
          <div style="position:absolute;inset:0;background:linear-gradient(100deg, rgba(255,255,255,.1), rgba(255,255,255,0) 40%, rgba(0,0,0,.12))"></div>
          <div style="position:absolute;left:0;right:0;top:0;height:70px;background:linear-gradient(180deg, rgba(0,0,0,.18), rgba(0,0,0,0))"></div>
          <div style="position:absolute;left:150px;top:40px;width:14px;height:14px;border-radius:50%;background:rgba(0,0,0,.55);box-shadow:inset 0 2px 2px rgba(255,255,255,.2)"></div>
          <div style="position:absolute;right:150px;top:40px;width:14px;height:14px;border-radius:50%;background:rgba(0,0,0,.55);box-shadow:inset 0 2px 2px rgba(255,255,255,.2)"></div>
        </div>
        <div style="position:absolute;left:100%;top:0;width:220px;height:100%;transform-origin:0 50%;transform:rotateY(90deg);background:${paper}">
          <div style="position:absolute;inset:0;background:${sideShade}"></div>
          <div style="position:absolute;left:50%;top:0;bottom:0;width:2px;background:rgba(0,0,0,.25);box-shadow:0 0 18px 6px rgba(0,0,0,.12)"></div>
          <div style="position:absolute;inset:0;background:${NOISE(0.7, 0.16, 6)};mix-blend-mode:multiply"></div>
        </div>
      </div>
    </div>
    <svg style="position:absolute;left:0;top:0" width="${W}" height="${H}">
      <path d="M470 452 C 470 250, 640 250, 650 445" fill="none" stroke="${rope}" stroke-width="13" stroke-linecap="round"/>
      <path d="M470 452 C 470 250, 640 250, 650 445" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="13" stroke-dasharray="3 5"/>
    </svg>`,

  // a square jewellery box, seen from above at an angle, the mark in foil on its lid
  box: ({ paper, foil, back = ['#e9e4da', '#cdc5b6'], markW = 0.56 }) => `
    ${studio(back[0], back[1])}
    <div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;perspective:2600px">
      <div style="position:absolute;left:300px;top:420px;width:600px;height:600px;transform-style:preserve-3d;transform:rotateX(52deg) rotateZ(-28deg)">
        <div style="position:absolute;left:14px;top:26px;width:600px;height:600px;background:rgba(0,0,0,.5);filter:blur(26px);transform:translateZ(0)"></div>
        <div style="position:absolute;inset:0;background:${paper};transform:translateZ(150px)">
          <div data-mark style="position:absolute;left:50%;top:50%;width:${Math.round(600 * markW)}px;height:${Math.round(600 * markW)}px;translate:-50% -50%;background:${foil}"></div>
          <div style="position:absolute;inset:0;background:${NOISE(0.85, 0.2, 7)};mix-blend-mode:multiply"></div>
          <div style="position:absolute;inset:0;background:linear-gradient(135deg, rgba(255,255,255,.14), rgba(255,255,255,0) 45%, rgba(0,0,0,.14))"></div>
        </div>
        <div style="position:absolute;left:0;top:100%;width:600px;height:150px;transform-origin:50% 0;transform:translateZ(150px) rotateX(-90deg);background:${paper}"><div style="position:absolute;inset:0;background:rgba(0,0,0,.22)"></div><div style="position:absolute;left:0;right:0;top:58px;height:3px;background:rgba(0,0,0,.35)"></div></div>
        <div style="position:absolute;left:0;top:0;width:150px;height:600px;transform-origin:0 50%;transform:translateZ(150px) rotateY(90deg);background:${paper}"><div style="position:absolute;inset:0;background:rgba(0,0,0,.4)"></div><div style="position:absolute;top:0;bottom:0;left:58px;width:3px;background:rgba(0,0,0,.4)"></div></div>
      </div>
    </div>`,

  // a sign hanging from a bracket on a stone wall
  blade: ({ plate, foil, back = '#b9ae9e', markW = 0.62 }) => `
    <div style="position:absolute;inset:0;background:${back}"></div>
    <div style="position:absolute;inset:0;background:repeating-linear-gradient(0deg, rgba(0,0,0,0) 0 118px, rgba(60,50,40,.35) 118px 122px),${NOISE(0.35, 0.3, 11)};mix-blend-mode:multiply"></div>
    <div style="position:absolute;inset:0;background:${NOISE(0.05, 0.25, 12)};mix-blend-mode:multiply"></div>
    <div style="position:absolute;inset:0;background:radial-gradient(80% 60% at 30% 10%, rgba(255,245,225,.35), rgba(0,0,0,0) 70%),linear-gradient(180deg, rgba(0,0,0,0) 60%, rgba(0,0,0,.25))"></div>
    <div style="position:absolute;left:150px;top:330px;width:40px;height:120px;border-radius:6px;background:linear-gradient(90deg,#2b2b2b,#4a4a4a,#2b2b2b);box-shadow:8px 10px 18px rgba(0,0,0,.35)"></div>
    <div style="position:absolute;left:170px;top:372px;width:820px;height:22px;border-radius:11px;background:linear-gradient(180deg,#5a5a5a,#232323);box-shadow:0 18px 22px -8px rgba(0,0,0,.45)"></div>
    <div style="position:absolute;left:370px;top:394px;width:6px;height:110px;background:#2a2a2a"></div>
    <div style="position:absolute;left:830px;top:394px;width:6px;height:110px;background:#2a2a2a"></div>
    <div style="position:absolute;left:250px;top:500px;width:700px;height:700px;border-radius:44px;background:${plate};box-shadow:30px 50px 60px -20px rgba(0,0,0,.5), inset 0 0 0 14px rgba(255,255,255,.05);overflow:hidden">
      <div data-mark style="position:absolute;left:50%;top:50%;width:${Math.round(700 * markW)}px;height:${Math.round(700 * markW)}px;translate:-50% -50%;background:${foil};filter:drop-shadow(0 2px 0 rgba(0,0,0,.35))"></div>
      <div style="position:absolute;inset:0;background:${NOISE(0.9, 0.1, 13)};mix-blend-mode:overlay"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(160deg, rgba(255,255,255,.14), rgba(255,255,255,0) 40%, rgba(0,0,0,.2))"></div>
    </div>`,

  // a sports bottle, the mark printed down its side
  bottle: ({ body, cap, ink, back = ['#eef1f1', '#c9d2d3'], markW = 0.7 }) => `
    ${studio(back[0], back[1])}
    <div style="position:absolute;left:50%;top:1330px;width:520px;height:70px;translate:-50% 0;background:radial-gradient(closest-side, rgba(0,0,0,.35), rgba(0,0,0,0));filter:blur(6px)"></div>
    <div style="position:absolute;left:470px;top:150px;width:260px;height:190px;border-radius:30px 30px 10px 10px;background:${cap}">
      <div style="position:absolute;inset:0;border-radius:inherit;background:repeating-linear-gradient(90deg, rgba(255,255,255,.08) 0 6px, rgba(0,0,0,.12) 6px 12px)"></div>
      <div style="position:absolute;inset:0;border-radius:inherit;background:linear-gradient(90deg, rgba(0,0,0,.35), rgba(255,255,255,.18) 30%, rgba(0,0,0,.05) 60%, rgba(0,0,0,.4))"></div>
    </div>
    <div style="position:absolute;left:390px;top:330px;width:420px;height:1010px;border-radius:120px 120px 46px 46px;background:${body};overflow:hidden">
      <div data-mark style="position:absolute;left:50%;top:56%;width:${Math.round(420 * markW)}px;height:${Math.round(1010 * 0.62)}px;translate:-50% -50%;background:${ink}"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(90deg, rgba(0,0,0,.32), rgba(0,0,0,.08) 14%, rgba(255,255,255,.42) 26%, rgba(255,255,255,.05) 40%, rgba(0,0,0,0) 62%, rgba(0,0,0,.14) 82%, rgba(0,0,0,.4))"></div>
      <div style="position:absolute;left:0;right:0;top:0;height:170px;background:linear-gradient(180deg, rgba(0,0,0,.18), rgba(0,0,0,0))"></div>
      <div style="position:absolute;left:0;right:0;top:250px;height:3px;background:rgba(0,0,0,.08)"></div>
    </div>`,

  // a stand-up coffee pouch with its zip and valve, the mark printed on it
  pouch: ({ film, back = ['#f3ece9', '#d9cbc6'], markW = 0.66 }) => `
    ${studio(back[0], back[1])}
    <div style="position:absolute;left:50%;top:1320px;width:760px;height:80px;translate:-50% 0;background:radial-gradient(closest-side, rgba(0,0,0,.36), rgba(0,0,0,0));filter:blur(6px)"></div>
    <div style="position:absolute;left:280px;top:260px;width:640px;height:1080px;border-radius:14px 14px 60px 60px / 14px 14px 40px 40px;background:${film};overflow:hidden;box-shadow:0 40px 60px -40px rgba(0,0,0,.5)">
      <div data-mark-img style="position:absolute;left:50%;top:54%;width:${Math.round(640 * markW)}px;height:${Math.round(640 * markW)}px;translate:-50% -50%"></div>
      <div style="position:absolute;left:0;right:0;top:0;height:64px;background:repeating-linear-gradient(90deg, rgba(0,0,0,.05) 0 3px, rgba(0,0,0,0) 3px 6px);border-bottom:2px solid rgba(0,0,0,.12)"></div>
      <div style="position:absolute;left:0;right:0;top:120px;height:10px;background:linear-gradient(180deg, rgba(0,0,0,.14), rgba(255,255,255,.4), rgba(0,0,0,.1))"></div>
      <div style="position:absolute;left:50%;top:210px;width:46px;height:46px;translate:-50% 0;border-radius:50%;background:radial-gradient(circle, rgba(0,0,0,.14) 0 30%, rgba(0,0,0,.05) 32% 60%, rgba(0,0,0,.12) 62%)"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(90deg, rgba(0,0,0,.22), rgba(255,255,255,.26) 18%, rgba(255,255,255,.04) 34%, rgba(0,0,0,0) 60%, rgba(255,255,255,.14) 78%, rgba(0,0,0,.28)),linear-gradient(180deg, rgba(0,0,0,0) 78%, rgba(0,0,0,.18))"></div>
      <div style="position:absolute;inset:0;background:${NOISE(0.9, 0.08, 8)};mix-blend-mode:multiply"></div>
      <div style="position:absolute;left:-40px;right:-40px;bottom:-40px;height:150px;border-radius:50%;background:rgba(0,0,0,.08)"></div>
    </div>`,
};

// ---- which objects for which project (the plan's table), and their words
const GOLD = FOIL('#a8742a', '#e3b25a', '#fff0c6');
const JOBS = {
  'parastoo-dance-studio': {
    mark: markParastoo,
    items: [
      { scene: 'tote', name: 'tote', opts: { fabric: '#e7dfcf', ink: '#182e2b' }, alt: { en: 'Mockup: the Parastoo mark printed on a canvas tote bag', fa: 'ماکت: نشان پرستو چاپ‌شده روی کیف پارچه‌ای' } },
      { scene: 'wall', name: 'studio-wall', opts: { wall: '#182e2b', face: FOIL('#b9792a', '#dc942c', '#f6c873'), side: '#7a4f17' }, alt: { en: 'Mockup: the Parastoo mark as gold letters on the studio’s green wall', fa: 'ماکت: نشان پرستو با حروف طلایی روی دیوار سبز استودیو' } },
    ],
  },
  tabesh: {
    mark: markTabesh,
    items: [
      { scene: 'box', name: 'jewellery-box', opts: { paper: '#1d2b45', foil: GOLD }, alt: { en: 'Mockup: the Tabesh mark in gold foil on the lid of a navy jewellery box', fa: 'ماکت: نشان تابش با فویل طلایی روی درِ جعبه‌ی جواهر سرمه‌ای' } },
      { scene: 'bag', name: 'paper-bag', opts: { paper: '#d4c6ac', foil: '#1d2b45', rope: '#1d2b45' }, alt: { en: 'Mockup: the Tabesh mark on a sand-coloured paper shopping bag', fa: 'ماکت: نشان تابش روی کیسه‌ی خرید کاغذی به رنگ شنی' } },
    ],
  },
  'tabesh-gold-gallery': {
    mark: markGallery,
    items: [
      { scene: 'bag', name: 'paper-bag', opts: { paper: '#1d2b45', foil: GOLD, markW: 0.4 }, alt: { en: 'Mockup: the Tabesh Gold Gallery mark in gold foil on a navy paper shopping bag', fa: 'ماکت: نشان گالری طلای تابش با فویل طلایی روی کیسه‌ی خرید کاغذی سرمه‌ای' } },
      { scene: 'blade', name: 'shop-sign', opts: { plate: '#1d2b45', foil: GOLD, markW: 0.56 }, alt: { en: 'Mockup: the Tabesh Gold Gallery mark on a navy sign hanging outside the shop', fa: 'ماکت: نشان گالری طلای تابش روی تابلوی سرمه‌ای آویخته بیرون مغازه' } },
    ],
  },
  'nirvana-home-gym': {
    mark: () => markKeyed('nirvana-home-gym/00.png'),
    items: [
      { scene: 'bottle', name: 'bottle', opts: { body: '#f4f6f6', cap: '#1f6f8b', ink: '#1f6f8b' }, alt: { en: 'Mockup: the Nirvana Home Gym mark printed on a white sports bottle', fa: 'ماکت: نشان باشگاه خانگی نیروانا چاپ‌شده روی قمقمه‌ی ورزشی سفید' } },
      { scene: 'tote', name: 'gym-tote', opts: { fabric: '#1f6f8b', ink: '#f3f1ec', blend: 'normal', back: ['#eef1f1', '#c9d2d3'], markW: 0.42 }, alt: { en: 'Mockup: the Nirvana Home Gym mark printed in white on a teal tote bag', fa: 'ماکت: نشان باشگاه خانگی نیروانا به رنگ سفید روی کیف پارچه‌ای سبزآبی' } },
    ],
  },
  'melino-coffee': {
    mark: () => markKeyed('melino-coffee/00.png'),
    items: [
      { scene: 'pouch', name: 'coffee-pouch', opts: { film: '#f7f4f1' }, alt: { en: 'Mockup: the Melino Coffee logo on a stand-up bag of coffee beans', fa: 'ماکت: لوگوی قهوه ملینو روی بسته‌ی ایستاده‌ی دانه‌ی قهوه' } },
    ],
  },
};

const page0 = (mark, body) => `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#ddd}
  [data-mark]{-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center;-webkit-mask-size:contain;mask-size:contain}
  [data-mark-img]{background-repeat:no-repeat;background-position:center;background-size:contain}
  #src{position:absolute;left:-5000px;top:0}
  #src .a{fill:#f4efe7}#src .b{fill:#c69c5d}
</style></head><body>${body}
${mark.kind === 'svg' ? `<div id="src">${mark.svg}</div>` : ''}
<script>
(async () => {
  let uri, uriColour;
  ${mark.kind === 'svg' ? `
  const svg = document.querySelector('#src svg');
  const b = svg.querySelector('g').getBBox();
  const pad = Math.max(b.width, b.height) * 0.01;
  svg.setAttribute('viewBox', [b.x - pad, b.y - pad, b.width + 2 * pad, b.height + 2 * pad].join(' '));
  svg.setAttribute('width', b.width + 2 * pad); svg.setAttribute('height', b.height + 2 * pad);
  const style = '<style>.a{fill:#f4efe7}.b{fill:#c69c5d}</style>';
  const text = new XMLSerializer().serializeToString(svg);
  uri = 'data:image/svg+xml,' + encodeURIComponent(text);
  uriColour = 'data:image/svg+xml,' + encodeURIComponent(text.replace('<g>', style + '<g>'));
  ` : `uri = uriColour = ${JSON.stringify(mark.uri)};`}
  document.querySelectorAll('[data-mark]').forEach((el) => { el.style.webkitMaskImage = el.style.maskImage = 'url("' + uri + '")'; });
  document.querySelectorAll('[data-mark-img]').forEach((el) => { el.style.backgroundImage = 'url("' + uriColour + '")'; });
  const img = new Image(); img.src = uri; await img.decode().catch(() => {});
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.ready = true;
})();
</script></body></html>`;

const only = process.argv.slice(2);
const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: W, height: H } });
for (const [id, job] of Object.entries(JOBS)) {
  if (only.length && !only.includes(id)) continue;
  const mark = await job.mark();
  const dir = path.join(root, 'content', 'mockups', id);
  await mkdir(dir, { recursive: true });
  const meta = { note: 'Made by scripts/make-mockups.mjs: her mark on objects drawn there. Shown in the film after her own pieces, marked as mockups.', items: [] };
  for (const [n, it] of job.items.entries()) {
    await tab.setContent(page0(mark, scenes[it.scene](it.opts)));
    await tab.waitForFunction(() => window.ready === true);
    const png = await tab.screenshot({ type: 'png' });
    const file = `${String(n + 1).padStart(2, '0')}-${it.name}.jpg`;
    const jpg = await sharp(png).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
    // the largest size the build publishes (scripts/lib/build-core.mjs) stays small, as a film shows several
    const published = (await sharp(jpg).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80, effort: 5 }).toBuffer()).length;
    if (published > 150 * 1024) throw new Error(`${id}/${file} would be published at ${Math.round(published / 1024)} KB; keep a mockup under 150 KB`);
    if (!it.alt.en.includes('Mockup') || !it.alt.fa.includes('ماکت')) throw new Error(`${id}/${file}: the alt text must say it is a mockup, in both languages`);
    await writeFile(path.join(dir, file), jpg);
    meta.items.push({ file, alt: it.alt });
    console.log(`Wrote content/mockups/${id}/${file}`);
  }
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
}
await browser.close();
