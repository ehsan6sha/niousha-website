// Command line entry: builds dist/ and refuses to finish if the result fails the publishing checks.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './lib/build-core.mjs';
import { checkDist } from './lib/check-core.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try {
  const result = await build({ root });
  const problems = await checkDist(result.out);
  if (problems.length) {
    console.error('\nBUILD REFUSED: the built site failed these checks:');
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
  }
  console.log('Publishing checks passed.');
} catch (err) {
  console.error('\nBUILD FAILED: ' + err.message);
  process.exit(1);
}
