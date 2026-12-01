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

// Invisible characters removed before anything else: zero-width space and joiner, word joiner,
// byte-order mark, and the marks that force or override text direction. ZWNJ (u200c) is kept,
// because Persian spelling needs it.
const INVISIBLE = /[\u200b\u200d\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
const ARABIC_SCRIPT = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/;
const LATIN = /[A-Za-z]/;
const HASHTAG = /#([\p{L}\p{N}\p{M}_\u200c]+)/gu;
const WORD_CHAR = /[\p{L}\p{N}\p{M}_&\/]/u; // a # straight after one of these is not a hashtag
const BARE_TAG = /^\s*#[^\s#*]+\s*$/u; // "#english" alone on a line is a hashtag, not the marker
const MARKER = /^[\s#*＊\-–—=_~·•|:>]*(english|انگلیسی)[\s#*＊\-–—=_~·•|:<]*$/iu;
// One character class between the name and the colon, so a long run of spaces cannot make the
// pattern try the same split over and over.
const FIELD = /^\s*[*＊]+\s*([^:：*＊\n]{1,40}?)[\s*＊]*[:：][\s*＊]*(.*)$/u;
const MAX_CHIPS = 6;

const TITLE_KEYS = ['title', 'تیتر', 'عنوان'];
const DESC_KEYS = ['description', 'desc', 'توضیحات', 'توضیح', 'شرح'];

/** Arabic letter forms that Persian keyboards and phones mix in freely. */
function persianLetters(s) {
  return s.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
}

function keyForm(s) {
  return persianLetters(String(s).toLowerCase()).replace(/[\s_\-\u200c]/g, '');
}

/** How many slips apart two words are: a missing, extra or wrong letter, or two letters swapped, each count one. */
function slips(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function fieldKind(rawKey) {
  const k = keyForm(rawKey);
  if (TITLE_KEYS.includes(k)) return 'title';
  if (DESC_KEYS.includes(k)) return 'description';
  // One slip is forgiven: "tile", "titel", "descripiton", "discription", "توضیحت".
  // More than one is a different word ("inscription", "descriptive") and stays a detail row.
  if (k.length >= 4 && slips(k, 'title') <= 1) return 'title';
  if (k.length >= 8 && slips(k, 'description') <= 1) return 'description';
  if (k.length >= 6 && slips(k, 'توضیحات') <= 1) return 'description';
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

/**
 * The hashtags in a line, as { tag, at, end }. A # counts only at the start of a word (or straight
 * after another hashtag, as in "#one#two"), and the tag needs at least one letter. So the # in a web
 * address, in "No. #1" or in "C#" is left alone.
 */
function scanHashtags(line) {
  const found = [];
  let chainEnd = -1;
  for (const m of line.matchAll(HASHTAG)) {
    const before = m.index > 0 ? line[m.index - 1] : '';
    const startsWord = !before || !WORD_CHAR.test(before);
    if (!(startsWord || m.index === chainEnd)) continue;
    if (!/\p{L}/u.test(m[1])) continue;
    found.push({ tag: m[1], at: m.index, end: m.index + m[0].length });
    chainEnd = m.index + m[0].length;
  }
  return found;
}

/** Rewrites each hashtag in a line with what `swap` returns for it. */
function replaceHashtags(line, swap) {
  let out = '';
  let from = 0;
  for (const h of scanHashtags(line)) { out += line.slice(from, h.at) + swap(h.tag); from = h.end; }
  return out + line.slice(from);
}

function isHashtagOnly(line) {
  return scanHashtags(line).length > 0 && replaceHashtags(line, () => '').replace(/[\s.,،؛;|·•\-]/g, '') === '';
}

function tidy(lines) {
  const out = lines.map((l) => replaceHashtags(l, (tag) => tag).replace(/[ \t]+$/g, ''));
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
    if (rest) block.description = rest;
  }
  return block;
}

const isEmpty = (b) => !b.title && !b.description && b.details.length === 0;
const copyBlock = (b) => ({ title: b.title, description: b.description, details: b.details.map((d) => ({ ...d })) });

function chipLabel(tag) {
  const label = persianLetters(tag).replace(/_+/g, ' ').replace(/\u200c+$/g, '').trim();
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

  const text = String(caption ?? '').replace(/\r\n?/g, '\n').replace(INVISIBLE, '');
  const lines = text.split('\n');
  const markerAt = lines.findIndex((l) => MARKER.test(l) && !BARE_TAG.test(l) &&/[^\sA-Za-z\u0600-\u06ff]/.test(l));

  // Hashtags are read from everything except the marker line (##English## is not a tag).
  const hashtags = [];
  lines.forEach((line, i) => {
    if (i === markerAt) return;
    for (const h of scanHashtags(line)) hashtags.push(h.tag);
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
    const label = chipLabel(tag);
    if (!form || !label || seen.has(form)) return; // "#_" and the like leave nothing to show
    seen.add(form);
    unknownTags.push(persianLetters(tag.toLowerCase()));
    if (chips.length < MAX_CHIPS) chips.push(label);
  });

  return { fa, en, category, chips, unknownTags, hashtags, isPortfolio, isTop, formatOk: fieldCount > 0, fallback };
}
