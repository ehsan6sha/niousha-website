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
