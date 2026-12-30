# Phone view: arrows beside the phone, tap to expand a dot, stickers on the phone's back

> Plan of 2026-12-16, kept as written (private details removed). "You" is the maintainer.
> Status: **Done** (30110c1, 2405ef5, 58ec937). **Changed since:** the stickers now load on every connection (21b3677), and an expanded dot shows a "tap again to open" tip (5362003).

## Context

The language work is done (commit 5f9bd9e, local; its deploy is **not** approved yet). You asked for three phone fixes and chose the recommended option for each:

1. **Page arrows.** Today they sit in the bottom strip of the phone's screen, and on your phone they end up behind the browser's bottom bar.
   - Two likely causes: Safari on iOS 26 draws pages under its floating bar, and the phone's own size math overflows short screens. I haven't confirmed either on your phone.
   - **Chosen:** arrows left and right of the phone, halfway up, with the page count just above the phone.
2. **Dot expansion.** On a phone, a quick tap opens the project and only a 0.4 s hold expands the dot, so most visitors never see it.
   - **Chosen:** tap to expand. The first tap shows the big preview with its label, the second opens the project, and tapping elsewhere closes the preview.
3. **Stickers.** The phone never shows its back today.
   - **Chosen:** the phone starts lying face-down, its back carrying 4 stickers from the laptop lid, and turns over as the visitor scrolls, the way the laptop lid opens.
   - **Stickers:** the red scooter, the yellow waves sign, the shield and the teal cup label.

These are three commits, in that order. The arrows block visitors today, and the flip is the riskiest of the three, so it must not hold up the other two.

## 1. Arrows beside the phone (and a phone that always fits)

**Files:** `src/template.mjs`, `src/styles.css`, `src/app.js`, `tests/e2e/site.spec.mjs`, `tests/template.test.mjs`

- **Markup.** Wrap `.n3-ph` in an untransformed box, `.n3-phw`, the size of the phone.
  - Render a second copy of the pager in that box (class `n3-phpg`), outside the phone and outside its transform.
  - `.n3-scr2` no longer carries a pager. The laptop's pager stays inside its screen.
- **Size.** Today `.n3-ph` is `min(72cqw,44cqh)` and grows to ×1.08. That is about 1.02× the screen height when the height is the limit, so the phone overflows short screens. New rule:
  - width `min(68cqw, (100cqh - 92px - B) / 2.23)`, where `B = max(16px, env(safe-area-inset-bottom))` and 2.23 = the 19.3/9 height ratio × the new end scale of 1.04;
  - the phone is centred in the space between 92 px from the top (caption and count) and `B` from the bottom.
  - Result: at 390 px wide about 57 px is left each side, enough for a 40 px arrow with a 44 px touch area. At 320 px wide about 47 px.
  - The phone ends about 11% narrower than today on tall phones and fits short ones.
- **Arrows and count.** Arrows at `top:50%`, outside the phone's left and right edges. The count sits above the phone, under the caption.
  - Same `data-pg` / `data-n3="pgcount"` hooks as today.
  - `app.js` sets their opacity and clickability from the same gate as the screen: `f2 > 0.6 && S.landed`.
- **`setPage` in `src/app.js`:** update the count and the arrows in every `[data-n3="pager"]`. The tiles stay per screen.
- **Tests (written first):**
  - Unit: the phone's pager sits outside `.n3-scr2`; the laptop keeps its own.
  - E2E: a `pagerOf(info)` helper, which the existing pagination tests switch to.
  - New e2e at phone size, at 390×844, 390×650 and 320×568:
    - the whole phone is inside the view at the end of the scroll;
    - both arrows and the count are inside the view and outside the phone's screen;
    - the arrows don't overlap any circle, and their touch area is at least 44 px;
    - the arrows can't be clicked before the dots have landed.

## 2. Tap to expand (touch only)

**Files:** `src/app.js`, `src/styles.css`, `tests/e2e/site.spec.mjs`, `README.md`

- **What counts as a touch.** In `pressStart` (`src/app.js:272`), a touch records `S.tapTouch = {k, t}`.
  - `S.press` is cleared before `click` fires, so this is stored separately.
  - The dot's click handler (`app.js:1211`) uses the touch flow only when `S.tapTouch` is this dot and under 1 s old. Mouse, keyboard and screen-reader activation still open in one step.
- **Touch flow:**
  - If the dot is already expanded (`S.hot === k` and no `data-hold`), open it.
  - Otherwise call `autoStop()` and `setHot(k)`, opening nothing. This covers the first dot, which loads in the hold state, and a dot whose turn it is.
  - A long press leaves the dot expanded the same way, instead of fading after 2.4 s. The next tap opens it.
