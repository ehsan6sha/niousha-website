// Extends the Instagram token (valid 60 days) and, if its value changed, stores the new value
// in the repository secret IG_TOKEN. Runs inside GitHub Actions before the sync.
//
// Storing a secret needs a token that is allowed to do so: GH_SECRETS_PAT, a fine-grained personal
// access token for this repository with "Secrets: Read and write". The workflow's own token cannot.
// Nothing here ever prints a token.
import { spawn } from 'node:child_process';
import { appendFile } from 'node:fs/promises';
import { refreshToken, scrubSecrets } from './adapters/instagram.mjs';

// The stored secret arrives as IG_TOKEN_SECRET; this script hands IG_TOKEN on to the next steps
// (the fresh value when the refresh worked, otherwise the stored one).
const token = (process.env.IG_TOKEN_SECRET || process.env.IG_TOKEN || '').trim();
const pat = (process.env.GH_SECRETS_PAT || '').trim();
const note = async (text) => {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `- ${text}\n`);
};
const handOn = async (value) => { if (process.env.GITHUB_ENV) await appendFile(process.env.GITHUB_ENV, `IG_TOKEN=${value}\n`); };

if (!token) { await note('Instagram: no IG_TOKEN secret is set, so Instagram is not contacted. Folder posts are still published.'); process.exit(0); }

let fresh;
try {
  fresh = await refreshToken({ token });
} catch (err) {
  // Not fatal: the current token may still work for weeks. The sync itself fails loudly when it stops working.
  const reason = scrubSecrets(err.message, token, pat);
  console.log(`::warning title=Instagram token not refreshed::${reason}`);
  await note(`Instagram token refresh failed: ${reason}`);
  await handOn(token);
  process.exit(0);
}
console.log(`::add-mask::${fresh.token}`);
await handOn(fresh.token);

if (fresh.token === token) { await note(`Instagram token extended; valid for about ${fresh.expiresInDays} days. Its value did not change.`); process.exit(0); }
if (!pat) {
  console.log('::warning title=Instagram token changed but could not be stored::Add the GH_SECRETS_PAT secret (docs/TECHNICAL.md, section "Instagram") or the sync will stop when the old token expires.');
  await note('Instagram token changed value but GH_SECRETS_PAT is not set, so the new value could not be stored.');
  process.exit(0);
}

// gh reads the secret value from standard input, so it never appears in a command line or a log.
const code = await new Promise((resolve) => {
  const child = spawn('gh', ['secret', 'set', 'IG_TOKEN', '--repo', process.env.GITHUB_REPOSITORY || ''], { env: { ...process.env, GH_TOKEN: pat }, stdio: ['pipe', 'inherit', 'inherit'] });
  child.on('error', () => resolve(1));
  child.on('close', resolve);
  child.stdin.end(fresh.token);
});
if (code === 0) await note(`Instagram token refreshed and stored; valid for about ${fresh.expiresInDays} days.`);
else {
  console.log('::warning title=Instagram token could not be stored::Storing the refreshed token failed. Check that GH_SECRETS_PAT is still valid and has "Secrets: Read and write" for this repository.');
  await note('Storing the refreshed Instagram token failed (is GH_SECRETS_PAT still valid?).');
}
