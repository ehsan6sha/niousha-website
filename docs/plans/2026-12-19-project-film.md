# Project pages as a short film: the design process, then the logo in use

> Plan of 2026-12-19, kept as written (private details removed). "You" is the maintainer.
> Status: **Done** (5147dd9, ab86ddf, 2823430). **Changed since:** the pieces land at random spots and pile up instead of replacing each other in the middle (13df3f7). The mockups made are the ones in `content/mockups/`.

## Context

You sent a reel by yogen.studio as a model, and asked for the same idea on our project pages, worked out further.

**What the reel does (I watched it in Chrome):**
- **0–4 s:** the hand-drawn draft sheet fills the frame, and a big title builds over it word by word ("it started from here!!!").
- **4–10 s:** the draft stays as the backdrop. A centred card cuts to a new finished piece about every 1.2 s: the logo board, a food photo with the logo, packaging, a person holding the wrapper, a poster.

**Your decisions:**
1. **Process first.** The design-process motion on the three logos stays as it is and becomes the film's first part. More logos will get one later.
2. **Then the logo on objects.** After the logo is made, it is shown on objects.
3. **Projects that aren't logo design** have no process part, only the pieces part.
4. **After the film:** it shrinks into a box at the top of the page, and the page follows as today (title, text, the round pieces you can throw around). Tapping the box plays it again.
5. **New mockups:** besides her real pieces, I make mockups (bags, signs and so on) with her logos, labelled as mockups.
   - **My call, which differs from the option you picked:** that option said "free mockup templates". I'll draw the objects myself, rendered in the browser, because downloading templates needs a separate yes from you for each file.
   - They may look flatter than her photo mockups. I drop any that don't hold up, and **I'll show you the mockup sheet before asking to push.**
6. **Logo projects without a drawing yet** (Melino, Nirvana) start right at the objects. This is your later correction, replacing the logo-opening answer.

**How each project is filed.** The category is the first category hashtag of each post. The page already shows it, as in "09 — LOGO". Correct any row when you approve.

| Project | Category | 1 Process | 2 Pieces | Mockups |
|---|---|---|---|---|
| Parastoo Dance Studio | logo | drawing | 2 real | tote bag, studio wall sign |
| Tabesh | logo | drawing | 2 real | jewellery box lid, luxury paper bag |
| Tabesh Gold Gallery | logo | drawing | 2 real | luxury paper bag, storefront sign |
| Melino Coffee | logo | logo opening | 2 real | coffee-bean pouch |
| Nirvana Home Gym | logo | logo opening | 2 real | water bottle, gym tote |
| Chiako | branding | — | 4–5 real | — |
| Dr Mirmojarabian | social media | — | real | — |
| Fucina Pizza | social media | — | real | — |
| Ghahvineh Coffee | social media | — | real | — |
| Quad Burger | social media | — | real | — |
| Watchtyme (hidden) | social media | — | real | — |
| Eshgh | typography | — | real | — |
| Posters | poster | — | real | — |
| Book covers | book cover | — | real | — |

Projects that aren't logo work keep their small logo (`logo.jpg`) in the text column as today. Their film box ends on their first piece.

**My calls on length and autoplay:**
- **Length.** The under-10-s rule applied to the drawing, and it stays at 9.6 s. The whole film runs longer: pieces get 0.9 s each, so Parastoo is about 9.6 + 0.5 + 4 × 0.9 ≈ 13.7 s and Melino about 1.4 + 5 × 0.9 ≈ 6 s. Skip is always visible.
- **Autoplay.** Once per project per visit, so stepping through the dock plays each project's film once (each skippable).
- **Mockups appear in the film only.** The bubbles and the "N dots inside" hint stay as her real pieces.

**Today:** a project page shows a small sketchbook at the top (3 projects), the text on the side, and the pieces as round bubbles. On a phone it's one column.

## What the visitor sees (the design)

The film is one full-screen layer on the project's own colour. It has up to three parts.

(This is your idea, chosen over my first draft, which only dimmed the last sketch page behind the pieces.)

1. **Process, full screen** (logo projects with a drawing in `content/process/<id>.json`). The sketchbook plays large, `min(90vw, 82vh)`, with the same engine, drawing and length as today (≤ 9.6 s). It ends on the finished logo.
2. **The sketches burst out from behind the logo** (≈ 0.8 s). The design sheets slide out from behind the finished page, tilted a little and overlapping, until they fill the screen like papers on a desk. Then they dim a little to become the background, as the draft sheet does in the reel. The logo page settles into the pile.
   - **The sheets** are the sketchbook's own pages, each drawn at its busiest moment: just before the eraser comes in, with the pencil construction lines still there. For Parastoo that includes the reel-frame page with the pencil ellipse.
   - Each sheet is drawn once into an offscreen canvas with `render(t)`. The script works out those moments per page and stores them in the scene JSON as `sheets: [t, …]`.
   - Her real process sheet joins the pile where one exists. Tabesh Gold Gallery's `02.jpg` is one; others are listed in the project's `meta.json` as `processSheets`.
   - Projects with no drawing have no part 1 or 2. A drawing added later for another logo brings its burst with it, with no code change.
