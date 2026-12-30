import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderPage } from '../src/template.mjs';

const read = async (p) => JSON.parse(await readFile(new URL('../' + p, import.meta.url), 'utf8'));
const [config, slots, lockup, en, fa, resumeData, resumeFa] = await Promise.all([
  read('site.config.json'), read('src/slots.json'), read('src/lockup.json'), read('src/i18n/en.json'), read('src/i18n/fa.json'), read('data/resume.json'), read('content/resume.fa.json'),
]);
const resume = { en: resumeData.en, fa: resumeFa };
const assets = {
  css: 'assets/styles.css', js: 'assets/app.js', lid: 'assets/lid.webp', deck: 'assets/deck.webp', table: 'assets/table.webp', phoneBack: 'assets/phone-back.webp', favicon: 'assets/favicon.svg',
  portrait: { src: 'assets/portrait-480.webp', srcset: 'assets/portrait-240.webp 240w, assets/portrait-480.webp 480w' },
  fonts: [{ family: 'Test Sans', src: 'assets/fonts/test.woff2', weight: '400 700', role: 'enBody' }],
  resumePdf: { en: 'resume/Niousha-Fatemi-Resume.pdf', fa: 'resume/Niousha-Fatemi-Resume.pdf' },
};

function item(n, extra = {}) {
  return {
    id: 'p' + n, source: 'folder', date: new Date(Date.UTC(2026, 0, 30 - n)).toISOString(), permalink: null, isTop: false,
    category: 'poster', chips: ['Print'],
    en: { title: 'Project ' + n, short: 'Project ' + n, description: 'About project ' + n + '.', details: [] },
    fa: { title: 'پروژه ' + n, short: 'پروژه ' + n, description: 'درباره‌ی پروژه ' + n + '.', details: [] },
    colors: { dot: '#2e47ad', bg: '#2e47ad', fg: '#ffffff', accent: '#ffc3a8' },
    logo: null,
    images: [1, 2].map((i) => ({
      contain: false, alt: { en: `Picture ${i} of project ${n}`, fa: `تصویر ${i} پروژه ${n}` }, w: 800, h: 1000,
      sq: { 160: `media/p${n}i${i}-s160.webp`, 320: `media/p${n}i${i}-s320.webp`, 640: `media/p${n}i${i}-s640.webp` },
      view: [{ w: 800, h: 1000, src: `media/p${n}i${i}-v900.webp` }],
    })),
    ...extra,
  };
}
const items = (n, tops = []) => Array.from({ length: n }, (_, i) => item(i + 1, { isTop: tops.includes(i + 1) }));
const page = (lang, list) => renderPage({ lang, config, items: list, resume, strings: lang === 'fa' ? fa : en, slots, lockup, assets, year: 2026 });
const count = (html, re) => (html.match(re) || []).length;

test('both language files define exactly the same set of texts', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fa).sort());
});

test('there are always ten dots on the lettering', () => {
  for (const n of [0, 3, 9, 10, 23]) assert.equal(count(page('en', items(n)), /class="n3-dot[ "]/g), 10, `${n} items`);
});

