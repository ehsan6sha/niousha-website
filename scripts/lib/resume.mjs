// Reads the resume PDF into data/resume.json.
//
// The designer's resume keeps one layout: a sidebar on the left (name, contact, skills, tools,
// language) and sections on the right under capital-letter headings (PROFILE, EXPERIENCE,
// EDUCATION, CORE SKILLS and an AI workflow box). The parser finds those headings and reads what
// sits under each one. It needs a PDF with real text; a picture-only PDF has nothing to read.
//
// Whatever goes wrong, the last good data stays in place: see refreshResume at the bottom.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const HEADINGS = [
  ['profile', /^(PROFILE|SUMMARY|ABOUT( ME)?)$/],
  ['workflow', /WORKFLOW$/],
  ['experience', /^(WORK )?EXPERIENCE$/],
  ['education', /^EDUCATION$/],
  ['coreSkills', /^CORE SKILLS$/],
  ['contact', /^CONTACT$/],
  ['skills', /^SKILLS( OVERVIEW)?$/],
  ['tools', /TOOLS$/],
  ['languages', /^LANGUAGES?$/],
];
const SIDEBAR_KEYS = new Set(['contact', 'skills', 'tools', 'languages']);
const ACRONYMS = new Set(['AI', 'UI', 'UX', '3D', 'PDF', 'HR', 'IT', 'CV']);
const BULLET = /^[•●▪◦‣·∙*]\s*|^[-–]\s+/;
const DATE_START = /^(\d{4})[./-](\d{1,2})\s*[–—-]?$/;
const DATE_RANGE = /^(\d{4})[./-](\d{1,2})\s*[–—-]\s*(?:(\d{4})[./-](\d{1,2})|(present|now|current))$/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /\+?\d[\d\s().-]{6,}\d/;

const clean = (s) => String(s).replace(/\s+/g, ' ').trim();
const ym = (y, m) => `${y}.${String(m).padStart(2, '0')}`;

function titleCase(text) {
  return clean(text).split(' ').map((word) => word.split('-').map((part) => {
    if (ACRONYMS.has(part.toUpperCase())) return part.toUpperCase();
    if (!/[A-Za-z]/.test(part)) return part;
    return part[0].toUpperCase() + part.slice(1).toLowerCase();
  }).join('-')).join(' ');
}

/** Joins the lines of a paragraph; a word hyphenated at a line end is put back together. */
function joinLines(lines) {
  let out = '';
  for (const line of lines.map(clean).filter(Boolean)) {
    if (!out) out = line;
    else if (/[A-Za-z]-$/.test(out) && /^[a-z]/.test(line)) out += line;
    else out += ' ' + line;
  }
  return out;
}

// ---- 1. text out of the PDF ------------------------------------------------------------------

/**
 * @param {Uint8Array|Buffer} bytes
 * @returns {Promise<{items: Array<{x:number,y:number,w:number,h:number,str:string}>, pageW:number, pageH:number}>}
 *          positions in PDF points, y measured from the top of the first page
 */
export async function extractItems(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false, verbosity: 0 });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = [];
    for (const it of content.items) {
      if (!it.str || !it.str.trim()) continue;
      const h = it.height || Math.abs(it.transform[3]) || 8;
      items.push({ x: it.transform[4], y: viewport.height - it.transform[5], w: it.width || 0, h, str: it.str });
    }
    return { items, pageW: viewport.width, pageH: viewport.height };
  } finally {
    await task.destroy();
  }
}

// ---- 2. positioned text into lines and runs ------------------------------------------------

/** Groups text into lines, and each line into runs separated by a clear horizontal gap. */
function toRuns(items) {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const it of sorted) {
    // Tolerance follows the smaller text: a large name in the sidebar must not swallow
    // two lines of small text that happen to sit beside it.
    const line = lines.find((l) => Math.abs(l.y - it.y) <= Math.min(l.h, it.h) * 0.45);
    if (line) { line.items.push(it); line.h = Math.min(line.h, it.h); }
    else lines.push({ y: it.y, h: it.h, items: [it] });
  }
  const runs = [];
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    let run = null;
    for (const it of line.items) {
      const gap = run ? it.x - (run.x + run.w) : 0;
      // Join pieces that follow each other closely; a piece that starts well inside the
      // previous one is other text, not its continuation.
      if (run && gap < 1.5 * Math.max(run.h, it.h) && gap > -0.6 * Math.min(run.h, it.h)) {
        run.text += (gap > 0.2 * it.h && !/\s$/.test(run.text) ? ' ' : '') + it.str;
        run.w = it.x + it.w - run.x;
        run.h = Math.max(run.h, it.h);
      } else {
        run = { x: it.x, y: line.y, w: it.w, h: it.h, text: it.str };
        runs.push(run);
      }
    }
  }
  for (const r of runs) r.text = clean(r.text);
  return runs.filter((r) => r.text);
}

