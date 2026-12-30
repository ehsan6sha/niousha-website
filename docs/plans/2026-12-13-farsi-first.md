# Finish: the site opens in Farsi; English moves to /en/

> Plan of 2026-12-13, kept as written (private details removed). "You" is the maintainer.
> Status: **Done** (5f9bd9e).

## Context

- **What you asked:** how the site's language is chosen. It was fixed, not detected: English at `/` and Farsi at `/fa/`. You asked for Farsi to be the default.
- **What I'm doing:** Farsi goes at the main address for every visitor, and English moves to `/en/`. The header button still switches, and an open project stays open when you switch.
- **What's already done, uncommitted, in the working tree:**
  - New `src/pages.mjs`. It holds `MAIN_LANG = 'fa'`, `LANGS`, `folderOf()` and `pageFileOf()`, the one place that says where each language's page lives.
  - `src/template.mjs` is wired to it: the file prefix, the switch link, the canonical, `hreflang` (plus `x-default` pointing to Farsi), `og:url` and the JSON-LD url.
  - `scripts/lib/build-core.mjs` writes the pages to `index.html` and `en/index.html`.
  - `scripts/lib/check-core.mjs` requires those two pages.
  - The unit tests, the browser tests and README are updated.
  - A search found no other code using a `fa/` path.
- **Project editing:** you asked about simplifying it. After checking, you said the current process is fine and needs no change, so nothing is planned for it.

## Current state

- Unit tests: 220 of 220 pass.
- Full browser run in 3 engines (Chromium, WebKit, Firefox): running in the background.

## Steps

1. **Read the browser-run result.** Handle each failure one of two ways:
   - A test that still assumes English at `/` or left-to-right text: point it at `en/`, or expect the Farsi text.
   - A real bug: write a failing test first, then fix the code.
   - After any code fix, rerun the failed tests and then the full suite (one Playwright run at a time).
   - If the only failure is the known rare Firefox "n23 screen takes clicks" failure, rerun it alone and report it as the known flake.
2. **Build check.** Run `npm run build` and `npm run check`. Confirm:
   - `dist/index.html` has `lang="fa" dir="rtl"`;
   - `dist/en/index.html` has `lang="en"`;
   - there is no `dist/fa/`;
   - the switch links are `en/` and `../`.
3. **Review** by other AI models, with the diff embedded and no personal names.
4. **Commit locally.** Stage the 8 changed files, including the new `src/pages.mjs`. Commit with `git commit -F` using the prepared message (it ends with the Co-Authored-By line). Do not push.
5. **Report**, ending with a separate question: deploy to the Netlify test copy?

## Pre-mortem (if this went wrong, why)

| Risk | Tripwire | Mitigation |
|---|---|---|
| Something still links to `fa/` | grep of the built `dist/` | Fix the source; the search of src, scripts and workflows found nothing |
| The language switch drops the open project | the e2e test that goes `n9/#fx-3` to `en/#fx-3` and back | app.js builds the link from the button's `href`, so it works from either page |
| Old `/fa/` links (the Netlify test copy) now 404 | told up front | Offer a tiny `/fa/` page that sends visitors to `/` |
| GitHub Pages doesn't serve `/en/` | the built `dist/en/index.html` | Pages serves folder `index.html` files by default; `.nojekyll` is kept |
| Search engines treat the English page as a duplicate | canonical, `hreflang` and `x-default` unit test | Each page is its own canonical; `x-default` points to Farsi |

## Verification

- `npm test`: 220/220.
- `npx playwright test` with `E2E_BROWSERS=chromium,webkit,firefox`: 0 failed.
- The `dist/` checks in step 2.
- If you approve deploying: stage `dist/` only, deploy, then compare the live files by SHA-256 and confirm that `/` is Farsi and `/en/` is English.
