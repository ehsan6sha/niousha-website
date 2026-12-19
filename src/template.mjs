// Renders one language's page as a string of HTML.
// Everything a visitor needs for first paint is in this markup; project images wait in
// data-* attributes and are requested by assets/app.js only when they are about to be seen.
import { escapeHtml as e, faDigits } from '../scripts/lib/item.mjs';
import { selectTop, paginate, sortNewestFirst } from '../scripts/lib/select.mjs';
import { MAIN_LANG, LANGS, folderOf } from './pages.mjs';

const INK = '#121413';
const SOON_BLOOM = '#a39f93'; // the background bloom behind an empty dot: neutral, so the dark preview stands out
const COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const color = (value, fallback = INK) => (typeof value === 'string' && COLOR.test(value) ? value : fallback);
const webUrl = (value) => (typeof value === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(value) ? value : null);
const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (_, k) => (Object.hasOwn(vars, k) ? vars[k] : ''));
// Font settings are written into a <style> block, where HTML escaping does not apply, so they
// are checked against a strict shape instead.
const FONT_FAMILY = /^[\p{L}\p{N} _-]{1,60}$/u;
const FONT_WEIGHT = /^\d{3}(?: \d{3})?$/;
const FONT_FILE = /^[\w./-]+\.woff2$/;
const FONT_SIZE_ADJUST = /^\d{2,3}(?:\.\d+)?%$/;
const pad2 = (n) => String(n).padStart(2, '0');

// Objects on the table, from the Version 4 design. Sticker sheet: twelve stickers, two already used.
const SHEET_GAPS = [2, 6];
// The coffee cup: its wall is 22 thin strips stood upright in a ring; each is lit by its angle to the
// lamp (lightness at the foot of the strip; the rim is 12 points lighter, at most 98).
const CUP_LIGHT = [80.5, 83, 85.1, 86.5, 87.1, 86.9, 85.9, 84.2, 81.9, 79.2, 76.3, 73.5, 71, 68.9, 67.5, 66.9, 67.1, 68.1, 69.8, 72.1, 74.8, 77.7];
const CUP = `<div class="n3-cup" style="left:calc(var(--w)*1.33);top:calc(var(--w)*.47)"><i class="n3-cup-sh"></i><i class="n3-saucer"></i>${CUP_LIGHT.map((low, i) => {
  const angle = ((i * 360) / CUP_LIGHT.length).toFixed(2);
  const high = Math.min(98, low + 12).toFixed(1);
  return `<i class="n3-cs" style="transform:rotateZ(${angle}deg) translateY(calc(var(--r)*.99)) rotateX(-90deg);background:linear-gradient(hsl(40 26% ${high}%),hsl(36 22% ${low.toFixed(1)}%))"></i>`;
}).join('')}<i class="n3-coffee"></i><i class="n3-rim"></i><i class="n3-ch"></i><i class="n3-cht"></i></div>`;

const LATIN_RANGE = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const ARABIC_RANGE = 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC';

const ARROW_BACK = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 9H3M8 4L3 9l5 5"></path></svg>';
const ARROW_NEXT = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h12M10 4l5 5-5 5"></path></svg>';
const ICON_DOWNLOAD = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.5v9M5 8l4 4 4-4M3 15.5h12"></path></svg>';
const ICON_INSTAGRAM = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2.5" width="13" height="13" rx="3.6"></rect><circle cx="9" cy="9" r="3.1"></circle><circle cx="12.9" cy="5.1" r=".5" fill="currentColor"></circle></svg>';
const ICON_LINKEDIN = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2.5" width="13" height="13" rx="2.4"></rect><path d="M6 8v4.5M6 5.6v.1M9 12.5V8m0 1.8c.3-1.1 1.1-1.8 2-1.8 1.200 0 1.800.8 1.800 2.200v2.300"></path></svg>';

/** The square files of an image as { w, src }, without sizes the source was too small for. */
function squares(img) {
  const side = img.contain ? Math.max(img.w, img.h) : Math.min(img.w, img.h);
  const out = [];
  for (const size of [160, 320, 640]) {
    const w = Math.min(size, side);
    if (!out.some((o) => o.w === w)) out.push({ w, src: img.sq[size] });
  }
  return out;
}