const headingKey = (text) => {
  if (/[a-z]/.test(text)) return null; // headings are set in capitals
  const hit = HEADINGS.find(([, re]) => re.test(clean(text)));
  return hit ? hit[0] : null;
};

/** Groups runs into lines again (after they have been assigned to a section). */
function byLine(runs) {
  const lines = [];
  for (const r of [...runs].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.find((l) => Math.abs(l.y - r.y) <= Math.min(l.h, r.h) * 0.45);
    if (line) { line.runs.push(r); line.h = Math.min(line.h, r.h); }
    else lines.push({ y: r.y, h: r.h, runs: [r] });
  }
  for (const l of lines) l.runs.sort((a, b) => a.x - b.x);
  return lines;
}

/** Reads a list where each entry starts with a bullet and may wrap onto further lines. */
function readBullets(texts) {
  const marked = texts.some((t) => BULLET.test(t));
  const out = [];
  let pending = false;
  for (const raw of texts) {
    if (/^[•●▪◦‣·∙*–-]$/.test(raw)) { pending = true; continue; } // a bullet that arrived on its own
    const isBullet = BULLET.test(raw);
    const text = clean(raw.replace(BULLET, ''));
    if (!text) continue;
    const previous = out[out.length - 1];
    // Without bullet characters (bullets drawn as shapes) a new point starts after a full stop.
    const starts = pending || isBullet || !previous || (!marked && /[.!?]$/.test(previous));
    if (starts) out.push(text); else out[out.length - 1] = joinLines([previous, text]);
    pending = false;
  }
  return out;
}

// ---- 3. the layout into a resume --------------------------------------------------------------

/**
 * @param {{items: Array<{x:number,y:number,w:number,h:number,str:string}>, pageW:number, pageH:number}} extracted
 */
