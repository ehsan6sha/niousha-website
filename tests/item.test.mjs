import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeItem, faDigits, escapeHtml, validateItems } from '../scripts/lib/item.mjs';
import { parseCaption } from '../scripts/lib/parse.mjs';
import { contrast } from '../scripts/lib/palette.mjs';

const CATS = [{ key: 'poster', tags: ['poster'], en: 'Poster', fa: 'پوستر' }];
const CAPTION = '*تیتر: جشنواره بهار\n*توضیحات: متن\n**English**\n*Title: Spring festival\n*Description: Text\n#topportfolio #poster #print';

function raw(extra = {}) {
  return {
    id: 'ig-1', source: 'instagram', caption: CAPTION, date: '2026-03-01T10:00:00Z',
    permalink: 'https://example.test/p/1',
    images: [{ alt: '' }, { alt: 'Close-up of the lettering' }, { alt: '' }],
    meta: {},
    ...extra,
  };
}
const build = (r, override) => describeItem(r, parseCaption(r.caption, { categories: CATS }), { dominant: [46, 71, 173], override });

test('id, source, date, link and the top flag pass straight through', () => {
  const it = build(raw());
  assert.equal(it.id, 'ig-1');
  assert.equal(it.source, 'instagram');
  assert.equal(it.date, '2026-03-01T10:00:00Z');
  assert.equal(it.permalink, 'https://example.test/p/1');
  assert.equal(it.isTop, true);
});

test('titles and descriptions are kept per language', () => {
  const it = build(raw());
  assert.equal(it.en.title, 'Spring festival');
  assert.equal(it.fa.title, 'جشنواره بهار');
  assert.equal(it.en.description, 'Text');
});

test('the short label defaults to the title', () => {
  assert.equal(build(raw()).en.short, 'Spring festival');
});

test('a short label given for the post is used instead of the title', () => {
  const it = build(raw({ meta: { short: { en: 'Spring', fa: 'بهار' } } }));
  assert.equal(it.en.short, 'Spring');
  assert.equal(it.fa.short, 'بهار');
});

test('category and chips come from the caption', () => {
  const it = build(raw());
  assert.equal(it.category, 'poster');
  assert.deepEqual(it.chips, ['Print']);
});

test('without pinned colours the palette is derived from the image colour', () => {
  const it = build(raw());
  assert.equal(it.colors.dot, '#2e47ad');
  assert.ok(contrast(it.colors.fg, it.colors.bg) >= 4.5);
});

test('colours pinned for the post are used as given', () => {
  const colors = { dot: '#ee5226', bg: '#ee5226', fg: '#2a0e03', accent: '#2a0e03', title: '#fff6e8' };
  assert.deepEqual(build(raw({ meta: { colors } })).colors, colors);
});

test('an image description from the source is used as its caption', () => {
  const it = build(raw());
  assert.equal(it.images[1].alt.en, 'Close-up of the lettering');
});

test('an image without a description is captioned with the title and its position', () => {
  const it = build(raw());
  assert.equal(it.images[0].alt.en, 'Spring festival — 1 / 3');
  assert.equal(it.images[2].alt.fa, 'جشنواره بهار — ۳ / ۳');
});

test('captions written for the post win over everything else', () => {
  const it = build(raw({ meta: { alts: { en: ['One', 'Two', 'Three'], fa: ['یک', 'دو', 'سه'] } } }));
  assert.deepEqual(it.images.map((i) => i.alt.en), ['One', 'Two', 'Three']);
  assert.equal(it.images[1].alt.fa, 'دو');
});

test('images listed as logos are flagged to be shown whole, counting from one', () => {
  const it = build(raw({ meta: { contain: [2] } }));
  assert.deepEqual(it.images.map((i) => i.contain), [false, true, false]);
});

test('an override changes colours, category and short label for one post', () => {
  const it = build(raw(), { category: 'logo', short: { en: 'Fest' }, colors: { bg: '#000000', fg: '#ffffff', accent: '#ffffff', dot: '#000000' } });
  assert.equal(it.category, 'logo');
  assert.equal(it.en.short, 'Fest');
  assert.equal(it.colors.bg, '#000000');
});

test('an override can hide a post', () => {
  assert.equal(build(raw(), { hidden: true }), null);
});

test('a post that is not tagged for the portfolio produces no item', () => {
  assert.equal(build(raw({ caption: '*Title: Holiday\n#poster' })), null);
});

test('a post with no images produces no item', () => {
  assert.equal(build(raw({ images: [] })), null);
});

// ---- checking finished items before a build ----

const good = () => ({
  id: 'a', en: { title: 'A', short: 'A', description: '', details: [] }, fa: { title: 'الف', short: 'الف', description: '', details: [] },
  colors: { dot: '#000000', bg: '#000000', fg: '#ffffff', accent: '#ffffff' }, chips: [],
  images: [{ contain: false, alt: { en: 'x', fa: 'x' }, w: 10, h: 10, sq: { 160: 'media/a-s160.webp', 320: 'media/a-s320.webp', 640: 'media/a-s640.webp' }, view: [{ w: 10, h: 10, src: 'media/a-v900.webp' }] }],
});

test('a well-formed list of items has no problems', () => {
  assert.deepEqual(validateItems([good()]), []);
});

test('an item with no pictures is reported by its id', () => {
  const bad = good();
  bad.images = [];
  assert.ok(validateItems([bad]).some((p) => /"a"/.test(p) && /picture/i.test(p)));
});

test('a picture with no full-size file, or a missing small size, is reported', () => {
  const noView = good();
  noView.images[0].view = [];
  const noSize = good();
  delete noSize.images[0].sq[320];
  assert.ok(validateItems([noView]).length > 0);
  assert.ok(validateItems([noSize]).length > 0);
});

test('two items with the same id are reported', () => {
  assert.ok(validateItems([good(), good()]).some((p) => /twice/i.test(p)));
});

test('an item missing its text or colours is reported instead of crashing the build', () => {
  const noText = good();
  delete noText.fa;
  const noColours = good();
  delete noColours.colors;
  assert.ok(validateItems([noText]).length > 0);
  assert.ok(validateItems([noColours]).length > 0);
  assert.ok(validateItems([null]).length > 0);
  assert.ok(validateItems('nonsense').length > 0);
});

test('digits become Persian digits for Farsi text', () => {
  assert.equal(faDigits('3 / 12'), '۳ / ۱۲');
});

test('text that looks like markup is escaped before it reaches the page', () => {
  assert.equal(escapeHtml('<img src=x onerror="alert(1)"> & more'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; more');
});