export function renderPage({ lang, config, items, resume, strings: t, slots, lockup, assets, year }) {
  const fa = lang === 'fa';
  // the page in a folder (not at the main address) reaches the shared files one folder up
  const p = lang === MAIN_LANG ? '' : '../';
  const num = (v) => (fa ? faDigits(v) : String(v));
  const other = fa ? 'en' : 'fa';
  const all = sortNewestFirst(items);
  const topCount = config.topCount || 10;
  const perPage = config.perPage || 10;
  const top = selectTop(all, topCount);
  // The dots fall into the screen and become its first page, so everything that lists the
  // projects (the screen, the full-screen views with their numbers, the dock) starts with the
  // projects on the dots, in dot order; the others follow, newest first. With ten projects or
  // fewer this is simply newest first.
  const onDots = new Set(top.filter(Boolean).map((it) => it.id));
  const ordered = [...top.filter(Boolean), ...all.filter((it) => !onDots.has(it.id))];
  const pages = paginate(ordered, perPage);
  const indexOf = new Map(ordered.map((it, i) => [it.id, i + 1]));
  const categoryLabel = (key) => {
    const c = (config.categories || []).find((x) => x.key === key);
    return c ? c[lang] || c.en : '';
  };
  const srcset = (list) => list.map((o) => `${p}${o.src} ${o.w}w`).join(', ');
  const pick = (img, want) => {
    const list = squares(img);
    return (list.find((o) => o.w >= want) || list[list.length - 1]).src;
  };
  /** An image that loads only when the script asks for it. */
  const lazyImg = (img, want, sizes, extra = '') =>
    `<img draggable="false" alt="" ${extra}sizes="${sizes}" data-src="${p}${e(pick(img, want))}" data-srcset="${e(srcset(squares(img)))}">`;

  // ---- head -------------------------------------------------------------------------
  const fontFaces = (assets.fonts || []).map((f) => {
    if (!FONT_FAMILY.test(f.family) || !FONT_WEIGHT.test(f.weight) || !FONT_FILE.test(f.src) || (f.sizeAdjust !== undefined && !FONT_SIZE_ADJUST.test(f.sizeAdjust))) {
      throw new Error(`Font setting for "${f.role}" is not valid: the family must be a plain name, the weight like "400" or "400 700", the file a .woff2 path, and a size adjustment like "125%".`);
    }
    const range = f.role === 'fa' ? ARABIC_RANGE : LATIN_RANGE;
    // A face drawn smaller or larger than usual for its size is brought in line with the others.
    const adjust = f.sizeAdjust ? `;size-adjust:${f.sizeAdjust}` : '';
    return `@font-face{font-family:"${e(f.family)}";src:url("${p}${e(f.src)}") format("woff2");font-weight:${e(f.weight)};font-style:normal;font-display:swap;unicode-range:${range}${adjust}}`;
  }).join('');
  const family = (role, fallback) => {
    const f = (assets.fonts || []).find((x) => x.role === role);
    return (f ? `"${e(f.family)}",` : '') + fallback;
  };
  const faStack = family('fa', 'Tahoma,sans-serif');
  const enBody = family('enBody', 'system-ui,sans-serif');
  const enDisplay = family('enDisplay', '"Arial Narrow",system-ui,sans-serif');
  // On the Farsi page Persian text comes first; Latin words inside it fall through to the Latin face.
  const vars = fa
    ? `--f-display:${faStack.replace(',Tahoma,sans-serif', '')},${enDisplay};--f-body:${faStack.replace(',Tahoma,sans-serif', '')},${enBody};--f-fa:${faStack}`
    : `--f-display:${enDisplay};--f-body:${enBody};--f-fa:${faStack}`;
  const siteUrl = webUrl(config.siteUrl) ? config.siteUrl.replace(/\/+$/, '') + '/' : null;
  const sameAs = [config.socials && config.socials.instagram, config.socials && config.socials.linkedin].map(webUrl).filter(Boolean);
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Person', name: config.name[lang], jobTitle: config.role[lang],
    address: config.location[lang], email: 'mailto:' + config.email, sameAs, ...(siteUrl ? { url: siteUrl + folderOf(lang) } : {}),
  }).replace(/</g, '\\u003c');

  const head = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(t.title)}</title>
