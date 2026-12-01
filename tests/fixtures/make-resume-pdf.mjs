// Regenerates tests/fixtures/resume-text.pdf: a resume with real text, laid out like the
// designer's picture-only PDF (dark sidebar on the left, sections on the right). It exists so the
// resume parser can be tested against a real PDF until the designer's own text export arrives.
//   node tests/fixtures/make-resume-pdf.mjs
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const r = JSON.parse(await readFile(path.join(here, '..', '..', 'data', 'resume.json'), 'utf8')).en;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const up = (s) => esc(String(s).toUpperCase());
const [first, ...rest] = r.name.split(' ');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:8.6pt;color:#1a1d2b;line-height:1.35}
.page{position:relative;width:210mm;height:297mm;overflow:hidden;background:#f7f7f5}
.side{position:absolute;left:0;top:0;bottom:0;width:32.3%;background:#0e2233;color:#fff;padding:92mm 9mm 0 9.6mm}
.main{position:absolute;left:34.8%;right:3.2%;top:6mm;font-size:8.2pt}
h1{margin:0;font-size:27pt;line-height:1.05;letter-spacing:.04em}
h1 span{display:block}
.role{margin:5mm 0 0;font-size:10.5pt;letter-spacing:.04em}
.tag{margin:1mm 0 0;font-size:8pt;font-style:italic}
h2{margin:9mm 0 3mm;font-size:10pt;letter-spacing:.03em;color:#4fb3a9}
.main h2{margin:4mm 0 2.2mm 9.6mm;font-size:11.5pt;color:#1a1d2b}
.line{display:flex;justify-content:space-between;margin:2.6mm 0}
.dots i{display:inline-block;width:2.4mm;height:2.4mm;border-radius:50%;background:#4fb3a9;margin-left:1.2mm}
.tools p{margin:2.6mm 0 0 6mm}
.profile{margin:0 0 0 9.6mm;max-width:118mm}
.flow{margin:3mm 0 0;background:#e3f1ee;border-radius:3mm;padding:4mm 4mm 3mm}
.flow h2{margin:0 0 4mm 7mm;font-size:10.5pt}
.steps{display:grid;grid-template-columns:repeat(5,1fr);text-align:center;font-size:6.6pt;font-weight:bold}
.steps span{display:block}
.note{margin:4mm 0 0}
.job{position:relative;margin:0 0 2.6mm;padding-left:19mm}
.when{position:absolute;left:0;top:0;color:#2f8f86;font-size:8pt}
.when span{display:block}
.jrole{margin:0;color:#2f8f86;font-weight:bold;font-size:9.4pt}
.org{margin:.6mm 0 1mm;font-weight:bold;font-size:8.2pt}
.b{position:relative;margin:0;padding-left:3.6mm;font-size:8pt}
.b i{position:absolute;left:0;top:0;font-style:normal}
.two{display:grid;grid-template-columns:50mm 1fr;gap:6mm}
.edu p{margin:0}
.edu .d{color:#2f8f86;margin-top:2.4mm}
.edu .f{font-weight:bold}
.edu .s{font-size:7.2pt}
.core{display:grid;grid-template-columns:1fr 1fr;gap:0 4mm;font-size:8pt}
.core p{position:relative;margin:.5mm 0;padding-left:3.6mm}
.core i{position:absolute;left:0;top:0;font-style:normal}
</style></head><body><div class="page">
<div class="side">
<h1><span>${up(first)}</span><span>${up(rest.join(' '))}</span></h1>
<p class="role">${up(r.title)}</p>
<p class="tag">${esc(r.tagline)}</p>
<h2>CONTACT</h2>
<div class="line"><span>${esc(r.contact.email)}</span></div>
<div class="line"><span>${esc(r.contact.phone)}</span></div>
<div class="line"><span>${esc(r.contact.location)}</span></div>
<h2>SKILLS OVERVIEW</h2>
${r.skills.map((s) => `<div class="line"><span>${esc(s.name)}</span><span class="dots"><i></i><i></i><i></i><i></i><i></i></span></div>`).join('')}
<h2>AI &amp; CREATIVE TOOLS</h2>
<div class="tools">${r.tools.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
<h2>LANGUAGE</h2>
${r.languages.map((l) => `<div class="line"><span>${esc(l.name)}</span><span>${esc(l.level)}</span></div>`).join('')}
</div>
<div class="main">
<h2 style="margin-top:0">PROFILE</h2>
<p class="profile">${esc(r.profile)}</p>
<div class="flow">
<h2>${up(r.workflow.title)}</h2>
<div class="steps">${r.workflow.steps.map((s) => { const w = s.toUpperCase().split(' '); const cut = Math.ceil(w.length / 2); return `<div><span>${esc(w.slice(0, cut).join(' '))}</span><span>${esc(w.slice(cut).join(' '))}</span></div>`; }).join('')}</div>
<p class="note">${esc(r.workflow.note)}</p>
</div>
<h2>EXPERIENCE</h2>
${r.experience.map((x) => `<div class="job"><div class="when"><span>${esc(x.start)} –</span><span>${esc(x.end)}</span></div><p class="jrole">${esc(x.role)}</p><p class="org">${esc(x.org)}</p>${x.bullets.map((b) => `<p class="b"><i>•</i>${esc(b)}</p>`).join('')}</div>`).join('')}
<div class="two">
<div class="edu"><h2 style="margin-left:0">EDUCATION</h2>${r.education.map((x) => `<p class="d">${esc(x.start)} – ${esc(x.end)}</p><p>${esc(x.degree)}</p><p class="f">${esc(x.field)}</p><p class="s">${esc(x.school)}</p>`).join('')}</div>
<div><h2 style="margin-left:0">CORE SKILLS</h2><div class="core"><div>${r.coreSkills.slice(0, 8).map((s) => `<p><i>•</i>${esc(s)}</p>`).join('')}</div><div>${r.coreSkills.slice(8).map((s) => `<p><i>•</i>${esc(s)}</p>`).join('')}</div></div></div>
</div>
</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html);
await page.pdf({ path: path.join(here, 'resume-text.pdf'), format: 'A4', printBackground: true });
await browser.close();
console.log('wrote tests/fixtures/resume-text.pdf');
