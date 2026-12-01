// Command line entry: reads content/resume.pdf into data/resume.json when it can.
// It never fails the build: if the PDF is a picture or does not look right, the last good
// resume stays in place and the reason is printed (and shown on the GitHub Actions run page).
import { appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { refreshResume } from './lib/resume.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const result = await refreshResume({ root });
if (process.env.GITHUB_STEP_SUMMARY) {
  const text = {
    updated: 'The resume section was rebuilt from the new PDF.',
    unchanged: 'The resume PDF has not changed.',
    'no-text': '**The resume PDF is a picture with no text, so it could not be read.** The site keeps the previous resume text. Export the resume with live text to have it read automatically.',
    invalid: '**The resume PDF was read but did not look right, so the previous resume text is kept.**\n' + (result.problems || []).map((p) => `- ${p}`).join('\n'),
  }[result.status];
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `## Resume\n${text}\n`);
}
if (process.env.GITHUB_ACTIONS && (result.status === 'no-text' || result.status === 'invalid')) {
  console.log(`::warning title=Resume not updated::The resume PDF could not be read (${result.status}). The previous resume text is still shown.`);
}