<meta name="description" content="${e(t.description)}">
<meta name="theme-color" content="#efede7">
<meta property="og:type" content="website">
<meta property="og:title" content="${e(t.title)}">
<meta property="og:description" content="${e(t.description)}">
${siteUrl ? `<link rel="canonical" href="${e(siteUrl + folderOf(lang))}">
${LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${e(siteUrl + folderOf(l))}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${e(siteUrl + folderOf(MAIN_LANG))}">
<meta property="og:url" content="${e(siteUrl + folderOf(lang))}">
<meta property="og:image" content="${e(siteUrl + assets.portrait.src)}">
` : ''}<link rel="icon" href="${p}${e(assets.favicon)}" type="image/svg+xml">
<style>${fontFaces}:root{${vars}}</style>
<link rel="stylesheet" href="${p}${e(assets.css)}">
<script type="application/ld+json">${jsonLd}</script>`;

  // ---- hero: lettering, dots, index -----------------------------------------------------
  const firstReal = top[0] ? top[0].id : null;
  const dotHtml = (slot, i) => {
    const it = top[i];
    const n = i + 1;
    const place = `left:${slot.x}%;top:${slot.y}%;width:${slot.w}%`;
    const delays = `animation-delay:${slot.drop.toFixed(2)}s,${slot.bob.toFixed(2)}s`;
    if (!it) {
      return `<button type="button" class="n3-dot n3-dot-soon" data-dot="${n}" data-k="soon-${n}" data-soon data-c="${SOON_BLOOM}" style="${place}" aria-label="${e(fill(t.comingSoonAria, { n: num(n) }))}"><span class="n3-fill" style="background:${INK};${delays}"></span><span class="n3-big n3-soonbig"><span class="n3-soon"><span class="n3-soon-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="n3-soon-fa" lang="fa" dir="rtl">به‌زودی</span><span class="n3-soon-en" lang="en" dir="ltr">Coming soon</span></span></span><span class="n3-tag">${num(pad2(n))} · ${e(t.comingSoon)}</span></button>`;
    }
    const c = color(it.colors.dot);
    const inner = it.colors.dotInner ? `<span aria-hidden="true" class="n3-fill-in" style="background:${color(it.colors.dotInner)}"></span>` : '';
    const main = it.images[0];
    const sizes = '(max-width: 860px) 104px, 16vw';
    const first = it.id === firstReal;
    const img = first
      ? `<img class="n3-pv" draggable="false" alt="" width="320" height="320" sizes="${sizes}" src="${p}${e(pick(main, 320))}" srcset="${e(srcset(squares(main)))}">`
      : `<img class="n3-pv" draggable="false" alt="" width="320" height="320" sizes="${sizes}" data-src="${p}${e(pick(main, 320))}" data-srcset="${e(srcset(squares(main)))}">`;
    const label = categoryLabel(it.category);
    return `<button type="button" class="n3-dot${first ? ' is-hot' : ''}" data-dot="${n}" data-k="${e(it.id)}" data-c="${c}" style="${place}" aria-label="${e(it[lang].title + (label ? ', ' + label : ''))}"><span class="n3-fill" style="background:${c};${delays}">${inner}</span><span class="n3-big" style="background:${c}">${img}</span><span class="n3-tag" dir="auto">${num(pad2(n))} · ${e(it[lang].short)}</span></button>`;
  };
  const wordHtml = (id) => {
    const w = lockup.words.find((x) => x.id === id);
    const dots = slots.dots.map((s, i) => (s.word === id ? dotHtml(s, i) : '')).join('');
    return `<div class="n3-wb" style="flex:${w.flex} 1 0px;aspect-ratio:${w.w} / ${w.h}"><svg class="n3-ink" data-ink="${e(w.id)}" aria-hidden="true" viewBox="${e(w.viewBox)}" preserveAspectRatio="none" style="animation-delay:${w.delay}s"><path fill="currentColor" d="${e(w.d)}"></path></svg>${dots}</div>`;
  };
  // A dragged dot pushes the ink of the lettering aside. Each word gets a filter in its own
  // outline units; the script places the push (a small displacement picture) and switches the
  // filter on only while a dot is held or springing back. The picture's blue channel cuts the
  // hole the dot sits in; outside it the flood colour means "no change".
  const pushFilters = `<svg class="n3-fx" width="0" height="0" aria-hidden="true" focusable="false"><defs>${lockup.words.map((w) => {
    const [x, y, width, height] = String(w.viewBox).split(/\s+/).map(Number);
    return `<filter id="n3-push-${e(w.id)}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="${x}" y="${y}" width="${width}" height="${height}"><feFlood flood-color="#8080ff" result="calm"></feFlood><feImage x="0" y="0" width="0" height="0" preserveAspectRatio="none" result="spot"></feImage><feMerge result="map"><feMergeNode in="calm"></feMergeNode><feMergeNode in="spot"></feMergeNode></feMerge><feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="moved"></feDisplacementMap><feColorMatrix in="map" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0" result="keep"></feColorMatrix><feComposite in="moved" in2="keep" operator="in"></feComposite></filter>`;
  }).join('')}</defs></svg>`;
  const spacer = (line) => `<span class="n3-sp" aria-hidden="true" style="flex:${Number(lockup.gaps[line])} 1 0px"></span>`;
  const indexHtml = top.map((it, i) => {
    const n = i + 1;
    if (!it) return `<button type="button" class="n3-it n3-it-soon" data-k="soon-${n}"><span aria-hidden="true" class="n3-chip" style="background:${INK}"></span><span class="n3-num">${num(pad2(n))}</span><span class="n3-itt">${e(t.comingSoon)}</span></button>`;
    return `<button type="button" class="n3-it${it.id === firstReal ? ' is-hot' : ''}" data-k="${e(it.id)}"><span aria-hidden="true" class="n3-chip" style="background:${color(it.colors.dot)}"></span><span class="n3-num">${num(pad2(n))}</span><span class="n3-itt" dir="auto">${e(it[lang].short)}</span></button>`;
  }).join('');

  const hero = `<div class="n3-hero">
