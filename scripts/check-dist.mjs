// Command line entry: checks an already built dist/ folder.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDist } from './lib/check-core.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = await checkDist(path.join(root, 'dist'));
if (problems.length) {
  console.error('The built site failed these checks:');
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log('Publishing checks passed.');