export function parseResumeItems({ items, pageW }) {
  const runs = toRuns(items);
  const headings = [];
  for (const r of runs) {
    const key = headingKey(r.text);
    if (key && !headings.some((h) => h.key === key)) { r.heading = key; headings.push({ key, x: r.x, y: r.y, h: r.h, text: r.text }); }
  }
  const sideHeads = headings.filter((h) => SIDEBAR_KEYS.has(h.key));
  const mainHeads = headings.filter((h) => !SIDEBAR_KEYS.has(h.key));

  // Where the sidebar ends: a little left of the leftmost thing in the main column
  // (a main heading, or the date column that hangs to its left).
  let boundary = 0;
  if (sideHeads.length && mainHeads.length) {
    const sideX = Math.max(...sideHeads.map((h) => h.x));
    const mainXs = mainHeads.map((h) => h.x).filter((x) => x > sideX + 0.1 * pageW);
    const dateXs = runs.filter((r) => (DATE_START.test(r.text) || DATE_RANGE.test(r.text)) && r.x > sideX + 0.1 * pageW).map((r) => r.x);
    if (mainXs.length) boundary = Math.min(...mainXs, ...dateXs) - 0.02 * pageW;
  }
  const body = runs.filter((r) => !r.heading);
  const side = body.filter((r) => r.x < boundary);
  const main = body.filter((r) => r.x >= boundary);

  // -- sidebar ---------------------------------------------------------------------------------
  const sideSorted = [...sideHeads].sort((a, b) => a.y - b.y);
  const sideSection = (key) => {
    const at = sideSorted.findIndex((h) => h.key === key);
    if (at < 0) return [];
    const top = sideSorted[at].y;
    const bottom = at + 1 < sideSorted.length ? sideSorted[at + 1].y : Infinity;
    return side.filter((r) => r.y > top && r.y < bottom);
  };
  // Name block: everything above the first sidebar heading (or, with no sidebar, the largest text).
  const nameZone = sideSorted.length ? side.filter((r) => r.y < sideSorted[0].y) : body;
  const biggest = Math.max(0, ...nameZone.map((r) => r.h));
  const nameRuns = nameZone.filter((r) => r.h >= biggest * 0.85).sort((a, b) => a.y - b.y || a.x - b.x);
  const afterName = sideSorted.length ? nameZone.filter((r) => r.h < biggest * 0.85).sort((a, b) => a.y - b.y) : [];
  const name = titleCase(nameRuns.map((r) => r.text).join(' '));
  const title = afterName[0] ? titleCase(afterName[0].text) : '';
  const tagline = afterName[1] ? afterName[1].text : '';

  const contact = {};
  for (const r of byLine(sideSection('contact')).flatMap((l) => l.runs)) {
    if (!contact.email && EMAIL.test(r.text)) contact.email = EMAIL.exec(r.text)[0];
    else if (!contact.phone && PHONE.test(r.text)) contact.phone = clean(PHONE.exec(r.text)[0]);
    else if (!contact.location) contact.location = r.text;
  }
  const skills = byLine(sideSection('skills')).map((l) => ({ name: clean(l.runs[0].text.replace(BULLET, '')) })).filter((s) => s.name);
  const tools = byLine(sideSection('tools')).map((l) => clean(l.runs.map((r) => r.text).join(' ').replace(BULLET, ''))).filter(Boolean);
  const languages = byLine(sideSection('languages')).map((l) => {
    const text = l.runs.map((r) => r.text);
    const inline = /^(.+?)\s*[(–—-]\s*([A-C][12]|native|fluent)\)?$/i.exec(text[0]);
    if (text.length === 1 && inline) return { name: clean(inline[1]), level: inline[2] };
    return { name: text[0], level: text.slice(1).join(' ') };
  }).filter((l) => l.name);

  // -- main column: each run belongs to the nearest heading above it that is not to its right ----
  const sections = Object.fromEntries(mainHeads.map((h) => [h.key, []]));
  for (const r of main) {
    let best = null;
    for (const h of mainHeads) {
      if (h.y >= r.y - 0.2 * r.h) continue; // heading must be above
      if (h.x - 0.06 * pageW > r.x) continue; // and not in a column to the right
      if (!best || h.y > best.y + 1.5 * h.h || (Math.abs(h.y - best.y) <= 1.5 * h.h && h.x > best.x)) best = h;
    }
    if (best) sections[best.key].push(r);
  }

  const profile = joinLines(byLine(sections.profile || []).map((l) => l.runs.map((r) => r.text).join(' ')));

  // Workflow box: short capital-letter labels in columns are the steps; sentences are the note.
  const flowHead = mainHeads.find((h) => h.key === 'workflow');
  const flowRuns = sections.workflow || [];
  const labels = flowRuns.filter((r) => !/[a-z]/.test(r.text) && r.text.length <= 48);
  const columns = [];
  for (const r of [...labels].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const centre = r.x + r.w / 2;
    const col = columns.find((c) => Math.abs(c.centre - centre) < Math.max(c.w, r.w) * 0.6);
    if (col) { col.parts.push(r.text); col.w = Math.max(col.w, r.w); }
    else columns.push({ centre, w: r.w, parts: [r.text] });
  }
  const workflow = {
    title: flowHead ? titleCase(flowHead.text) : '',
    steps: columns.sort((a, b) => a.centre - b.centre).map((c) => titleCase(c.parts.join(' '))),
    note: joinLines(byLine(flowRuns.filter((r) => !labels.includes(r))).map((l) => l.runs.map((r) => r.text).join(' '))),
  };

  // Experience: a line with a start date and a role opens a job; the end date follows below.
  const experience = [];
  let job = null;
  let jobTexts = [];
  const closeJob = () => { if (job) { job.bullets = readBullets(jobTexts); experience.push(job); } job = null; jobTexts = []; };
  for (const line of byLine(sections.experience || [])) {
    const dates = line.runs.filter((r) => DATE_START.test(r.text) || DATE_RANGE.test(r.text));
    const texts = line.runs.filter((r) => !dates.includes(r));
    for (const d of dates) {
      const range = DATE_RANGE.exec(d.text);
      const start = DATE_START.exec(d.text);
      if (range) {
        closeJob();
        job = { start: ym(range[1], range[2]), end: range[5] ? titleCase(range[5]) : ym(range[3], range[4]), role: '', org: '', bullets: [] };
      } else if (start && /[–—-]$/.test(d.text)) {
        closeJob();
        job = { start: ym(start[1], start[2]), end: '', role: '', org: '', bullets: [] };
      } else if (start && job && !job.end) {
        job.end = ym(start[1], start[2]);
      } else if (start) {
        closeJob();
        job = { start: ym(start[1], start[2]), end: '', role: '', org: '', bullets: [] };
      }
    }
    if (!job) continue;
    for (const r of texts) {
      const bulletish = BULLET.test(r.text) || /^[•●▪◦‣·∙*]$/.test(r.text);
      if (!job.role && !bulletish) job.role = r.text;
      else if (!job.org && !bulletish && jobTexts.length === 0) job.org = r.text;
      else jobTexts.push(r.text);
    }
  }
  closeJob();

  // Education: a date range opens an entry; the lines after it are degree, field and school.
  const education = [];
  let study = null;
  for (const line of byLine(sections.education || [])) {
    for (const r of line.runs) {
      const range = DATE_RANGE.exec(r.text);
      if (range) {
        study = { start: ym(range[1], range[2]), end: range[5] ? titleCase(range[5]) : ym(range[3], range[4]), lines: [] };
        education.push(study);
      } else if (study) study.lines.push(r.text);
    }
  }
  for (const s of education) {
    const [degree = '', second = '', ...rest] = s.lines;
    delete s.lines;
    s.degree = degree;
    if (rest.length) { s.field = second; s.school = rest.join(' '); } else { s.field = ''; s.school = second; }
  }

  // Core skills: down the first column, then the next.
  const skillRuns = [...(sections.coreSkills || [])].sort((a, b) => a.x - b.x);
  const skillCols = [];
  for (const r of skillRuns) {
    const col = skillCols.find((c) => r.x - c.x < 0.08 * pageW);
    if (col) col.runs.push(r); else skillCols.push({ x: r.x, runs: [r] });
  }
  const coreSkills = skillCols.flatMap((c) => {
    const texts = byLine(c.runs).map((l) => l.runs.map((r) => r.text).join(' '));
    // Skills are short phrases, not sentences: without bullet characters every line is one skill.
    return texts.some((t) => BULLET.test(t)) ? readBullets(texts) : texts.map(clean).filter(Boolean);
  });

  return { name, title, tagline, contact, profile, workflow, experience, education, skills, tools, languages, coreSkills };
}