test('with nine projects, nine dots open projects and one says coming soon', () => {
  const html = page('en', items(9));
  assert.equal(count(html, /class="n3-dot[^"]*"[^>]*data-k="p\d+"/g), 9);
  assert.equal(count(html, /class="n3-dot[^"]*"[^>]*data-k="soon-\d+"/g), 1);
});

test('with no projects every dot says coming soon and the page still renders', () => {
  const html = page('en', []);
  assert.equal(count(html, /class="n3-dot[^"]*"[^>]*data-k="soon-\d+"/g), 10);
  assert.equal(count(html, /class="n3-world[ "]/g), 0);
  assert.ok(html.includes(en.captionNone));
});

test('with more than ten projects the dots carry the latest ten tagged top', () => {
  const tops = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
  const html = page('en', items(23, tops));
  const onDots = [...html.matchAll(/class="n3-dot[^"]*"[^>]*data-k="(p\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(onDots, ['p2', 'p4', 'p6', 'p8', 'p10', 'p12', 'p14', 'p16', 'p18', 'p20']);
});

test('every project gets its own full-screen view, on or off the dots', () => {
  assert.equal(count(page('en', items(23)), /class="n3-world[ "]/g), 23);
});

test('every project appears once on the laptop screen and once on the phone screen', () => {
  const html = page('en', items(23));
  assert.equal(count(html, /class="n3-tile"/g), 46);
});

test('the screen shows ten projects a page: 23 projects make three pages', () => {
  const html = page('en', items(23));
  assert.ok(html.includes('data-pages="3"'));
  assert.equal(count(html, /class="n3-tile"[^>]*data-page="0"/g), 20);
  assert.equal(count(html, /class="n3-tile"[^>]*data-page="2"/g), 6);
});

test('the first page of the screen holds the projects on the dots, in dot order; the rest follow newest first', () => {
  // The dots fall into the screen and become its first page, so that page must be the same ten.
  const tops = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
  const html = page('en', items(23, tops));
  const onDots = [...html.matchAll(/class="n3-dot[^"]*"[^>]*data-k="(p\d+)"/g)].map((m) => m[1]);
  const onPage = (n) => [...html.matchAll(new RegExp(`class="n3-tile"[^>]*data-k="(p\\d+)" data-page="${n}"`, 'g'))].map((m) => m[1]);
  // each list twice: once on the laptop screen, once on the phone screen
  assert.deepEqual(onPage(0), [...onDots, ...onDots]);
  const rest = ['p1', 'p3', 'p5', 'p7', 'p9', 'p11', 'p13', 'p15', 'p17', 'p19'];
  assert.deepEqual(onPage(1), [...rest, ...rest]);
  assert.deepEqual(onPage(2), ['p21', 'p22', 'p23', 'p21', 'p22', 'p23']);
});

test('the full-screen views, their numbers and the dock follow the same order as the screen', () => {
  const html = page('en', items(23, [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]));
  const scr = html.slice(html.indexOf('data-n3="scr"'), html.indexOf('data-n3="scr2"'));
  const onScreen = [...scr.matchAll(/class="n3-tile"[^>]*data-k="(p\d+)"/g)].map((m) => m[1]);
  const worlds = [...html.matchAll(/class="n3-world[^"]*" data-world="(p\d+)"[\s\S]*?class="n3-up n3-eyebrow"[^>]*>(\d+)/g)];
  assert.deepEqual(worlds.map((m) => m[1]), onScreen);
  assert.deepEqual(worlds.map((m) => Number(m[2])), onScreen.map((_, i) => i + 1)); // dot 3's project is project 03
  const dock = [...html.matchAll(/class="n3-mini" data-k="(p\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(dock, onScreen);
});

test('with ten projects or fewer the screen keeps the order of the dots, newest first', () => {
  const html = page('en', items(9));
  const onPage0 = [...html.matchAll(/class="n3-tile"[^>]*data-k="(p\d+)" data-page="0"/g)].map((m) => m[1]).slice(0, 9);
  assert.deepEqual(onPage0, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']);
});

test('the laptop section ends with a pause whose length the script measures, so the open screen stays before the resume', () => {
  const html = page('en', items(9));
  assert.match(html, /<i class="n3-hold" data-n3="hold" aria-hidden="true"><\/i>\s*<\/section>\s*<section class="n3-res"/);
});

test('tiles on later pages start hidden', () => {
  const html = page('en', items(23));
  assert.equal(count(html, /class="n3-tile"[^>]*data-page="[12]"[^>]*hidden/g), 26);
  assert.equal(count(html, /class="n3-tile"[^>]*data-page="0"[^>]*hidden/g), 0);
});

test('page arrows are hidden when everything fits on one page', () => {
  assert.equal(count(page('en', items(10)), /class="n3-pager[^"]*"[^>]*hidden/g), 2);
  assert.equal(count(page('en', items(11)), /class="n3-pager[^"]*"[^>]*hidden/g), 0);
});

test('on the phone the page arrows sit beside the phone, outside its screen; the laptop keeps them on its screen', () => {
  const html = page('fa', items(23));
  const phoneScreen = html.slice(html.indexOf('data-n3="scr2"'), html.indexOf('data-n3="phoff"'));
  assert.ok(phoneScreen.includes('class="n3-tile"'), 'the phone screen still holds the circles');
  assert.ok(!phoneScreen.includes('n3-pager'), 'no arrows on the phone screen');
  const besidePhone = html.slice(html.indexOf('class="n3-phw"'), html.indexOf('data-n3="hold"'));
  assert.match(besidePhone, /class="n3-pager n3-phpg" data-n3="pager"/);
  const laptopScreen = html.slice(html.indexOf('data-n3="scr"'), html.indexOf('data-n3="scr2"'));
  assert.match(laptopScreen, /class="n3-pager" data-n3="pager"/);
});

test('the phone has a back, its picture held back for the phone alone (not with the laptop\'s pictures)', () => {
  for (const [lang, prefix] of [['fa', ''], ['en', '../']]) {
    const html = page(lang, items(3));
    const phone = html.slice(html.indexOf('data-n3="ph"'), html.indexOf('data-n3="scr2"'));
    assert.match(phone, /<div class="n3-phb" aria-hidden="true">/, lang);
    const img = phone.match(/<img[^>]*data-phback[^>]*>/);
    assert.ok(img, lang);
    assert.ok(img[0].includes(`data-src="${prefix}assets/phone-back.webp"`), img[0]);
    assert.doesNotMatch(img[0], /\ssrc=|data-lazy/, lang);
  }
});

test('only one project image is requested when the page loads: the first dot preview', () => {
  const html = page('fa', items(23)); // the page at the main address: its files have no prefix
  const eager = [...html.matchAll(/<img[^>]*\ssrc="(media\/[^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(eager, ['media/p1i1-s320.webp']);
});

test('all other project images wait in data attributes until they are needed', () => {
  const html = page('fa', items(3));
  assert.ok(count(html, /<img[^>]*data-src="media\//g) >= 3 * 2 + 2 + 3 * 2);
  assert.equal(count(html, /<img[^>]*\ssrcset="media\//g), 1);
});

test('text from a post cannot inject markup into the page', () => {
  const evil = item(1, { en: { title: '<script>alert(1)</script>', short: '"><img src=x onerror=alert(2)>', description: 'a <b>bold</b> claim', details: [{ key: '<i>k</i>', value: '<u>v</u>' }] }, chips: ['<s>chip</s>'] });
  const html = page('en', [evil]);
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<b>bold</b>'));
  assert.ok(!html.includes('<u>v</u>'));
  assert.ok(!html.includes('<s>chip</s>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('a colour value from a post cannot break out of a style attribute', () => {
  const evil = item(1, { colors: { dot: 'red;background:url(//evil.test/x)', bg: '#000"onmouseover="x', fg: '#fff', accent: '#fff' } });
  const html = page('en', [evil]);
  assert.ok(!html.includes('evil.test'));
  assert.ok(!html.includes('onmouseover'));
});

test('the Farsi page is the one at the main address: right-to-left, reaching its files without a prefix', () => {
  const html = page('fa', items(2));
  assert.ok(/<html lang="fa" dir="rtl"/.test(html));
  assert.ok(html.includes('href="assets/styles.css"'));
  assert.ok(html.includes('src="assets/app.js"'));
  assert.ok(html.includes('src="media/p1i1-s320.webp"'));
});

test('the English page is one folder down (en/): left-to-right, reaching the same files one folder up', () => {
  const html = page('en', items(2));
  assert.ok(/<html lang="en" dir="ltr"/.test(html));
  assert.ok(html.includes('href="../assets/styles.css"'));
  assert.ok(html.includes('src="../assets/app.js"'));
});

test('each page links to the other language', () => {
  const link = (lang) => /<a [^>]*data-n3="lang"[^>]*>/.exec(page(lang, items(2)))[0];
  assert.match(link('fa'), /href="en\/"/);
  assert.match(link('fa'), /hreflang="en"/);
  assert.match(link('en'), /href="\.\.\/"/);
  assert.match(link('en'), /hreflang="fa"/);
});

test('with a site address, search engines are told the Farsi page is the main one and the English page is its translation', () => {
  const at = (lang) => renderPage({ lang, config: { ...config, siteUrl: 'https://example.org/site' }, items: items(2), resume, strings: lang === 'fa' ? fa : en, slots, lockup, assets, year: 2026 });
  for (const lang of ['fa', 'en']) {
    const html = at(lang);
    assert.ok(html.includes('<link rel="alternate" hreflang="fa" href="https://example.org/site/">'), lang);
    assert.ok(html.includes('<link rel="alternate" hreflang="en" href="https://example.org/site/en/">'), lang);
    assert.ok(html.includes('<link rel="alternate" hreflang="x-default" href="https://example.org/site/">'), lang);
  }
  assert.ok(at('fa').includes('<link rel="canonical" href="https://example.org/site/">'));
  assert.ok(at('en').includes('<link rel="canonical" href="https://example.org/site/en/">'));
  assert.ok(at('en').includes('<meta property="og:url" content="https://example.org/site/en/">'));
});

test('no address starts at the site root, so the site works under any folder', () => {
  for (const lang of ['en', 'fa']) {
    const html = page(lang, items(3));
    assert.equal(count(html, /(?:src|href|srcset|data-src|data-srcset|data-full|data-fullset)="\/(?!\/)/g), 0, lang);
    assert.ok(!html.includes('/_blob/'));
  }
});

test('the lettering stays right-to-left Persian in both languages', () => {
  for (const lang of ['en', 'fa']) assert.ok(/class="n3-lock" dir="rtl"/.test(page(lang, items(1))), lang);
});

test('the resume section has a download button for the PDF', () => {
  assert.ok(/<a[^>]*href="resume\/Niousha-Fatemi-Resume\.pdf"[^>]*download/.test(page('fa', items(1))));
  assert.ok(/<a[^>]*href="\.\.\/resume\/Niousha-Fatemi-Resume\.pdf"[^>]*download/.test(page('en', items(1))));
});

test('the resume shows every job with its bullet points', () => {
  const html = page('en', items(1));
  for (const job of resume.en.experience) {
    assert.ok(html.includes(job.role), job.role);
    assert.ok(html.includes(job.bullets[0].replace(/&/g, '&amp;')), job.bullets[0]);
  }
});

test('the Farsi page shows the Farsi resume', () => {
  const html = page('fa', items(1));
  assert.ok(html.includes(resume.fa.experience[0].role));
  assert.ok(!html.includes(resume.en.experience[0].bullets[0]));
});

test('Instagram and LinkedIn are linked, and one left empty in the settings is not shown', () => {
  const instagram = 'https://www.instagram.com/example/';
  const linkedin = 'https://www.linkedin.com/in/example/';
  const withSocials = (socials) => renderPage({ lang: 'en', config: { ...config, socials }, items: items(1), resume, strings: en, slots, lockup, assets, year: 2026 });
  const both = withSocials({ instagram, linkedin });
  assert.ok(both.includes(`href="${instagram}"`));
  assert.ok(both.includes(`href="${linkedin}"`));
  assert.ok(both.includes(`>${en.linkedin}<`));
  const one = withSocials({ instagram, linkedin: '' });
  assert.ok(one.includes(`href="${instagram}"`));
  assert.ok(!one.includes(`>${en.linkedin}<`));
});

test('links that leave the site open safely in a new tab', () => {
  const html = page('en', [item(1, { permalink: 'https://www.instagram.com/p/ABC/' })]);
  const external = [...html.matchAll(/<a[^>]*href="https?:[^"]*"[^>]*>/g)].map((m) => m[0]);
  assert.ok(external.length >= 3);
  for (const a of external) assert.ok(/rel="noopener/.test(a) && /target="_blank"/.test(a), a);
});

test('a post link that is not a web address is not turned into a link', () => {
  const html = page('en', [item(1, { permalink: 'javascript:alert(1)' })]);
  assert.ok(!html.includes('javascript:alert(1)'));
});

test('the category is shown in the language of the page', () => {
  assert.ok(page('en', items(1)).includes('01 — Poster'));
  assert.ok(page('fa', items(1)).includes('۰۱ — پوستر'));
});

test('a project without a category shows its number alone', () => {
  const html = page('en', [item(1, { category: null })]);
  assert.ok(/class="[^"]*n3-eyebrow[^"]*"[^>]*>01<\/p>/.test(html));
});

test('the lettering is plain ink on both pages: each word is one outline, with no picture in it', () => {
  for (const lang of ['fa', 'en']) {
    const html = page(lang, items(3));
    for (const w of lockup.words) {
      const at = html.indexOf(`data-ink="${w.id}"`);
      const svg = html.slice(html.lastIndexOf('<svg', at), html.indexOf('</svg>', at));
      assert.ok(/^<svg [^>]*><path fill="currentColor" d="[^"]*"><\/path>$/.test(svg), `${lang} ${w.id}`);
    }
    assert.ok(!html.includes('face.webp'), lang);
  }
});

// The screens let the visitor pick a category: chips on the laptop's screen, a dropdown on the phone's.
const mixed = () => [item(1, { category: 'logo' }), item(2, { category: 'poster' }), item(3, { category: 'branding' }), item(4, { category: 'logo' }), item(5, { category: null })];
const laptopScreen = (html) => html.slice(html.indexOf('data-n3="scr"'), html.indexOf('data-n3="scr2"'));
const phoneScreen = (html) => html.slice(html.indexOf('data-n3="scr2"'), html.indexOf('data-n3="phoff"'));

test('the screens offer a choice of category: All, then each category that has a project, in the order of the settings, in the language of the page', () => {
  for (const lang of ['en', 'fa']) {
    const html = page(lang, mixed());
    const t = lang === 'fa' ? fa : en;
    const label = (key) => config.categories.find((c) => c.key === key)[lang];
    const keys = ['', 'branding', 'poster', 'logo']; // the settings list social media, branding, poster, logo, ...
    const names = [t.catAll, label('branding'), label('poster'), label('logo')];
    const scr = laptopScreen(html);
    assert.ok(scr.includes(`<div class="n3-cats" data-n3="cats" role="group" aria-label="${t.catsAria}">`), lang);
    const chips = [...scr.matchAll(/<button type="button" class="n3-cat" data-cat="([^"]*)" aria-pressed="(true|false)">([^<]*)<\/button>/g)];
    assert.deepEqual(chips.map((m) => m[1]), keys, lang);
    assert.deepEqual(chips.map((m) => m[2]), ['true', 'false', 'false', 'false'], lang);
    assert.deepEqual(chips.map((m) => m[3]), names, lang);
    const scr2 = phoneScreen(html);
    // autocomplete off: a reload or a return to the page must not bring back an old choice that the
    // screen no longer shows (the page always starts with All)
    assert.ok(scr2.includes(`<select class="n3-catsel" data-n3="catsel" autocomplete="off" aria-label="${t.catsAria}">`), lang);
    const options = [...scr2.matchAll(/<option value="([^"]*)"( selected)?>([^<]*)<\/option>/g)];
    assert.deepEqual(options.map((m) => m[1]), keys, lang);
    assert.deepEqual(options.map((m) => !!m[2]), [true, false, false, false], lang);
    assert.deepEqual(options.map((m) => m[3]), names, lang);
  }
});

test('with every project in one category, the screens offer no choice of category', () => {
  for (const list of [items(12), [item(1), item(2, { category: null })]]) {
    const html = page('en', list);
    assert.ok(!html.includes('n3-cats') && !html.includes('n3-catsel') && !html.includes('n3-hascats'));
  }
});

test('a screen with a choice of category is marked, so its circles make room for it', () => {
  const html = page('en', mixed());
  assert.ok(html.includes('<div class="n3-scr n3-hascats" data-n3="scr">'));
  assert.ok(html.includes('<div class="n3-scr2 n3-hascats" data-n3="scr2">'));
});

test('each circle on the screens carries the category of its project', () => {
  const html = page('en', mixed());
  const want = { p1: 'logo', p2: 'poster', p3: 'branding', p4: 'logo', p5: '' };
  const tiles = [...html.matchAll(/class="n3-tile"[^>]*data-k="(p\d+)" data-page="\d+" data-cat="([^"]*)"/g)];
  assert.equal(tiles.length, 10); // five on each screen
  for (const m of tiles) assert.equal(m[2], want[m[1]], m[1]);
});

test('the Farsi page numbers its index in Persian digits', () => {
  const html = page('fa', items(2));
  assert.ok(html.includes('>۰۱<'));
  assert.ok(html.includes('>۰۲<'));
});

test('logo pictures are marked to be shown whole', () => {
  const it = item(1);
  it.images[1].contain = true;
  assert.equal(count(page('en', [it]), /class="n3-lt"/g), 1);
});

test('the dock has one button per project', () => {
  assert.equal(count(page('en', items(23)), /class="n3-mini"/g), 23);
});

test('a skill with a level shows five rating dots, a skill without one shows none', () => {
  const custom = { en: { ...resume.en, skills: [{ name: 'Rated', level: 3 }, { name: 'Unrated' }] }, fa: resume.fa };
  const html = renderPage({ lang: 'en', config, items: items(1), resume: custom, strings: en, slots, lockup, assets, year: 2026 });
  assert.equal(count(html, /class="n3-lv"/g), 1);
  assert.ok(html.includes('Unrated'));
});

test('text that came from a post takes its direction from its own letters, in either page', () => {
  const html = page('en', [item(1, { en: { title: 'پوستر جشنواره', short: 'پوستر', description: 'متن فارسی.', details: [{ key: 'مشتری', value: 'کافه' }] }, chips: ['چاپ'] })]);
  assert.ok(/class="n3-up n3-wtitle" dir="auto"/.test(html), 'title');
  assert.ok(/class="n3-up n3-wdesc" dir="auto"/.test(html), 'description');
  assert.ok(/<dd dir="auto">/.test(html), 'detail value');
  assert.ok(/<li dir="auto">چاپ<\/li>/.test(html), 'chip');
  assert.ok(/class="n3-itt" dir="auto"/.test(html), 'index label');
  assert.ok(/class="n3-tl" dir="auto"/.test(html), 'tile label');
});

test('a placeholder that is not one of the values given is left empty, even if it names something built in', () => {
  const html = renderPage({ lang: 'en', config, items: items(1), resume, strings: { ...en, footer: '© {year} {constructor} {toString}' }, slots, lockup, assets, year: 2026 });
  assert.ok(!html.includes('function'));
  assert.ok(!html.includes('native code'));
});

test('a font setting that is not a plain name and weight is refused', () => {
  const bad = (font) => () => renderPage({ lang: 'en', config, items: items(1), resume, strings: en, slots, lockup, assets: { ...assets, fonts: [font] }, year: 2026 });
  assert.throws(bad({ family: 'Test Sans', src: 'assets/fonts/t.woff2', weight: '400; } body{display:none}', role: 'enBody' }), /font/i);
  assert.throws(bad({ family: 'Test"; } body{display:none} .x{font-family:"', src: 'assets/fonts/t.woff2', weight: '400', role: 'enBody' }), /font/i);
  assert.throws(bad({ family: 'Test Sans', src: 'assets/fonts/t.woff2") format("x"); } body{display:none} .y{src:url("', weight: '400', role: 'enBody' }), /font/i);
});

test("a font's size adjustment from the settings is written into its font face, and nothing else is accepted there", () => {
  const withFont = (font) => renderPage({ lang: 'fa', config, items: items(1), resume, strings: fa, slots, lockup, assets: { ...assets, fonts: [font] }, year: 2026 });
  const face = /@font-face\{[^}]*\}/.exec(withFont({ family: 'Cinema Dots', src: 'assets/fonts/c.woff2', weight: '100 900', role: 'fa', sizeAdjust: '125%' }))[0];
  assert.ok(face.includes('size-adjust:125%'));
  assert.ok(!/size-adjust/.test(/@font-face\{[^}]*\}/.exec(withFont({ family: 'Cinema Dots', src: 'assets/fonts/c.woff2', weight: '400', role: 'fa' }))[0]));
  assert.throws(() => withFont({ family: 'Cinema Dots', src: 'assets/fonts/c.woff2', weight: '400', role: 'fa', sizeAdjust: '125%} body{display:none' }), /font/i);
});

test('a line break in a description is kept as a line break', () => {
  const html = page('en', [item(1, { en: { title: 'T', short: 'T', description: 'first\nsecond', details: [] } })]);
  assert.ok(html.includes('first<br>second'));
});

test('each line of the lettering keeps its own space between its two words', () => {
  const html = page('en', items(9));
  const spacers = [...html.matchAll(/<span class="n3-sp" aria-hidden="true" style="flex:(\d+) 1 0px">/g)].map((m) => Number(m[1]));
  assert.deepEqual(spacers, [lockup.gaps.A, lockup.gaps.B]);
});

test('each word of the lettering has its own ink-push filter, sized to its outline, for a dragged dot', () => {
  const html = page('en', items(9));
  for (const w of lockup.words) {
    const [x, y, width, height] = w.viewBox.split(/\s+/);
    const f = new RegExp(`<filter id="n3-push-${w.id}"[^>]*x="${x}" y="${y}" width="${width}" height="${height}"`);
    assert.match(html, f, w.id);
    assert.ok(html.includes(`data-ink="${w.id}"`), w.id);
  }
  assert.equal(count(html, /<feDisplacementMap /g), 4);
});

test("a tile's place and size do not reuse the laptop's width variable", () => {
  // The laptop sets --w to its own width in pixels for everything inside it; a tile that set its
  // own --w would hand its label a percentage instead.
  const html = page('en', items(3));
  const styles = [...html.matchAll(/class="n3-tile"[^>]*style="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(styles.length, 6);
  for (const s of styles) {
    assert.match(s, /--tw:/);
    assert.doesNotMatch(s, /(^|;)--w:/);
  }
});

test('the table under the laptop holds its picture back until the laptop comes near', () => {
  for (const [lang, prefix] of [['fa', ''], ['en', '../']]) {
    const table = /<div class="n3-table"[^>]*>/.exec(page(lang, items(3)))[0];
    assert.ok(table.includes(`data-bg="${prefix}assets/table.webp"`), lang);
    assert.ok(!table.includes('url('), lang);
  }
});

test('the laptop deck is the photo of the keyboard, held back like the lid until the laptop comes near', () => {
  for (const [lang, prefix] of [['fa', ''], ['en', '../']]) {
    const base = /<div class="n3-base"[^>]*>[\s\S]*?<\/div>/.exec(page(lang, items(3)))[0];
    assert.match(base, new RegExp(`<img class="n3-deck" draggable="false" data-lazy data-src="${prefix.replace(/\./g, '\\.')}assets/deck\\.webp" alt="">`), lang);
    assert.ok(!/\ssrc=/.test(base.replace(/data-src=/g, '')), `${lang}: nothing is fetched before the laptop comes near`);
    assert.ok(!base.includes('n3-keys') && !base.includes('n3-pad'), `${lang}: the drawn keys and trackpad are gone`);
  }
});

test('the sticker sheet on the table carries the colours of the projects on the dots', () => {
  const list = [item(1, { colors: { dot: '#111111', bg: '#111111', fg: '#ffffff', accent: '#ffffff' } }), item(2, { colors: { dot: '#222222', bg: '#222222', fg: '#ffffff', accent: '#ffffff' } })];
  const sheet = /<div class="n3-sheet"[^>]*>([\s\S]*?)<\/div>/.exec(page('en', list))[1];
  const cells = [...sheet.matchAll(/<i([^>]*)><\/i>/g)].map((m) => m[1]);
  assert.equal(cells.length, 12);
  const colours = cells.map((c) => (/background:(#[0-9a-f]{6})/i.exec(c) || [])[1]).filter(Boolean);
  assert.deepEqual(colours, ['#111111', '#222222']); // the other ten cells are empty: stickers already used, or projects still to come
});

test('a project with a drawing of how it was made shows the sketchbook before its text, with a replay button', () => {
  const list = [item(1), item(2)];
  const withSketch = { ...assets, process: { p1: 'assets/process/p1.0123456789.json' } };
  for (const lang of ['en', 'fa']) {
    const t = lang === 'fa' ? fa : en;
    const html = renderPage({ lang, config, items: list, resume, strings: t, slots, lockup, assets: withSketch, year: 2026 });
    const world = (id) => new RegExp(`<section class="n3-world[^"]*" data-world="${id}"[^>]*>[\\s\\S]*?</section>`).exec(html)[0];
    const p1 = world('p1');
    assert.match(p1, /^<section class="n3-world n3-wsk"[^>]* data-process="(\.\.\/)?assets\/process\/p1\.0123456789\.json"/, lang);
    const info = /^<section[^>]*>\s*([\s\S]*?)<div class="n3-info">/.exec(p1)[1];
    assert.match(info, /^<figure class="[^"]*\bn3-sk\b/, `${lang}: the sketchbook comes before the text`);
    assert.match(info, /<canvas[^>]*data-n3="skc"/);
    assert.ok(info.includes(`data-n3="skplay"`) && info.includes(`aria-label="${t.processReplay}"`), lang);
    assert.ok(info.includes(t.processLabel), lang);
    const p2 = world('p2');
    assert.ok(!/data-process|data-n3="skc"/.test(p2), `${lang}: a project without a drawing has no drawing`);
    assert.match(p2, /<figure class="[^"]*\bn3-sk\b[\s\S]*?<img class="n3-skimg"[^>]* data-src="(\.\.\/)?media\/p2i1-s\d+\.webp"/, `${lang}: its box holds its first picture instead`);
  }
  assert.ok(!page('en', list).includes('data-process'), 'no drawings, no sketchbook');
});

// The film a project opens with (src/app.js plays it): every project lists its scenes in a <template>,
// so none of the pictures load before it plays.
const filmOf = (html, id) => {
  const w = new RegExp(`<section class="n3-world[^"]*" data-world="${id}"[^>]*>[\\s\\S]*?</section>`).exec(html)[0];
  const tpl = /<template data-n3="filmlist">([\s\S]*?)<\/template>/.exec(w);
  return { w, tpl: tpl ? tpl[1] : null, pieces: tpl ? [...tpl[1].matchAll(/<img data-fp\b([^>]*)>/g)].map((m) => m[1]) : [], sheets: tpl ? [...tpl[1].matchAll(/<img data-sheet\b([^>]*)>/g)].map((m) => m[1]) : [] };
};

test('every project lists its film: its pieces in order, none loaded until it plays', () => {
  const html = page('en', [item(1), item(2)]);
  for (const id of ['p1', 'p2']) {
    const f = filmOf(html, id);
    assert.ok(f.tpl !== null, `${id} has a film`);
    assert.equal(f.pieces.length, 2, `${id}: a project that is not a logo shows all its pictures`);
    assert.match(f.pieces[0], /data-src="(\.\.\/)?media\/p\d+i1-v900\.webp"/);
    assert.match(f.pieces[0], /data-alt="Picture 1 of project \d"/);
    assert.ok(!/\ssrc=/.test(f.tpl), 'nothing in it loads before it plays');
    assert.equal(f.sheets.length, 0, 'no drawing, no sketches behind the pieces');
  }
  // one film layer for the whole page, with the skip button and a polite announcer
  assert.equal(count(html, /class="n3-film"/g), 1);
  assert.match(html, /<div class="n3-film"[^>]*data-n3="film"[\s\S]*?data-n3="fskip"[^>]*>[^<]*Skip/);
  assert.match(html, /data-n3="flive"[^>]*aria-live="polite"|aria-live="polite"[^>]*data-n3="flive"/);
});

test('a logo project leaves its logo board out of the film (the drawing ends on it) and its stories are marked tall', () => {
  const tall = { contain: false, alt: { en: 'A story', fa: 'یک استوری' }, w: 1080, h: 1920, sq: { 160: 'media/st-s160.webp' }, view: [{ w: 1080, h: 1920, src: 'media/st-v1080.webp' }] };
  const p1 = item(1, { category: 'logo' });
  p1.images = [...p1.images, tall];
  const html = page('en', [p1]);
  const f = filmOf(html, 'p1');
  assert.equal(f.pieces.length, 2, 'the board (first picture) is not a piece');
  assert.match(f.pieces[0], /p1i2-v900/);
  assert.match(f.pieces[1], /data-tall="1"/);
  assert.ok(!/data-tall/.test(f.pieces[0]));
});

test('a drawing brings its photographed process sheets behind the pieces, and they are not pieces themselves', () => {
  const p1 = item(1, { category: 'logo' });
  p1.images = [...p1.images, { ...p1.images[1], alt: { en: 'The process sheet', fa: 'برگه‌ی روند' }, view: [{ w: 800, h: 1000, src: 'media/p1i3-v900.webp' }] }];
  const withSketch = { ...assets, process: { p1: 'assets/process/p1.0123456789.json' }, processSheets: { p1: [2] } };
  const html = renderPage({ lang: 'en', config, items: [p1], resume, strings: en, slots, lockup, assets: withSketch, year: 2026 });
  const f = filmOf(html, 'p1');
  assert.equal(f.sheets.length, 1);
  assert.match(f.sheets[0], /p1i3-v900/);
  assert.equal(f.pieces.length, 1, 'neither the board nor the sheet is a piece');
  assert.match(f.pieces[0], /p1i2-v900/);
});

test('mockups join the end of the film, each marked as a mockup', () => {
  const p1 = item(1, { category: 'logo', mockups: [{ alt: { en: 'Mockup: the mark on a tote bag', fa: 'ماکت: نشان روی کیف پارچه‌ای' }, w: 1200, h: 1500, view: [{ w: 1200, h: 1500, src: 'media/p1-mock1-v1200.webp' }] }] });
  for (const lang of ['en', 'fa']) {
    const t = lang === 'fa' ? fa : en;
    const f = filmOf(page(lang, [p1]), 'p1');
    assert.equal(f.pieces.length, 2);
    assert.match(f.pieces[1], /data-mock="1"/);
    assert.match(f.pieces[1], /p1-mock1-v1200/);
    assert.ok(!/data-mock/.test(f.pieces[0]));
    assert.ok(page(lang, [p1]).includes(`>${t.filmMockup}<`), `${lang}: the chip text is on the page`);
  }
});

test('the home page carries one hidden tip for fingers, to tap a dot again to open it, with a button to close it', () => {
  for (const lang of ['en', 'fa']) {
    const t = lang === 'fa' ? fa : en;
    const html = page(lang, [item(1), item(2)]);
    const tips = html.match(/<div class="n3-taptip"[^>]*>[\s\S]*?<\/div>/g) || [];
    assert.equal(tips.length, 1, lang);
    assert.match(tips[0], /^<div class="n3-taptip" data-n3="hint" role="status" hidden>/, lang);
    assert.ok(tips[0].includes(t.tapAgain), lang);
    assert.match(tips[0], new RegExp(`<button type="button" class="n3-taptipx" data-n3="hintx" aria-label="${t.tapAgainClose}"`), lang);
  }
  assert.equal(en.tapAgain, 'Tap again to open');
  assert.equal(fa.tapAgain, 'برای باز کردن، دوباره بزنید');
});