3. **The objects** (every project) cut in one by one over the background, as a centred card, about 0.9 s each.
   - The cut is hard, with a 200 ms settle (scale 1.03 → 1) and a paper shadow.
   - Order: her real pieces first (not the logo board), then the mockups.
   - Instagram stories (tall 9:16 pictures) sit in a thin phone frame drawn in CSS. Other pieces show as prints.
   - Mockup cards carry a small chip: «ماکت» / "Mockup".
   - Projects without a design process (Melino and Nirvana for now, and every project that isn't logo work) start here right away, on their brand colour.
4. **Landing.** The film shrinks (a FLIP transform) into a box at the top of the page.
   - The box holds the final frame: the finished logo, or the first piece.
   - It has a ▶ button, "Watch again" / «دوباره ببینید».
   - The title, text and bubbles then rise in, with their existing animations delayed until the landing.
   - Every project gets this box. It replaces today's small logo in the text column.

**Controls**, story-style:
- Thin progress segments at the top, one per scene.
- Tap the right or left half to go to the next or previous scene. In Farsi the halves are mirrored.
- Press and hold to pause.
- A "Skip" pill (and Esc) lands at once. The existing close button still works.
- A screen reader hears each piece's alt text through a polite live region.

**When it plays.** It autoplays the first time a project is opened in a visit (sessionStorage). Later opens land straight on the page with the box. Opening another project from the dock stops the film.

**Less motion:** no autoplay and no motion. The box shows the final frame. Its button opens the film with manual next/prev and cross-fades only.

**Length:** pieces 0.9 s each. Parastoo ≈ 13.7 s and Melino ≈ 6 s (see "My calls" above).

## The mockups (my calls, labelled honestly)

**Which projects.** Mockups go only to projects whose category is `logo` (see the table above). Social-media, typography, poster and book projects get none; their pieces are already the work in use.

**Clean marks.** Tabesh, Tabesh Gold Gallery and Parastoo already have vector outlines of their marks: `scripts/process-sources/tabesh-gold-gallery.board.json`, the Tabesh board data, and the shapes in `make-process-parastoo-dance-studio.mjs`. I use those as SVG, which is crisp. Only Nirvana and Melino need their board's background keyed out.

**Per project, 2–3 objects** that fit the business and aren't already among her pieces:

| Project | Objects |
|---|---|
| Parastoo Dance Studio | canvas tote bag, studio wall sign |
| Tabesh | jewellery box lid, luxury paper bag |
| Tabesh Gold Gallery | luxury paper bag, storefront sign |
| Nirvana Home Gym | water bottle, gym tote |
| Melino Coffee | stand-up coffee-bean pouch (she already has a cup, bag and sign) |

**How they're made.** `scripts/make-mockups.mjs`, run once; the results are committed.
- **Marks.** The three vector marks are used as SVG. For Nirvana and Melino, the board's flat background is keyed out into a transparent `mark.png`, with edges anti-aliased by colour distance. I check each one by eye.
- **Scenes.** Each object is an HTML scene rendered in Playwright's Chromium, which is already a dev dependency: gradients, an SVG-noise fabric or paper texture, soft shadows, and the mark placed with a CSS 3D transform and `mix-blend-mode`. Each is saved at 1200 × 1500 as JPEG in `content/mockups/<id>/NN.jpg`.
- **Metadata.** `content/mockups/<id>/meta.json` holds `{ items: [{ file, alt: { en, fa } }] }`. Alts say "mockup".
- **No downloads.** Nothing comes from the web and there are no third-party template licences.

**Quality tripwire.** CSS-drawn objects may look flatter than her photo mockups. I look at every result. If one isn't good enough to stand beside her work, I drop that object rather than ship it. Your alternative would be to approve downloading specific free photo templates, which I'd ask about separately.

## Build and code changes

- **`scripts/lib/build-core.mjs`.** Read `content/mockups/<id>/meta.json` and run each picture through the existing `processImage` (`scripts/lib/images.mjs:19`) into `media/`, with the same sizes and srcset as post pictures. Attach `it.mockups = [{ view, alt }]`. Size budget: each mockup's largest view ≤ 150 KB; checked in the build test.
- **`src/template.mjs`** (world markup, around line 339):
  - The `.n3-sk` figure becomes `.n3-film`, present for every world, holding:
    - a stage, with the sketch canvas when there's a drawing, or else the logo board picture as the opening (logo projects only);
    - a card slot;
    - the progress segments;
    - Skip, and the ▶ watch-again button;
    - a `<template>` listing the scenes (piece pictures with `data-fullset`, alts, `data-mock` for mockups, `data-tall` for 9:16).
  - `.n3-logo` (line 359) is dropped where the film box shows the logo.
  - Logo projects are found by `it.category === 'logo'`. The category is parsed in `scripts/lib/parse.mjs:207` from the first category hashtag, and the template already uses it via `categoryLabel`.
  - `.n3-logo` is removed only for logo-category projects, where the box shows the logo. Every other project keeps it.
- **`src/app.js`.** The film player sits next to the sketchbook code (`app.js:1231–1290`) and reuses `skOpen` / `skStep` / `N3Sketch` for part 1:
  - a scene clock driven by the existing frame loop;
  - pictures preloaded one scene ahead;
  - tap halves, hold to pause, Skip/Esc;
  - FLIP landing into the box, then a class that releases the `n3-up` animations;
  - sessionStorage "seen";
  - stop on close or on opening another world;
  - `?film-speed=` for the tests, like `?sketch-speed`.
- **`src/styles.css`:** the film layer, the card, the phone frame, the chip, the progress bar, the box, the landing, and reduced motion.
- **`src/i18n` strings** (wherever `processLabel` lives): «نشان», «ماکت», «رد شدن», «دوباره ببینید», «فیلم پروژه» and their English versions.
- **Docs:** `README.md` ("How a project page plays", how to add a mockup or a drawing), plus a spec addendum.

## Keeping the existing tests honest

Every project open would now start a film that covers the page, and each Playwright test starts with an empty sessionStorage. So:
- `?film=off` lands straight on the page, the way a second open does. Passing it also implies the existing `?sketch-speed` behaviour in the box.
- The shared e2e page-open helpers add it to every existing test.
- The film tests are a separate `describe` without it.
- One check guards this: without the param, a first open shows the film.

## Process

- After approval, this TODO list is reviewed by other AI models.
- Their output is input only. I verify before acting on any of it.

## Order of work (commits)

1. **Film player with her real pieces only.** Full-screen process, the sketch burst (with `sheets` added to the three process scripts and regenerated), objects, landing, controls, reduced motion, autoplay once. This is useful on its own.
2. **Mockup maker:** marks, scenes, images, build wiring and the chip.
3. **Docs.**

Each commit goes tests first (RED), then code, then unit + build tests, then the full Playwright run in Chromium, WebKit and Firefox, one run at a time. Commit locally with `git commit -F` and the Co-Authored-By line.

**Then push to GitHub and deploy to the Netlify test copy?** Your earlier "push and deploy" covered only that change, so I'll ask again at the end.

## Tests

**Unit (template):**
- every world has a film;
- the process scene appears only where a drawing exists;
- the logo opening appears only for `#logo` projects without a drawing;
- posters and book covers start with pieces;
- mockup scenes carry `data-mock` and the chip;
- stories carry `data-tall`;
- `.n3-logo` is gone where the box shows the logo.

**Build:** mockup images exist for the 5 projects, within budget, with en and fa alts.

**E2E**, at desktop and phone size, fa and en, with `?film-speed`:
- opening Parastoo plays the drawing, then each piece in order (mockup chip seen), then lands; the box shows the finished mark, then the title and bubbles appear;
- a second open of the same project doesn't autoplay, and ▶ replays it;
- Skip and Esc land at once;
- a tap on the right half advances (left half in fa);
- holding pauses;
- Melino opens on the logo;
- Posters start with pieces;
- with reduced motion there's no autoplay, and the box button steps manually;
- the dock moves to another project mid-film without errors;
- the existing sketch tests are updated to the film box (`parastooMark`, `ggAt` and the others sample the box after landing);
- the laptop and phone layout tests stay green.

## Pre-mortem

| Risk | Tripwire | Mitigation |
|---|---|---|
| The film is too long and people leave | Watch time ≈ 15 s on Parastoo | Skip always visible; autoplay only once per visit; pieces 1.1 s |
| Mockups look cheap next to her real photos | My visual check of each | Drop weak objects; offer photo templates as a separate ask |
| A mockup is mistaken for real client work | — | Chip on the card and "mockup" in the alt text, both languages |
| Landing jumps on phones (the page scrolls; address bar resizes) | e2e at 390 × 844 and 390 × 650; screenshots | Measure the box after layout settles; land in-flow, not fixed |
| Breaks the existing sketch, bubble and viewer behaviour | Full 3-engine suite | Reuse the `skOpen`/`skStep` code; bubbles untouched; the film waits while the viewer is open |
| Heavier page loads | Load tests (pictures fetched only on open) | Film pictures are fetched only when their project opens, one scene ahead |
| Key-out leaves halos on a mark | Eye check on light and dark | Colour-distance alpha with a tuned threshold per board |

## Verification

- `npm test` (unit + build) is green, and `npm run build` and `npm run check` pass.
- The 3-engine Playwright run: 0 failed.
- I look at frame sheets of the film (desktop and phone, fa and en) for Parastoo, Melino and Posters, and at every mockup picture.
- After an approved deploy, you watch it on your phone.