// ---- 4. checks -----------------------------------------------------------------------------------

/** Returns a list of reasons the parsed resume cannot be trusted; empty means it is usable. */
export function validateResume(r) {
  const problems = [];
  if (!r || typeof r !== 'object') return ['nothing was read'];
  if (!r.name || r.name.length < 3) problems.push('no name found');
  if (!r.contact || !r.contact.email || !EMAIL.test(r.contact.email)) problems.push('no email address found');
  if (!r.profile || r.profile.length < 40) problems.push('no profile paragraph found');
  if (!Array.isArray(r.experience) || r.experience.length === 0) problems.push('no experience entries found');
  else if (r.experience.some((x) => !x.role || !x.start)) problems.push('an experience entry is missing its role or start date');
  if (!Array.isArray(r.education) || r.education.length === 0) problems.push('no education entries found');
  return problems;
}

/** Skill levels are drawn as dots in the PDF, not written as text, so they are carried over by name. */
export function mergeLevels(parsed, previous) {
  const known = new Map(((previous && previous.skills) || []).map((s) => [String(s.name).toLowerCase(), s.level]));
  return {
    ...parsed,
    skills: (parsed.skills || []).map((s) => {
      const level = known.get(String(s.name).toLowerCase());
      return level === undefined ? { name: s.name } : { name: s.name, level };
    }),
  };
}

// ---- 5. content/resume.pdf into data/resume.json ---------------------------------------------------

/**
 * @returns {Promise<{status: 'unchanged'|'no-text'|'invalid'|'updated', problems?: string[]}>}
 */
export async function refreshResume({ root, log = console.log }) {
  const dataFile = path.join(root, 'data', 'resume.json');
  const data = JSON.parse((await readFile(dataFile, 'utf8')).replace(/^\ufeff/, ''));
  const bytes = await readFile(path.join(root, 'content', 'resume.pdf'));
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (data.source && data.source.pdfSha256 === sha && data.source.parsedFromPdf) {
    log('Resume: the PDF has not changed since it was last read.');
    return { status: 'unchanged' };
  }
  let extracted;
  try { extracted = await extractItems(bytes); } catch (err) {
    log(`Resume: content/resume.pdf could not be opened as a PDF (${err.message}). Keeping the last good resume.`);
    return { status: 'invalid', problems: ['the file could not be opened as a PDF'] };
  }
  if (extracted.items.reduce((n, it) => n + it.str.trim().length, 0) < 40) {
    log('Resume: content/resume.pdf has no text in it (it is a picture). Keeping the last good resume. Export the resume with live text to have it read automatically.');
    return { status: 'no-text' };
  }
  let parsed;
  let problems;
  try { parsed = parseResumeItems(extracted); problems = validateResume(parsed); } catch (err) { problems = ['the layout could not be read: ' + err.message]; }
  if (problems.length) {
    log('Resume: the PDF was read but did not look right, so the last good resume is kept:');
    for (const p of problems) log('  - ' + p);
    return { status: 'invalid', problems };
  }
  data.en = mergeLevels(parsed, data.en);
  data.source = { note: 'English text read automatically from content/resume.pdf. Skill levels are kept from the previous version by skill name.', parsedFromPdf: true, pdfSha256: sha };
  await writeFile(dataFile, JSON.stringify(data, null, 2) + '\n');
  log(`Resume: updated from the PDF (${parsed.experience.length} jobs, ${parsed.education.length} education entries, ${parsed.coreSkills.length} core skills).`);
  return { status: 'updated' };
}