<header class="n3-head">
<div class="n3-brand"><h1 class="n3-name">${e(config.name[lang])}</h1><span class="n3-hide-n n3-sub">${e(config.role[lang])} · ${e(config.location[lang])}</span></div>
<div class="n3-actions">
<a class="n3-pill n3-pillbtn n3-solid n3-lang" data-n3="lang" href="${p + folderOf(other)}" lang="${other}" hreflang="${other}" aria-label="${e(t.switchAria)}"><span class="n3-hide-n">${e(t.switchLong)}</span><span class="n3-show-n">${e(t.switchShort)}</span></a>
<button type="button" class="n3-pill n3-pillbtn n3-solid n3-hide-n" data-n3="toresume">${e(t.resume)}</button>
<a class="n3-pill n3-fillbtn" href="mailto:${e(config.email)}">${e(t.sayHello)}</a>
</div>
</header>
<div class="n3-lw">
<div class="n3-lock" dir="rtl" role="group" aria-label="${e(t.lockAria)}">
<div class="n3-line n3-lineA">${wordHtml('A1')}${spacer('A')}${wordHtml('A2')}</div>
<div class="n3-line n3-lineB">${wordHtml('B1')}${spacer('B')}${wordHtml('B2')}</div>
</div>
${pushFilters}
</div>
<div class="n3-bottom">
<div class="n3-say">
${fa ? `<p class="n3-blurb">${e(t.blurb)}</p>` : `<p class="n3-tagfa" lang="fa" dir="rtl">در طراحی فارسی، نقطه واحد اندازه است.</p>
<p class="n3-hide-n n3-blurb">${e(t.blurb)}</p>`}
</div>
<nav class="n3-index" aria-label="${e(t.indexAria)}">${indexHtml}</nav>
</div>
</div>`;

  // ---- the screen: every project, ten to a page ------------------------------------------
  const tilesHtml = (layout, sizes) => pages.map((list, pageNo) => list.map((it, i) => {
    const s = layout[i % layout.length];
    const hidden = pageNo > 0 ? ' hidden' : '';
    return `<button type="button" class="n3-tile" data-tile="1" data-k="${e(it.id)}" data-page="${pageNo}" data-cat="${e(it.category || '')}" style="--tx:${s.x}%;--ty:${s.y}%;--tw:${s.w}%" aria-label="${e(fill(t.open, { title: it[lang].title }))}"${hidden}><span class="n3-tc" style="animation-delay:${s.delay}s;animation-duration:${s.dur}s;background:${color(it.colors.dot)}">${lazyImg(it.images[0], 320, sizes)}</span><span class="n3-tl" dir="auto">${e(it[lang].short)}</span></button>`;
  }).join('')).join('');
  // A choice of category at the top of each screen: All, then each category that has a project, in
  // the order of the settings. Chips on the laptop; a dropdown on the phone, whose screen is small.
  // app.js shows only the chosen category's projects, ten to a screen.
  const usedCats = (config.categories || []).filter((c) => all.some((it) => it.category === c.key));
  const catName = (c) => c[lang] || c.en;
  const catChips = usedCats.length < 2 ? '' : `<div class="n3-cats" data-n3="cats" role="group" aria-label="${e(t.catsAria)}"><button type="button" class="n3-cat" data-cat="" aria-pressed="true">${e(t.catAll)}</button>${usedCats.map((c) => `<button type="button" class="n3-cat" data-cat="${e(c.key)}" aria-pressed="false">${e(catName(c))}</button>`).join('')}</div>`;
  const catSelect = usedCats.length < 2 ? '' : `<select class="n3-catsel" data-n3="catsel" autocomplete="off" aria-label="${e(t.catsAria)}"><option value="" selected>${e(t.catAll)}</option>${usedCats.map((c) => `<option value="${e(c.key)}">${e(catName(c))}</option>`).join('')}</select>`;
  // The laptop's arrows are on its screen; the phone's sit beside the phone (see .n3-phw).
  const pagerOf = (cls) => `<div class="${cls}" data-n3="pager"${pages.length > 1 ? '' : ' hidden'}><button type="button" class="n3-pg n3-flip" data-pg="-1" aria-label="${e(t.pagePrev)}" disabled>${ARROW_BACK}</button><span class="n3-pgc" data-n3="pgcount" aria-live="polite">${num(1)} / ${num(Math.max(1, pages.length))}</span><button type="button" class="n3-pg n3-flip" data-pg="1" aria-label="${e(t.pageNext)}">${ARROW_NEXT}</button></div>`;
  const pager = pagerOf('n3-pager');
  let caption = t.captionNone;
  if (all.length === 1) caption = t.captionOne;
  else if (pages.length > 1) caption = fill(t.captionPaged, { n: num(all.length), per: num(perPage) });
  else if (all.length > 1) caption = fill(t.captionMany, { n: num(all.length) });

  // The table the laptop stands on, with a few of her things around it. The sticker sheet carries
  // the colours of the projects on the dots; a slot with no project yet is an empty sticker.
  const sheetCells = [];
  for (let i = 0, k = 0; i < 12; i++) {
    if (SHEET_GAPS.includes(i)) { sheetCells.push('<i class="n3-off"></i>'); continue; }
    const it = top[k++];
    sheetCells.push(it ? `<i style="background:${color(it.colors.dot)}"></i>` : '<i class="n3-off"></i>');
  }
  const sticker = (it, fallback) => (it ? color(it.colors.dot, fallback) : fallback);
  const objects = `<div class="n3-objs" aria-hidden="true">
