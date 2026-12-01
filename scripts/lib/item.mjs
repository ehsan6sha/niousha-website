// Turns one raw post (from any source) into the item shape the site is built from.
import { fitPalette } from './palette.mjs';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function faDigits(value) {
  return String(value).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Checks a finished list of items (the contents of data/portfolio.json) before a page is built
 * from it, so a damaged or hand-edited file gives a readable message instead of a crash.
 * Returns a list of problems; empty means the list is usable.
 */
export function validateItems(items) {
  if (!Array.isArray(items)) return ['the list of projects is missing or is not a list'];
  const problems = [];
  const seen = new Set();
  const text = (b) => b && typeof b === 'object' && typeof b.title === 'string' && typeof b.short === 'string' && typeof b.description === 'string' && Array.isArray(b.details);
  items.forEach((it, n) => {
    if (!it || typeof it !== 'object' || typeof it.id !== 'string' || !it.id) { problems.push(`project ${n + 1} has no id`); return; }
    const name = `project "${it.id}"`;
    if (seen.has(it.id)) problems.push(`${name} appears twice`);
    seen.add(it.id);
    if (!text(it.en) || !text(it.fa)) problems.push(`${name} is missing its English or Farsi text`);
    if (!it.colors || typeof it.colors !== 'object') problems.push(`${name} has no colours`);
    if (!Array.isArray(it.images) || it.images.length === 0) { problems.push(`${name} has no pictures`); return; }
    it.images.forEach((img, i) => {
      const where = `${name}, picture ${i + 1}`;
      if (!img || typeof img !== 'object') { problems.push(`${where} is not valid`); return; }
      if (!img.sq || [160, 320, 640].some((s) => typeof img.sq[s] !== 'string')) problems.push(`${where} is missing one of its small sizes`);
      if (!Array.isArray(img.view) || img.view.length === 0 || img.view.some((v) => !v || typeof v.src !== 'string')) problems.push(`${where} has no full-size file`);
      if (!img.alt || typeof img.alt !== 'object') problems.push(`${where} has no caption`);
      if (!(img.w > 0) || !(img.h > 0)) problems.push(`${where} has no size`);
    });
  });
  return problems;
}

/**
 * A raw post is what an adapter returns:
 *   { id, source, caption, date, permalink, images: [{ alt? , ... }], meta: { short, colors, alts, contain, logo... } }
 * `parsed` is the result of parseCaption for its caption.
 * Returns null when the post should not appear: not tagged, hidden, or without images.
 */
export function describeItem(raw, parsed, { dominant, override } = {}) {
  const meta = raw.meta || {};
  const over = override || {};
  if (over.hidden) return null;
  if (!parsed.isPortfolio) return null;
  if (!raw.images || raw.images.length === 0) return null;

  const short = { ...(meta.short || {}), ...(over.short || {}) };
  const text = (lang) => ({
    title: parsed[lang].title,
    short: short[lang] || parsed[lang].title,
    description: parsed[lang].description,
    details: parsed[lang].details,
  });
  const en = text('en');
  const fa = text('fa');

  const colors = over.colors || meta.colors || fitPalette(dominant || [43, 42, 40]);
  const alts = { en: [], fa: [], ...(meta.alts || {}), ...(over.alts || {}) };
  const contain = new Set(over.contain || meta.contain || []);
  const count = raw.images.length;

  const images = raw.images.map((img, i) => {
    const sourceAlt = (img.alt || '').trim();
    return {
      contain: contain.has(i + 1),
      alt: {
        en: alts.en[i] || sourceAlt || `${en.title} — ${i + 1} / ${count}`,
        fa: alts.fa[i] || sourceAlt || faDigits(`${fa.title} — ${i + 1} / ${count}`),
      },
    };
  });

  return {
    id: raw.id,
    source: raw.source,
    date: raw.date,
    permalink: raw.permalink || null,
    isTop: parsed.isTop,
    category: over.category !== undefined ? over.category : parsed.category,
    chips: parsed.chips,
    en,
    fa,
    colors,
    images,
    formatOk: parsed.formatOk,
    fallback: parsed.fallback,
  };
}
