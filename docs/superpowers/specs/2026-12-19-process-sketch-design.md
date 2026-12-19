# The making of a logo, drawn in a sketchbook: design

Date: 2026-12-19. Status: settled with the user (style Kereshmeh, calligraphy marker, written upright, strokes before dots).

## Intent

When a visitor opens a project, the top of its page plays a short animation of how the logo was
made. It shows the designer's thinking, not only a pen running along finished lines: writing,
erasing, turning, and turning to a clean page. It plays by itself each time the project opens,
and the visitor can play it again.

The Tabesh swirl comes first. Niousha wrote تابش by hand in Kereshmeh style with a calligraphy marker, upright as in the top
arm of the finished mark, then removed its dots and turned the dotless word four times around one centre. Other projects get their own animations
later, one at a time, starting with the second Tabesh mark (the diamond, whose process is in a
Claude design canvas).

## Goals

- The Tabesh swirl's animation, **under 10 seconds** (the user, 2026-12-19: every step stays, and the whole plays faster rather than being cut; it runs 9.6 s):
  1. **Write.** A sketchbook page. A hand holding a calligraphy marker writes تابش in Kereshmeh
     style, upright as in the top arm of the mark, stroke by stroke in writing order (right to
     left); the dots come last.
  2. **Erase.** Pencil rings go round the dots, as on her process sheet, then the eraser rubs
     them out and leaves a few crumbs.
  3. **Turn on a pin.** A pin goes into the centre point. The word swings around it by a quarter
     turn, three times. At each stop it leaves a faint grey pencil copy, so the four-arm shape
     builds up lightly.
  4. **New page.** The page curls over to a clean page, and the hand inks the four arms in bold,
     one after another, in the logo's navy on sand.
  5. **End.** The finished logo stays, with a small replay button.
- A small engine that plays such a list of steps, so each later project needs only its own
  drawings and step list.