- **Closing.** A touch `pointerdown` anywhere outside the expanded dot closes it with `setHot(null)`. Tapping another dot moves the expansion to that dot.
- **Tapping the preview.** Tapping the big picture opens the project, even where it covers a neighbouring dot: what is under the finger is that picture. CSS: `.n3-root[data-tap] .n3-dot.is-hot .n3-big{pointer-events:auto}`, with `data-tap` set by the touch flow.
- **Unchanged:** "coming soon" dots (they peek), the index list (tap opens), dragging after a hold, and the laptop.
- **Tests:**
  - First check whether Playwright's `.click()` on the phone projects arrives as a mouse.
  - Rewrite the test at `site.spec.mjs:231` with real CDP touch:
    - a tap expands the dot and opens nothing;
    - a second tap opens it;
    - a tap on the big picture outside the dot opens it;
    - a tap on empty page closes the preview;
    - a tap on another dot moves the preview there;
    - a long press expands, and the next tap opens;
    - a first tap on the dot showing a turn's small preview expands it.
  - Mouse and keyboard tests stay as they are.

## 3. The phone's back with 4 stickers, turning over

**Files:** new `content/assets/phone-back.jpg`, new `scripts/make-phone-back.mjs`, `scripts/lib/build-core.mjs`, `src/template.mjs`, `src/styles.css`, `src/app.js`, tests, `README.md`

- **The picture.** `scripts/make-phone-back.mjs` (sharp) builds `content/assets/phone-back.jpg` once from `content/assets/lid.jpg`, in phone proportions (9:19.3, about 600×1287).
  - Background: a plain patch of the lid's own grey, scaled up.
  - Stickers: the 4 cut out and turned 180°, because on the lid they are upside down (the lid is drawn rotated 156°). Their edges are softened into the grey.
  - The result is committed, so you can swap in a real photo later.
  - I look at the result before using it.
- **Build.** `build-core.mjs` makes `assets/phone-back.webp` about 480 px wide. Target: 25 KB or less, checked in the build test.
- **Markup and CSS.**
  - A back face `.n3-phb`: `rotateY(180deg) translateZ(-1px)`, `backface-visibility:hidden`, the same rounded corners, with a lazy `<img data-lazy>`. A small camera bump is drawn in CSS so it reads as the back of a phone.
  - `.n3-ph` gets `transform-style:preserve-3d`.
  - The screen (`.n3-phs`) gets `backface-visibility:hidden`.
- **Motion, in `applyScroll` (`app.js:495`).** Add `rotateY(180·(1 − g))`, innermost, to the phone's transform, with `g = sm(0.02, 0.36)`.
  - The turn ends before the screen starts to light (0.42) and before the first falling dot leaves the row. I'll check that against the earliest flyer `f.ps` and set `g` to end earlier if needed.
  - No turn and no back picture for browsers without 3D (`flat`, e.g. WebKit on Windows), nor for visitors who asked for less motion: their phone stays face-up.
- **Loading.**
  - The back picture is fetched only on a phone, only with 3D, and only when the phone section comes near, in a new `dressPhone()` next to `dressTable()` (`app.js:129`).
  - A laptop never fetches it.
  - Update the README load notes and any load test that says a phone fetches no device pictures.
- **Tests:**
  - Unit: the back face is in the markup with a lazy picture.
  - Build: the webp exists and is under budget.
  - E2E (Chromium and Firefox phone):
    - at the start of the track the back is the visible face (`elementFromPoint` at the phone's centre is inside `.n3-phb`);
    - at the end the screen is;
    - the picture is requested on phone size and not on desktop;
    - with reduced motion, and in flat WebKit, there is no back and no request;
    - the fall tests stay green.

## Process

- After approval, this TODO list is reviewed by other AI models.
- Each commit: tests first (RED), code, unit tests, then the full Playwright run in 3 engines, one run at a time.
- Commit locally with `git commit -F` and the Co-Authored-By line. No push. No deploy without asking.
- At the end, ask: deploy to the Netlify test copy? That would cover 5f9bd9e and these three commits.

## Pre-mortem

| Risk | Tripwire | Mitigation |
|---|---|---|
| Arrows still hidden on your iPhone | Your check on the test copy | They're beside the phone, halfway up, never in the bottom strip; ask for a screenshot if not fixed |
| The phone looks too small on short screens | e2e at 390×650 and 320×568; screenshots | The size rule keeps it as large as fits; tune the 92 px reserve |
| Visitors don't realise the second tap opens | — | The label under the expanded dot shows its title; tapping the picture also opens it |
| A tap meant to scroll closes the preview | Expected and acceptable | Only a `pointerdown` outside the dot closes it, which is how a scroll starts anyway |
| The turn overlaps the falling dots or confuses the screen-landing maths | Fall tests in 3 engines | The turn ends well before the screen lights; the landing maths reads the tiles' real screen boxes |
| Sticker crops look cut out or dirty | I look at the picture before use | Softened edges on the lid's own grey; tune the crops or ask you |
| A 3D flip misbehaves in some browser | e2e in Chromium and Firefox; WebKit is flat in tests | Without 3D the phone never turns. iPhone Safari 3D can't be tested here, so you check it on the test copy |

## Verification

- `npm test` (unit + build) green.
- `npx playwright test` with `E2E_BROWSERS=chromium,webkit,firefox`: 0 failed.
- Screenshots at 390×844, 390×650 and 320×568, at the start (the back), mid-turn and the end (arrows and count). I look at them.
- `npm run build` and `npm run check` pass; `dist/assets/phone-back.webp` is within budget.
- After an approved deploy: you check the arrows, the tap behaviour and the turn on your own phone.
