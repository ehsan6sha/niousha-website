// Reads a post caption written in the agreed format into bilingual project text.
//
//   *تیتر: ...            Farsi block first, no header
//   *توضیحات: ...
//
//   **English**            marker (##English## is accepted too)
//   *Title: ...
//   *Description: ...
//
//   #portfolio #poster #chip_one #chip_two
//
// The parser is forgiving on purpose: a slip in a caption should never drop a post.

const ZERO_WIDTH = /[​‍⁠﻿]/g; // keeps ZWNJ (u200c), which Persian needs
const ARABIC_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const LATIN = /[A-Za-z]/;
const HASHTAG = /#([\p{L}\p{N}_‌]+)/gu;
const MARKER = /^[\s#*＊\-–—=_~·•|:>]*(english|انگلیسی)[\s#*＊\-–—=_~·•|:<]*$/iu;
const FIELD = /^\s*[*＊]+\s*([^:：*＊\n]{1,40}?)\s*[*＊]*\s*[:：]\s*[*＊]*\s*(.*)$/u;
const MAX_CHIPS = 6;

const TITLE_KEYS = ['title', 'تیتر', 'عنوان'];
const DESC_KEYS = ['description', 'desc', 'توضیحات', 'توضیح', 'شرح'];

/** Arabic letter forms that Persian keyboards and phones mix in freely. */
function persianLetters(s) {
  return s.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
}

function keyForm(s) {
  return persianLetters(String(s).toLowerCase()).replace(/[\s_\-‌]/g, '');
}

function editDistance(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = keep;
    }
  }
  return prev[b.length];
}

function fieldKind(rawKey) {
  const k = keyForm(rawKey);
  if (TITLE_KEYS.includes(k)) return 'title';
  if (DESC_KEYS.includes(k)) return 'description';
  // Small typos: "tile", "titel", "descripiton", "discription", "توضیحت".
  if (k.length >= 4 && editDistance(k, 'title') <= 1) return 'title';
  if (k.length >= 8 && editDistance(k, 'description') <= 3) return 'description';
  if (k.length >= 6 && editDistance(k, 'توضیحات') <= 1) return 'description';
  return 'detail';
}

function scriptOf(s) {
  let fa = 0;
  let en = 0;
  for (const ch of s) {
    if (ARABIC_SCRIPT.test(ch)) fa++;
    else if (LATIN.test(ch)) en++;
  }
  return fa > en ? 'fa' : 'en';
}

function isHashtagOnly(line) {
  return /#/.test(line) && line.replace(HASHTAG, '').replace(/[\s.,،؛;|·•\-]/g, '') === '';
}

function tidy(lines) {
  const out = lines.map((l) => l.replace(HASHTAG, '$1').replace(/[ \t]+$/g, ''));
  while (out.length && out[0].trim() === '') out.shift();
  while (out.length && out[out.length - 1].trim() === '') out.pop();
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Splits lines into `*Key: value` fields plus any loose text that came before them. */
function readFields(lines) {
  const fields = [];
  const loose = [];
  let current = null;
  for (const line of lines) {
    if (isHashtagOnly(line)) continue;
    const m = FIELD.exec(line);
    if (m) {
      current = { key: m[1].trim(), kind: fieldKind(m[1]), script: scriptOf(m[1]), lines: [m[2]] };
      fields.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      loose.push(line);
    }
  }
  return { fields, loose };
}

function buildBlock(fields, looseLines) {
  const block = { title: '', description: '', details: [] };
  for (const f of fields) {
    const value = tidy(f.lines);
    if (f.kind === 'title' && !block.title) block.title = value.split('\n')[0].trim();
    else if (f.kind === 'description' && !block.description) block.description = value;
    else if (f.kind === 'detail' && value) block.details.push({ key: f.key, value });
  }
  const loose = tidy(looseLines).split('\n');
  if (!block.title && loose[0] && loose[0].trim()) block.title = loose.shift().trim();
  if (!block.description) {
    const rest = tidy(loose);
    if (rest && !(fields.length && block.title === '')) block.description = rest;
  }
  return block;
}

const isEmpty = (b) => !b.title && !b.description && b.details.length === 0;
const copyBlock = (b) => ({ title: b.title, description: b.description, details: b.details.map((d) => ({ ...d })) });

function chipLabel(tag) {
  const label = tag.replace(/_+/g, ' ').replace(/‌+$/g, '').trim();
  if (/[A-Z]/.test(label) || !/^[a-z]/.test(label)) return label;
  return label[0].toUpperCase() + label.slice(1);
}

/**
 * @param {string} caption
 * @param {{categories?: Array<{key:string,tags:string[]}>, portfolioTags?: string[], topTags?: string[]}} [options]
 */
export function parseCaption(caption, options = {}) {
  const categories = options.categories || [];
  const portfolioTags = (options.portfolioTags || ['portfolio']).map(keyForm);
  const topTags = (options.topTags || ['topportfolio']).map(keyForm);

  const text = String(caption ?? '').replace(/\r\n?/g, '\n').replace(ZERO_WIDTH, '');
  const lines = text.split('\n');
  const markerAt = lines.findIndex((l) => MARKER.test(l) && /[^\sA-Za-z؀-ۿ]/.test(l));

  // Hashtags are read from everything except the marker line (##English## is not a tag).
  const hashtags = [];
  lines.forEach((line, i) => {
    if (i === markerAt) return;
    for (const m of line.matchAll(HASHTAG)) hashtags.push(m[1]);
  });

  let fa;
  let en;
  let fieldCount = 0;
  if (markerAt >= 0) {
    const a = readFields(lines.slice(0, markerAt));
    const b = readFields(lines.slice(markerAt + 1));
    fieldCount = a.fields.length + b.fields.length;
    fa = buildBlock(a.fields, a.loose);
    en = buildBlock(b.fields, b.loose);
  } else {
    // No marker: sort fields by the script of their name, loose text by its own script.
    const all = readFields(lines);
    fieldCount = all.fields.length;
    const looseScript = scriptOf(all.loose.join(' '));
    fa = buildBlock(all.fields.filter((f) => f.script === 'fa'), looseScript === 'fa' ? all.loose : []);
    en = buildBlock(all.fields.filter((f) => f.script === 'en'), looseScript === 'en' ? all.loose : []);
  }

  const fallback = { fa: false, en: false };
  if (isEmpty(en) && !isEmpty(fa)) { en = copyBlock(fa); fallback.en = true; }
  else if (isEmpty(fa) && !isEmpty(en)) { fa = copyBlock(en); fallback.fa = true; }

  const forms = hashtags.map(keyForm);
  const isTop = forms.some((t) => topTags.includes(t));
  const isPortfolio = isTop || forms.some((t) => portfolioTags.includes(t));

  let category = null;
  let categoryForm = null;
  for (const form of forms) {
    const hit = categories.find((c) => c.tags.some((t) => keyForm(t) === form));
    if (hit) { category = hit.key; categoryForm = form; break; }
  }

  const chips = [];
  const unknownTags = [];
  const seen = new Set();
  hashtags.forEach((tag, i) => {
    const form = forms[i];
    if (portfolioTags.includes(form) || topTags.includes(form) || form === categoryForm) return;
    if (seen.has(form)) return;
    seen.add(form);
    unknownTags.push(persianLetters(tag.toLowerCase()));
    if (chips.length < MAX_CHIPS) chips.push(chipLabel(tag));
  });

  return { fa, en, category, chips, unknownTags, hashtags, isPortfolio, isTop, formatOk: fieldCount > 0, fallback };
}