- Smooth on phones: one animation loop, and transforms and opacity wherever they will do. The
  standard is the frame-time check (see Testing), so a reveal that repaints a small area (an SVG
  mask on a stroke) is allowed if it passes. *(Builder's call.)*

## Non-goals

- Animations for other projects (each is its own later piece of work).
- Sound, a video file, or an animation library.

## Anti-goals (would be a failure even if it works)

- It slows the opening of a project, or the home page loads anything for it.
- The hand looks like clip art, or the calligraphy is drawn in an order or shape a calligrapher
  would find wrong.
- It keeps running (or using the processor) after the project is closed.

## Approaches considered

1. **Drawn live in the page (chosen).** The word is traced from the 1200 px logo into outlines;
   the page draws and moves everything with the site's own code. Crisp at any size, about 30 KB,
   works with both languages, phones, and reduced motion. Each later project adds a step list.
2. **A pre-made video.** Simplest in the page, but 10 to 30 times heavier, soft on large
   screens, and every change means rendering it again.
3. **An animation library (Lottie).** About 250 KB more code, and normally made in After Effects,
   which we don't have.

The user chose 1, and the pin for the turning (2026-12-19).

## Decisions

- **Where.** On a wide screen it heads the picture side: a square sketchbook page at the top of
  the bubbles' area, at most 300 px (34% of the screen height on shorter screens), the bubbles
  below it, the text column unchanged. On a phone it comes first, above "01 — LOGO", at the
  column's width (at most 320 px). *(Builder's call. It first sat at the top of the text column,
  but Tabesh's long text left it only about 110 px at 1366 × 768, too small to see the hand.)*
  A project that has one shows it instead of its logo plate.
- **Several marks in one project.** The Tabesh project holds two marks, and the diamond is the
  next animation. For now a project has one drawing file (`content/process/<id>.json`); how two
  share the page (in turn, or a choice) is decided with the diamond. *(Builder's call.)*
- **The picture viewer.** While a picture from the project is open full screen, the animation
  pauses, and it carries on when the viewer closes. *(Builder's call.)*
- **Colours.** The sketchbook paper is a warm off-white with a faint ruled grid; pencil is
  graphite grey; the final page is the logo's own sand (`#d4c6ac`) with navy ink (`#1d2b45`).
- **When.** It starts when the opening circle has finished growing. Closing the project, or
  moving to another, stops it at once. Each opening starts it from the beginning. It also pauses
  while the browser tab is hidden.
- **Loading.** The drawing data for a project is fetched when that project opens (not with the
  home page), as one small file. Until it arrives the page shows the blank sketchbook.
- **Less motion.** For visitors who ask for less motion, the finished logo shows at once, with a
  button to watch the animation if they choose to.
- **Replay.** A small round button at the corner of the page, labelled in the page's language
  ("Watch again" / its Farsi), reachable by keyboard.
- **Accessibility.** The drawing is decorative for screen readers except one text: the image's
  label says what it shows ("How the Tabesh swirl was made: written, dots removed, turned four
  times"), in each language.

## How it is built

- **Drawing data**, per project, in `content/process/<project id>.json` (outside the post
  folders, so it works for projects from Instagram too): the outlines (SVG path data), the pen's
  paths for writing (centrelines in writing order), positions of dots and pin, colours, and the
  list of steps with their timing. The build publishes it under a content-hashed name, and the
  project's page section names it in a `data-` attribute.
- **Tracing.** A one-off script traces the swirl from `content/posts/tabesh/00.png`, cuts the
  four arms apart at the centre, and keeps one arm. The result is committed, like
  `make-phone-back.mjs`; the tracing tool is a development dependency only.
- **The dots** are redrawn as broad-nib marker dots (rhombus marks) at the places shown on her
  process sheet (`content/posts/tabesh/02.jpg`, first row).
- **Engine** (in `src/app.js`): one animation loop plays the steps. The kinds of step:
  `write` (a thick stroke along a centreline, used as a mask, reveals the filled letters, with
  the pen tip on its end), `tap` (a dot appears with a small ink spread), `ring` (a pencil circle
  is drawn), `erase` (the eraser scrubs, the marks fade, crumbs fall), `pin`, `swing` (the word
  turns about the pin, leaving a faint copy at each stop), `turnPage` (the page curls over in 3D,
  or slides without 3D), `ink` (bold fill revealed along the pen paths) and `wait`.
- **The hand** is a flat drawing in the site's style, holding a calligraphy marker, a pencil or an eraser
  as each step needs. It follows the active tip with a little lag, and lifts and moves off
  between steps.

## Checks before animating

Shown to the user as still pictures as the work goes on (no waiting on them):
1. The hand (with marker, pencil and eraser).
2. The traced arm, and the word with its redrawn dots, beside her process sheet.

## Testing

- Unit: the Tabesh page section names its drawing data; projects without one don't; the replay
  button and label are in both languages.
- Build: the drawing data is published and is under 40 KB.
- Browser (three engines): nothing is requested for it on the home page; opening Tabesh plays it
  and ends on the finished logo; replay starts it again; closing stops it; reduced motion shows
  the finished logo at once and offers to play; no errors in the console.
- Frame times on the GPU, compared with opening a project without it.

## Left to the builder

The exact timing of each step, the easing, the hand's drawing, the crumbs, and how the page curl
is drawn, within the look approved from the stills.

## Addendum (2026-12-19): the second Tabesh logo, over several pages

The two Tabesh logos became two projects: Tabesh (the swirl, above) and Tabesh Gold Gallery
(the table mark, designed with AI, in the slot Watchtyme had, which is hidden). The table mark's
drawing shows its thinking over five pages: the frame, the table, the name (the cuts and two
diamond dots), then last the dots turned into sparkles close up, and the finished mark; under 10
seconds (9.6 s, the natural pace sped up evenly). The dots-to-sparkles step was first put at the
start (the order of the process sheet's rows); the user corrected it to the end.

- Source: the design chat's own vector drawings of each step (board Round 35, "Design process"),
  copied into `scripts/process-sources/`, so each page shows the shapes as they were drawn.
- Engine: a second kind of drawing in `src/sketch.js` (`"kind": "pages"`): shapes on pages, each
  revealed by a wedge sweeping round its centre while the hand follows its line; dots that pop
  in; the eraser fading shapes out; a page turn between pages. It shares the hand, the paper and
  the page turn with the swirl, whose frames were checked to stay pixel-identical.
- Tests: the build publishes both drawings (each under 40 KB and 10 s; the second has a turn
  between each two pages and draws, erases and turns); in the browser it ends on the finished
  mark (navy page, ivory frame, gold edge and sparkle, the bottom cut), also with reduced motion,
  and stays large on 1366 x 768 and 1280 x 720 laptops.
## Addendum (2026-12-19): Parastoo Dance Studio

Asked for by the user: the dots of پ moved from under the letter onto its line, then the letter
turned; the circle taken from a frame of the studio's own reel on Instagram (prst.dance), a dancer
in a white skirt turning in sama, shown as a finger drawing that frame out of the reel on a phone;
then letter and circle together. Under 10 seconds (9.6 s).

- The letter, its squares and the circle are traced from the logo picture. The letter's line is
  an S, so it is found row by row and fitted with a smooth curve; where the circle crosses it each
  shape keeps only its own width, and the circle's band is carried on through the crossings.
- New in the page engine (the earlier drawings checked pixel-identical after it): a group of
  shapes that turns about a point (`spin`), a picture that a finger draws out of one place onto
  the page with a white print border (`take`), a line of text, a bare hand, a quiet fade with no
  eraser, even-odd fill for rings, and a shape that reuses another's outline (`same`).
- The frame is embedded in the drawing file as a webp (about 42 KB); the drawing itself stays
  under 40 KB, the whole file under 100 KB. It is fetched only when the project opens.

## Addendum (2026-12-19): the project page as a film, and mockups

Asked for by the user, after a reel by a design studio: a project should open like that reel. The
logo's drawing plays full screen; when it ends, the sketches come out from behind the finished
logo and fill the screen as the background; then the objects made with the logo appear on that
background one by one. Projects without a drawing start at the objects. Then the film shrinks into
the box at the top of the page and the page follows as before.

- Every project gets the box (a drawing's finished mark, or the first picture), with a button to
  watch again. It plays by itself once per project per visit (sessionStorage); never by itself
  for visitors who asked for less motion, who step through it by hand.
- Sketches: the drawing rendered at the moment before each erase and each page turn, without the
  hand, plus any photographed process sheet the drawing names in `"photos"`; the pile is a seeded
  jittered grid that covers any screen shape, dimmed under the pieces.
- Pieces: her pictures (a logo project leaves out its board, which the box shows), 0.9 s each,
  stories in a phone frame; then the mockups, each labelled «ماکت» / "Mockup" and saying so in
  its alt text. Mockups are never among the bubbles.
- Controls like a story: segments, tap halves (mirrored in Farsi), hold to pause, Skip / Escape,
  arrow keys, a polite live region with each piece's alt.
- Mockups (logo projects only) are drawn by `scripts/make-mockups.mjs` in HTML/CSS and
  photographed by the tests' Chromium; the marks are her own outlines or her board keyed off
  white; nothing downloaded. Published as two webp sizes, each well under 150 KB.
- Length: the drawing stays under 10 s; the whole film runs longer (Parastoo about 14 s with four
  pieces); Skip is always there.
- `?film=off` turns it off (the existing browser tests run with it off); `?film-speed=N` for tests.