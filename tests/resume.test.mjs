import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractItems, parseResumeItems, validateResume, mergeLevels, refreshResume } from '../scripts/lib/resume.mjs';

// Everything here reads frozen fixtures, never the live resume, so replacing the real
// resume PDF can never make these tests fail and block a deploy.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const expected = JSON.parse(await readFile(path.join(root, 'tests', 'fixtures', 'resume-expected.json'), 'utf8'));
const fixture = await readFile(path.join(root, 'tests', 'fixtures', 'resume-text.pdf'));
const pictureOnly = await readFile(path.join(root, 'tests', 'fixtures', 'resume-picture.pdf'));

/** A minimal one-page PDF with real text, for cases where the text is not a resume at all. */
function tinyPdf(lines) {
  const content = 'BT /F1 12 Tf 72 720 Td 14 TL ' + lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`).join(' ') + ' ET';
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

// ---- reading a real PDF laid out like the designer's -------------------------------------

const parsed = parseResumeItems(await extractItems(fixture));

test('the picture-only resume is recognised as having no text', async () => {
  assert.equal((await extractItems(pictureOnly)).items.length, 0);
});

test('name, title and tagline are read from the sidebar', () => {
  assert.equal(parsed.name, expected.name);
  assert.equal(parsed.title, expected.title);
  assert.equal(parsed.tagline, expected.tagline);
});

test('email, phone and location are read from the contact block', () => {
  assert.deepEqual(parsed.contact, expected.contact);
});

test('the profile paragraph is rejoined from its lines', () => {
  assert.equal(parsed.profile, expected.profile);
});

test('the five workflow steps are read in order, each from its two lines', () => {
  assert.deepEqual(parsed.workflow.steps, expected.workflow.steps);
});

test('the workflow heading and its note are read', () => {
  assert.equal(parsed.workflow.title, expected.workflow.title);
  assert.equal(parsed.workflow.note, expected.workflow.note);
});

test('every job is read with its dates, role and employer', () => {
  assert.deepEqual(parsed.experience.map(({ start, end, role, org }) => ({ start, end, role, org })), expected.experience.map(({ start, end, role, org }) => ({ start, end, role, org })));
});

test('bullet points are read whole, including ones that wrap onto a second line', () => {
  assert.deepEqual(parsed.experience.map((x) => x.bullets), expected.experience.map((x) => x.bullets));
});

test('education sits beside core skills and is still read separately', () => {
  assert.deepEqual(parsed.education, expected.education);
});

test('core skills are read down the first column, then the second', () => {
  assert.deepEqual(parsed.coreSkills, expected.coreSkills);
});

test('skill names, tools and languages are read from the sidebar', () => {
  assert.deepEqual(parsed.skills.map((s) => s.name), expected.skills.map((s) => s.name));
  assert.deepEqual(parsed.tools, expected.tools);
  assert.deepEqual(parsed.languages, expected.languages);
});

test('skill levels cannot be read from text, so none are invented', () => {
  assert.ok(parsed.skills.every((s) => s.level === undefined));
});

test('a resume read from the fixture passes validation', () => {
  assert.deepEqual(validateResume(parsed), []);
});

// ---- the parser on hand-made text positions -----------------------------------------------

/** Builds positioned text the way the PDF reader returns it: points on a 600 x 850 page. */
function layout(rows) {
  return { pageW: 600, pageH: 850, items: rows.map(([x, y, str, h = 9]) => ({ x, y, w: str.length * h * 0.5, h, str })) };
}
const BASE = [
  [30, 200, 'JANE', 26], [30, 232, 'DOE', 26], [30, 262, 'GRAPHIC DESIGNER', 10],
  [30, 300, 'CONTACT', 10], [30, 320, 'jane@example.com'], [30, 336, '+1 555 0100'], [30, 352, 'Lisbon, Portugal'],
  [240, 40, 'PROFILE', 11], [240, 60, 'A designer who cares about type and about people who read it.'],
];

test('a heading split into two pieces of text is still recognised', () => {
  const r = parseResumeItems(layout([
    ...BASE,
    [240, 100, 'AI-ASSISTED', 11], [312, 100, 'CREATIVE WORKFLOW', 11],
    [240, 125, 'IDEATION', 7], [400, 125, 'DELIVERY', 7],
    [240, 150, 'I check every output.'],
  ]));
  assert.equal(r.workflow.title, 'AI-Assisted Creative Workflow');
  assert.deepEqual(r.workflow.steps, ['Ideation', 'Delivery']);
  assert.equal(r.workflow.note, 'I check every output.');
});

test('bullets drawn as shapes, with no bullet character in the text, are split at full stops', () => {
  const r = parseResumeItems(layout([
    ...BASE,
    [240, 100, 'EXPERIENCE', 11],
    [210, 125, '2023.01 –', 8], [270, 125, 'Designer', 10],
    [210, 138, '2024.02', 8], [270, 138, 'Studio, Lisbon'],
    [280, 152, 'Designed posters for three'], [280, 164, 'festivals.'], [280, 176, 'Led a small team.'],
  ]));
  assert.deepEqual(r.experience[0].bullets, ['Designed posters for three festivals.', 'Led a small team.']);
});

test('a bullet character that arrives as its own piece of text still starts a bullet', () => {
  const r = parseResumeItems(layout([
    ...BASE,
    [240, 100, 'EXPERIENCE', 11],
    [210, 125, '2023.01 -', 8], [270, 125, 'Designer', 10],
    [210, 138, '2024.02', 8], [270, 138, 'Studio, Lisbon'],
    [272, 152, '•'], [300, 152, 'First thing'], [300, 164, 'continued here'],
    [272, 176, '•'], [300, 176, 'Second thing'],
  ]));
  assert.deepEqual(r.experience[0].bullets, ['First thing continued here', 'Second thing']);
  assert.equal(r.experience[0].start, '2023.01');
  assert.equal(r.experience[0].end, '2024.02');
});

test('a word broken with a hyphen at the end of a line is joined back together', () => {
  const r = parseResumeItems(layout([
    [30, 200, 'JANE DOE', 26], [30, 300, 'CONTACT', 10], [30, 320, 'jane@example.com'],
    [240, 40, 'PROFILE', 11], [240, 60, 'A detail-'], [240, 72, 'oriented designer who cares about readers.'],
  ]));
  assert.equal(r.profile, 'A detail-oriented designer who cares about readers.');
});

test('validation reports a resume with no email and no jobs', () => {
  const problems = validateResume({ name: 'Jane', contact: {}, profile: 'x'.repeat(60), experience: [], education: [] });
  assert.ok(problems.some((p) => /email/i.test(p)));
  assert.ok(problems.some((p) => /experience/i.test(p)));
});

test('skill levels set earlier are kept for skills with the same name', () => {
  const merged = mergeLevels({ skills: [{ name: 'Adobe Photoshop' }, { name: 'Figma' }] }, { skills: [{ name: 'adobe photoshop', level: 4 }] });
  assert.deepEqual(merged.skills, [{ name: 'Adobe Photoshop', level: 4 }, { name: 'Figma' }]);
});

// ---- refreshing data/resume.json from content/resume.pdf ------------------------------------

async function project(pdfBytes) {
  const dir = await mkdtemp(path.join(tmpdir(), 'nf-resume-'));
  await mkdir(path.join(dir, 'content'), { recursive: true });
  await mkdir(path.join(dir, 'data'), { recursive: true });
  await writeFile(path.join(dir, 'content', 'resume.pdf'), pdfBytes);
  await writeFile(path.join(dir, 'data', 'resume.json'), JSON.stringify({ version: 1, source: { parsedFromPdf: false, pdfSha256: '' }, en: expected }, null, 2) + '\n');
  return dir;
}
const quiet = { log() {} };

test('a picture-only PDF leaves the resume data exactly as it was', async (t) => {
  const dir = await project(pictureOnly);
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = await readFile(path.join(dir, 'data', 'resume.json'), 'utf8');
  const out = await refreshResume({ root: dir, ...quiet });
  assert.equal(out.status, 'no-text');
  assert.equal(await readFile(path.join(dir, 'data', 'resume.json'), 'utf8'), before);
});

test('a text PDF updates the resume data and records that it came from the PDF', async (t) => {
  const dir = await project(fixture);
  t.after(() => rm(dir, { recursive: true, force: true }));
  const out = await refreshResume({ root: dir, ...quiet });
  const data = JSON.parse(await readFile(path.join(dir, 'data', 'resume.json'), 'utf8'));
  assert.equal(out.status, 'updated');
  assert.equal(data.source.parsedFromPdf, true);
  assert.equal(data.en.experience.length, expected.experience.length);
});

test('skill levels survive an update from the PDF', async (t) => {
  const dir = await project(fixture);
  t.after(() => rm(dir, { recursive: true, force: true }));
  await refreshResume({ root: dir, ...quiet });
  const data = JSON.parse(await readFile(path.join(dir, 'data', 'resume.json'), 'utf8'));
  assert.deepEqual(data.en.skills, expected.skills);
});

test('the same PDF a second time changes nothing', async (t) => {
  const dir = await project(fixture);
  t.after(() => rm(dir, { recursive: true, force: true }));
  await refreshResume({ root: dir, ...quiet });
  const before = await readFile(path.join(dir, 'data', 'resume.json'), 'utf8');
  const out = await refreshResume({ root: dir, ...quiet });
  assert.equal(out.status, 'unchanged');
  assert.equal(await readFile(path.join(dir, 'data', 'resume.json'), 'utf8'), before);
});

test('a PDF with text that is not a resume is refused and the last good data stays', async (t) => {
  const dir = await project(tinyPdf(['Meeting notes', 'Buy more paper', 'Call the printer on Monday']));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = await readFile(path.join(dir, 'data', 'resume.json'), 'utf8');
  const out = await refreshResume({ root: dir, ...quiet });
  assert.equal(out.status, 'invalid');
  assert.ok(out.problems.length > 0);
  assert.equal(await readFile(path.join(dir, 'data', 'resume.json'), 'utf8'), before);
});

test('a file that is not a PDF at all is refused and the last good data stays', async (t) => {
  const dir = await project(Buffer.from('this is not a pdf'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const before = await readFile(path.join(dir, 'data', 'resume.json'), 'utf8');
  const out = await refreshResume({ root: dir, ...quiet });
  assert.equal(out.status, 'invalid');
  assert.equal(await readFile(path.join(dir, 'data', 'resume.json'), 'utf8'), before);
});