<div class="n3-nb" style="left:calc(var(--w)*-.52);top:calc(var(--w)*.1);width:calc(var(--w)*.37);height:calc(var(--w)*.5);transform:translateZ(1px) rotate(-9deg)"><b></b><u></u></div>
<div class="n3-pen" style="left:calc(var(--w)*-.5);top:calc(var(--w)*.33);width:calc(var(--w)*.36);height:calc(var(--w)*.017);transform:translateZ(calc(var(--w)*.012)) rotate(-57deg)"><s></s><b></b></div>
<div class="n3-sheet" style="left:calc(var(--w)*1.2);top:calc(var(--w)*-.27);width:calc(var(--w)*.25);height:calc(var(--w)*.31);transform:translateZ(1px) rotate(11deg)">${sheetCells.join('')}</div>
<div class="n3-st" style="left:calc(var(--w)*1.07);top:calc(var(--w)*-.24);background:${sticker(top[4], '#ee5226')}"></div>
<div class="n3-st" style="left:calc(var(--w)*-.14);top:calc(var(--w)*.74);background:${sticker(top[0], '#1f8f8d')}"></div>
${CUP}
</div>`;

  const track = `<section class="n3-track" data-n3="track" aria-label="${e(t.trackAria)}">
<div class="n3-stage">
<p class="n3-cap" data-n3="cap">${e(caption)}</p>
<div class="n3-cam">
<div class="n3-scene" data-n3="scene">
<div class="n3-table" data-n3="table" aria-hidden="true" data-bg="${p}${e(assets.table)}"></div>
<div class="n3-tlight" data-n3="tlight" aria-hidden="true"></div>
<div class="n3-zoom" data-n3="zoom">
${objects}
<div class="n3-lsh" data-n3="lsh" aria-hidden="true"></div>
<div class="n3-lap" data-n3="lap">
<div class="n3-base" aria-hidden="true"><img class="n3-deck" draggable="false" data-lazy data-src="${p}${e(assets.deck)}" alt=""></div>
<i class="n3-bf" aria-hidden="true"></i><i class="n3-bl" aria-hidden="true"></i><i class="n3-br" aria-hidden="true"></i>
<div class="n3-lid" data-n3="lid">
<div class="n3-face n3-out"><img draggable="false" data-lazy data-src="${p}${e(assets.lid)}" alt="${e(t.lidAlt)}"></div>
<div class="n3-face n3-in"><div class="n3-scr${catChips ? ' n3-hascats' : ''}" data-n3="scr">${catChips}${tilesHtml(slots.laptop, '(max-width: 860px) 1px, 13vw')}${pager}</div></div>
</div>
</div>
</div>
</div>
<div class="n3-phw">
<div class="n3-ph" data-n3="ph">
<div class="n3-phb" aria-hidden="true"><img draggable="false" data-phback data-src="${p}${e(assets.phoneBack)}" alt=""></div>
<div class="n3-phs">
<div class="n3-scr2${catSelect ? ' n3-hascats' : ''}" data-n3="scr2">${catSelect}${tilesHtml(slots.phone, '(max-width: 860px) 26vw, 1px')}</div>
<div class="n3-phoff" data-n3="phoff" aria-hidden="true"></div>
<span class="n3-isl" aria-hidden="true"></span>
</div>
</div>
${pagerOf('n3-pager n3-phpg')}
</div>
</div>
</div>
<i class="n3-hold" data-n3="hold" aria-hidden="true"></i>
</section>`;

  // ---- resume -----------------------------------------------------------------------------
  const r = resume[lang] || resume.en;
  const ext = (href, cls, inner) => `<a class="${cls}" href="${e(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
  const ig = webUrl(config.socials && config.socials.instagram);
  const li = webUrl(config.socials && config.socials.linkedin);
  const socialLinks = (cls) => [
    ig ? ext(ig, cls, `${ICON_INSTAGRAM}<span>${e(t.instagram)}</span>`) : '',
    li ? ext(li, cls, `${ICON_LINKEDIN}<span>${e(t.linkedin)}</span>`) : '',
  ].join('');
  const tel = String(r.contact.phone || '').replace(/[^+\d]/g, '');
  const range = (a, b) => `${e(a)} – ${e(b)}`;
  const levelDots = (level) => {
    if (level === undefined || level === null || level === '') return ''; // not known: show no rating rather than an empty one
    const n = Math.max(0, Math.min(5, Number(level) || 0));
    let out = '';
    for (let i = 1; i <= 5; i++) out += `<i class="${n >= i ? 'is-on' : n >= i - 0.5 ? 'is-half' : ''}"></i>`;
    return `<span class="n3-lv" role="img" aria-label="${e(fill(t.skillLevel, { n: num(n) }))}">${out}</span>`;
  };
  const resumeHtml = `<section class="n3-res" data-n3="resume" aria-label="${e(t.resumeAria)}">
<div class="n3-resbar"><a class="n3-pill n3-dl" href="${p}${e(assets.resumePdf[lang] || assets.resumePdf.en)}" download>${ICON_DOWNLOAD}<span>${e(t.download)}</span></a></div>
<div class="n3-megrid">
<div class="n3-me">
<img class="n3-portrait" draggable="false" data-lazy data-src="${p}${e(assets.portrait.src)}" data-srcset="${e(assets.portrait.srcset.split(', ').map((s) => p + s).join(', '))}" sizes="240px" width="240" height="240" alt="${e(t.portraitAlt)}">
<p class="n3-eyebrow">${e(t.resumeEyebrow)}</p>
<h2 class="n3-rname">${e(r.name)}</h2>
<p class="n3-rtag">${e(r.title)}${r.tagline ? `<br><span>${e(r.tagline)}</span>` : ''}</p>
<div class="n3-contact">
<a class="n3-mail" href="mailto:${e(r.contact.email)}" dir="ltr">${e(r.contact.email)}</a>
<a class="n3-tel" href="tel:${e(tel)}" dir="ltr">${e(r.contact.phone)}</a>
<span class="n3-loc">${e(r.contact.location)}</span>
</div>
<div class="n3-social" role="group" aria-label="${e(t.socials)}">${socialLinks('n3-pill n3-soc')}</div>
</div>
<div class="n3-rbody">
<p class="n3-profile">${e(r.profile)}</p>
<div class="n3-rblock">
<h3 class="n3-eyebrow">${e(r.workflow.title)}</h3>
<ol class="n3-steps">${r.workflow.steps.map((s, i) => `<li><span aria-hidden="true" class="n3-stepn">${num(i + 1)}</span><span class="n3-stept">${e(s)}</span></li>`).join('')}</ol>
${r.workflow.note ? `<p class="n3-note">${e(r.workflow.note)}</p>` : ''}
</div>
<div class="n3-rblock">
<h3 class="n3-eyebrow">${e(t.experience)}</h3>
${r.experience.map((x) => `<div class="n3-row"><span class="n3-when">${range(x.start, x.end)}</span><div class="n3-what"><span class="n3-role">${e(x.role)}</span><span class="n3-org">${e(x.org)}</span>${x.bullets && x.bullets.length ? `<ul class="n3-bul">${x.bullets.map((b) => `<li>${e(b)}</li>`).join('')}</ul>` : ''}</div></div>`).join('')}
</div>
<div class="n3-rcols">
<div class="n3-rblock">
<h3 class="n3-eyebrow">${e(t.education)}</h3>
${r.education.map((x) => `<div class="n3-row"><span class="n3-when">${range(x.start, x.end)}</span><div class="n3-what"><span class="n3-role">${e(x.degree)}${x.field ? ', ' + e(x.field) : ''}</span><span class="n3-org">${e(x.school)}</span></div></div>`).join('')}
<h3 class="n3-eyebrow n3-gap">${e(t.languages)}</h3>
${r.languages.map((x) => `<div class="n3-row n3-row-s"><span class="n3-role">${e(x.name)}</span><span class="n3-org">${e(x.level)}</span></div>`).join('')}
</div>
<div class="n3-rblock">
<h3 class="n3-eyebrow">${e(t.skills)}</h3>
${r.skills.map((x) => `<div class="n3-row n3-row-s"><span class="n3-role" dir="ltr">${e(x.name)}</span>${levelDots(x.level)}</div>`).join('')}
<h3 class="n3-eyebrow n3-gap">${e(t.tools)}</h3>
<ul class="n3-tags" dir="ltr">${r.tools.map((x) => `<li>${e(x)}</li>`).join('')}</ul>
</div>
</div>
<div class="n3-rblock">
<h3 class="n3-eyebrow">${e(t.coreSkills)}</h3>
<ul class="n3-tags">${r.coreSkills.map((x) => `<li>${e(x)}</li>`).join('')}</ul>
</div>
</div>
</div>
<footer class="n3-foot"><span>${e(fill(t.footer, { year: num(year) }))}</span><span class="n3-footlinks">${socialLinks('n3-footlink')}</span></footer>
</section>`;

  // ---- one full-screen world per project ---------------------------------------------------
  const worlds = ordered.map((it) => {
    const tx = it[lang];
    const n = indexOf.get(it.id);
    const bg = color(it.colors.bg, '#2b2a28');
    const fg = color(it.colors.fg, '#ffffff');
    const label = categoryLabel(it.category);
    const count = it.images.length;
    const hint = count === 1 ? t.worldHintOne : fill(t.worldHint, { n: num(count) });
    const link = webUrl(it.permalink);
    const details = (tx.details || []).length
      ? `<dl class="n3-up n3-details" style="animation-delay:.55s">${tx.details.map((d) => `<div><dt dir="auto">${e(d.key)}</dt><dd dir="auto">${e(d.value).replace(/\n/g, '<br>')}</dd></div>`).join('')}</dl>`
      : '';
    const chips = (it.chips || []).length
      ? `<ul class="n3-up n3-hide-n n3-chips" style="animation-delay:.58s">${it.chips.map((c) => `<li dir="auto">${e(c)}</li>`).join('')}</ul>`
      : '';
    // the drawing of how it was made (content/process/<id>.json): a sketchbook played on opening
    const proc = assets.process && assets.process[it.id];
    const isLogo = it.category === 'logo';
    const replay = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.6h4.6"/></svg>`;
    // The box at the top of the page, which the film lands in: the drawing where there is one, else the
    // first picture (for a logo, its board), from the same square files as its circle.
    const first = it.images[0];
    const sketch = proc
      ? `<figure class="n3-up n3-sk" data-n3="sk" style="animation-delay:.3s"><div class="n3-skbox"><canvas class="n3-skc" data-n3="skc" role="img" aria-label="${e(fill(t.processAlt, { title: tx.title }))}"></canvas><button type="button" class="n3-skplay" data-n3="skplay" aria-label="${e(t.processReplay)}" title="${e(t.processReplay)}" data-watch="${e(t.processPlay)}" data-film-label="${e(t.filmWatch)}">${replay}</button></div><figcaption class="n3-skcap">${e(t.processLabel)}</figcaption></figure>`
      : first
        ? `<figure class="n3-up n3-sk n3-skpic" data-n3="sk" style="animation-delay:.3s"><div class="n3-skbox"><img class="n3-skimg" alt="${e(first.alt[lang] || first.alt.en || '')}" data-src="${p}${e(pick(first, 320))}" data-srcset="${e(srcset(squares(first)))}" sizes="(max-width: 700px) 92vw, 300px" width="320" height="320"><button type="button" class="n3-skplay" data-n3="skplay" aria-label="${e(t.filmWatch)}" title="${e(t.filmWatch)}">${replay}</button></div></figure>`
        : '';
    // The film's scenes (played by src/app.js): sketches photographed during the design, behind the
    // pieces; then the pieces, her own first (a logo's board is left out: the drawing ends on it), then
    // the mockups made from the logo. A <template> keeps every picture from loading until it plays.
    const sheetIdx = new Set(proc && assets.processSheets && assets.processSheets[it.id] ? assets.processSheets[it.id] : []);
    const filmImg = (img, attrs) => {
      const v = img.view[img.view.length - 1];
      const tall = Number(v.h) / Number(v.w) > 1.6;
      return `<img ${attrs} data-src="${p}${e(v.src)}" data-srcset="${e(img.view.map((x) => `${p}${x.src} ${x.w}w`).join(', '))}" data-w="${Number(v.w)}" data-h="${Number(v.h)}" data-alt="${e(img.alt[lang] || img.alt.en || '')}"${tall ? ' data-tall="1"' : ''}>`;
    };
    const sheets = it.images.map((img, i) => (sheetIdx.has(i) ? filmImg(img, 'data-sheet') : '')).join('');
    const pieces = it.images.map((img, i) => ((isLogo && i === 0) || sheetIdx.has(i) ? '' : filmImg(img, 'data-fp'))).join('')
      + (it.mockups || []).map((m) => filmImg(m, 'data-fp data-mock="1"')).join('');
    const film = `<template data-n3="filmlist">${sheets}${pieces}</template>`;
    const logo = !proc && !isLogo && it.logo
      ?`<div class="n3-up n3-hide-n n3-logo" style="animation-delay:.36s"><img alt="${e(fill(t.logoAlt, { title: tx.title }))}" width="${Number(it.logo.w) || 100}" height="${Number(it.logo.h) || 50}" data-src="${p}${e(it.logo.src)}"></div>`
      : '';
    const bubbles = it.images.map((img, i) => {
      const alt = img.alt[lang] || img.alt.en || '';
      const view = img.view.map((v) => `${p}${v.src} ${v.w}w`).join(', ');
      const full = img.view[img.view.length - 1];
      return `<button type="button" class="n3-b" data-b="${i}" aria-label="${e(fill(t.openPiece, { alt }))}"><img draggable="false"${img.contain ? ' class="n3-lt"' : ''} alt="${e(alt)}" data-src="${p}${e(pick(img, 320))}" data-srcset="${e(srcset(squares(img)))}" data-full="${p}${e(full.src)}" data-fullset="${e(view)}" data-w="${Number(full.w)}" data-h="${Number(full.h)}" style="animation-delay:${(0.35 + i * 0.08).toFixed(2)}s"></button>`;
    }).join('');
    return `<section class="n3-world${sketch ? ' n3-wsk' : ''}" data-world="${e(it.id)}"${proc ? ` data-process="${p}${e(proc)}"` : ''} data-bg="${bg}" data-fg="${fg}" data-film-aria="${e(fill(t.filmAria, { title: tx.title }))}" aria-label="${e(tx.title)}" style="background:${bg};color:${fg}">
${sketch}${film}<div class="n3-info">
${logo}<p class="n3-up n3-eyebrow" style="color:${color(it.colors.accent, fg)};animation-delay:.4s">${num(pad2(n))}${label ? ' — ' + e(label) : ''}</p>
<h2 class="n3-up n3-wtitle" dir="auto" style="animation-delay:.46s${it.colors.title ? ';color:' + color(it.colors.title, fg) : ''}">${e(tx.title)}</h2>
${tx.description ? `<p class="n3-up n3-wdesc" dir="auto" style="animation-delay:.52s">${e(tx.description).replace(/\n/g, '<br>')}</p>` : ''}
${details}${chips}
<p class="n3-up n3-hint" style="animation-delay:.64s">${e(hint)}</p>
${link ? `<a class="n3-up n3-post" style="animation-delay:.7s" href="${e(link)}" target="_blank" rel="noopener noreferrer">${e(t.viewOn)}</a>` : ''}
</div>
<div class="n3-bub" data-n3="bub" role="group" aria-label="${e(fill(t.worldWork, { title: tx.title }))}">${bubbles}</div>
</section>`;
  }).join('\n');

  // ---- viewer, close button, dock ------------------------------------------------------------
  const minis = ordered.map((it) => `<button type="button" class="n3-mini" data-k="${e(it.id)}" data-mini="1" aria-label="${e(fill(t.goTo, { title: it[lang].title }))}"><span style="border:2px solid ${color(it.colors.dot)}">${lazyImg(it.images[0], 160, '50px')}</span></button>`).join('');
  const chrome = `<canvas class="n3-cv n3-flood" data-n3="flood" aria-hidden="true"></canvas>
<div class="n3-view" data-n3="view" role="group" aria-label="${e(t.viewerAria)}">
<div class="n3-vstage"><img class="n3-vimg" data-n3="vimg" draggable="false" alt="" sizes="100vw"></div>
<div class="n3-vbar">
<p class="n3-vcap" data-n3="vcap" dir="auto"></p>
<div class="n3-vnav">
<button type="button" class="n3-arrow n3-flip" data-n3="vprev" aria-label="${e(t.prevPiece)}">${ARROW_BACK}</button>
<span class="n3-vcount" data-n3="vcount"></span>
<button type="button" class="n3-arrow n3-flip" data-n3="vnext" aria-label="${e(t.nextPiece)}">${ARROW_NEXT}</button>
</div>
</div>
<button type="button" class="n3-pillbtn n3-solid n3-back n3-vclose n3-flip" data-n3="vclose">${ARROW_BACK} ${e(t.backToDots)}</button>
</div>
<div class="n3-film" data-n3="film" role="group" tabindex="-1" hidden>
<div class="n3-fpile" data-n3="fpile" aria-hidden="true"></div>
<div class="n3-fstage" data-n3="fstage" aria-hidden="true"><canvas class="n3-fcv" data-n3="fcv"></canvas></div>
<div class="n3-fscrim" aria-hidden="true"></div>
<figure class="n3-fcard" data-n3="fcard" aria-hidden="true"><div class="n3-fpic" data-n3="fpic"><img class="n3-fimg" data-n3="fimg" alt="" draggable="false"></div><span class="n3-fchip" data-n3="fchip">${e(t.filmMockup)}</span></figure>
<div class="n3-fbar" data-n3="fbar" aria-hidden="true"></div>
<p class="n3-sr" data-n3="flive" aria-live="polite"></p>
<button type="button" class="n3-pillbtn n3-solid n3-back n3-fskip" data-n3="fskip">${e(t.filmSkip)}</button>
</div>
<button type="button" class="n3-chrome n3-close n3-solid n3-back n3-flip" data-n3="close">${ARROW_BACK} ${e(t.backToName)}</button>
<div class="n3-chrome n3-dock" role="group" aria-label="${e(t.dockAria)}">
<button type="button" class="n3-arrow n3-hide-n n3-flip" data-n3="prevw" aria-label="${e(t.prevDot)}"${all.length < 2 ? ' hidden' : ''}>${ARROW_BACK}</button>
${minis}
<button type="button" class="n3-arrow n3-hide-n n3-flip" data-n3="nextw" aria-label="${e(t.nextDot)}"${all.length < 2 ? ' hidden' : ''}>${ARROW_NEXT}</button>
</div>`;

  return `<!doctype html>
<html lang="${lang}" dir="${fa ? 'rtl' : 'ltr'}">
<head>
${head}
</head>
<body>
<div class="n3-root" data-n3="root" data-pages="${Math.max(1, pages.length)}"${firstReal ? ' data-hot="1" data-hold="1"' : ''}>
<canvas class="n3-cv n3-field" data-n3="field" aria-hidden="true"></canvas>
<main class="n3-home" data-n3="home">
${hero}
${track}
${resumeHtml}
</main>
<div class="n3-taptip" data-n3="hint" role="status" hidden><span>${e(t.tapAgain)}</span><button type="button" class="n3-taptipx" data-n3="hintx" aria-label="${e(t.tapAgainClose)}"><svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>
${worlds}
${chrome}
</div>
<script src="${p}${e(assets.js)}" defer></script>
</body>
</html>
`;
}
