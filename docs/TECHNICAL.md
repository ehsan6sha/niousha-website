# Niousha Fatemi — portfolio site: technical guide

> For developers and agents. The owner's guide, in Farsi, is [README.md](../README.md). A new agent
> starts at [AGENTS.md](../AGENTS.md); why things are the way they are is in
> [DECISIONS.md](DECISIONS.md). Paths below are from the repository's root.

A static, two-language (English and Farsi) portfolio for GitHub Pages. Persian lettering with ten
dots, each dot a project; a laptop (a phone on small screens) that opens as you scroll and shows
every project; a full-screen view per project; and a resume section with a PDF download.

- New work appears when it is posted on Instagram with `#portfolio` (or added as a folder here).
- The resume section is rebuilt when a new resume PDF is uploaded.
- The pages are plain HTML, CSS and JavaScript. Nothing is fetched from another site at view time.

## Contents

1. [Posting a project](#posting-a-project)
2. [Updating the resume](#updating-the-resume)
3. [First-time setup on GitHub](#first-time-setup-on-github)
4. [Instagram](#instagram)
5. [Fonts](#fonts)
6. [Working on it locally](#working-on-it-locally)
7. [Settings and fine-tuning](#settings-and-fine-tuning)
8. [How it is put together](#how-it-is-put-together)
9. [Open points](#open-points)

## Posting a project

Write the Instagram caption like this. Farsi comes first with no heading; English follows the
marker line.

```
*تیتر: پوستر جشنواره بهار
*توضیحات: پوستر و مجموعه‌ی استوری برای جشنواره.

**English**
*Title: Spring festival poster
*Description: Poster and a set of stories for the festival.

#portfolio #poster #festival #isfahan
```

| Part | What it does |
|---|---|
| `*تیتر:` / `*Title:` | The project name. |
| `*توضیحات:` / `*Description:` | The text. It can run over several lines. |
| Any other `*Name: value` line | Shown as a small detail row, e.g. `*Client: Chiako`. |
| `**English**` | Everything after it is the English version. `##English##` also works, but Instagram turns that into a `#English` hashtag, so `**English**` is better. |
| `#portfolio` | Puts the post on the site. |
| `#topportfolio` | Also marks it for the ten dots at the top (see below). |
| A category hashtag | `#poster`, `#logo`, `#card`, `#branding`, `#socialmedia`, `#bookcover`, `#packaging`, `#menu`, `#illustration`, `#motion`, `#typography`, `#print`, or the Farsi ones (`#پوستر`, `#لوگو`, ...). The list is in `site.config.json`. |
| Every other hashtag | Becomes a chip on the project page. `#opening_poster` shows as "Opening poster". At most six. |
| The pictures | The first is the main picture (dot, laptop screen, hover preview). The rest are the other pictures inside. A video is shown by its cover. |

Things to know:

- Hashtags must be in the caption itself, not in a comment.
- If one language is missing, the other is shown in its place.
- A post that does not follow the format is still published: its first line becomes the title.
  The sync report on GitHub lists such posts, and posts with no recognised category.
- **Which projects are on the ten dots:** with ten or fewer projects, all of them, and empty dots
  say "coming soon". With more than ten, the ten newest tagged `#topportfolio`, topped up with the
  newest others if fewer than ten are tagged. The laptop/phone screen always shows everything, ten
  to a page: page 1 is the ten projects on the dots (they fall into it), then the rest, newest
  first. The full-screen views, their numbers and the dock follow the same order.
- The site picks its colours from the main picture. To pin colours, a short label, a category or
  to hide a post, see [Settings and fine-tuning](#settings-and-fine-tuning).

### Adding a project without Instagram

Create a folder under `content/posts/` (the folder name becomes the project's address, so use
plain Latin letters and dashes). Add `#topportfolio` to the caption to put it up for the ten dots:

```
content/posts/spring-festival/
  post.md      the caption, exactly as above
  meta.json    { "date": "2026-03-01" }
  01.jpg       main picture
  02.jpg ...   the others, in name order
```

A picture whose name starts with `logo.` is left out of the project's pictures; it is meant for the
small plate described under `logo` in [Settings](#settings-and-fine-tuning).

The `date` decides the order (newest first) and so which projects reach the ten dots. A folder
without a date still appears, but after every dated project, and the build log says so.

Commit and push. In the repository that serves the site, that rebuilds it; here nothing is published
(see [First-time setup](#first-time-setup-on-github)), so run `npm run sync` and commit `data/` and
`media/` too. The starter projects in `content/posts/` are examples of
this. **Delete a starter folder once the same project is on Instagram with `#portfolio`,**
otherwise it appears twice.

### How it was made (the sketchbook)

A project can show how it was made: a small sketchbook at the top of its page (above the title on
a phone, heading the pictures on a wide screen) that plays when the project opens, about 10
seconds, with a button to play it again. Visitors who asked their device for less motion see the
last page and a button to watch it. The drawing is fetched only when its project is opened.

- It is the file `content/process/<project address>.json`; a project without one has no sketchbook.
- Three projects have one so far. Tabesh (the swirl): `node scripts/make-process-tabesh.mjs` makes it from the logo
  picture (`content/posts/tabesh/00.png`). The word تابش is written by hand with a calligraphy
  marker (strokes first, then the dots), the dots are ringed in pencil and erased, the word is
  pinned at its centre and turned a quarter three times (each turn leaves a light pencil trace),
  then the page turns and the four arms are inked together on a clean page. The order, the dots'
  places and the timing are at the end of that script; `LENGTH` is the whole motion in seconds.
- Tabesh Gold Gallery (the table mark, designed with AI): `node scripts/make-process-tabesh-gold-gallery.mjs`
  makes it from the design chat's own drawings of each step
  (`scripts/process-sources/tabesh-gold-gallery.board.json`). Five pages: the step-cut tablet and
  the oval pencilled over each other and their shared outline inked as the frame; the steps
  pencilled inside it, only the table inked, the steps rubbed out and the gold edge added; on a
  navy page the eraser cuts the two gaps that leave ت and two diamond dots go in the side cut;
  then, last, the dot close up: a sparkle pencilled beside the diamonds, the diamonds rubbed out
  and two gold sparkles set in their place; and the finished mark. The pace is at
  the end of the script, sped up evenly to `LENGTH` seconds.
- Parastoo Dance Studio: `node scripts/make-process-parastoo-dance-studio.mjs` makes it from the
  logo picture (`content/posts/parastoo-dance-studio/00.png`) and a frame of the studio's reel on
  Instagram (prst.dance), kept as `scripts/process-sources/parastoo-dance-studio.reel-frame.jpg`.
  Three pages: پ is written lying down with its three dots under it, the dots are rubbed out and
  set on the letter's line, and the letter is turned upright; a phone shows the reel, a finger
  draws that frame out onto the page, the pencil follows the sweep of the dancer's skirt and
  sleeves and the gold marker turns it into the circle; on the mark's green the letter is drawn
  through the circle and its squares set in. The frame travels inside the drawing file as a small
  webp.
- `src/sketch.js` draws both kinds of file. Another project needs its own script: see the next section.
- For tests, `?sketch-speed=4` in the address plays it four times faster.

### Making a drawing for another project

1. **Ask Niousha for the real steps, in order:** what was drawn first, what was rubbed out, what was
   turned, what came last. The drawings follow what she did, and nothing in this repository records
   the steps of the other projects.
2. **Copy the closest script** to `scripts/make-process-<id>.mjs` and have it write
   `content/process/<id>.json` with `"kind": "pages"`:
   - `make-process-parastoo-dance-studio.mjs` when there is only the logo picture. It traces the
     outlines from `00.png`. Its colour thresholds are for gold on green; each ink of another logo
     needs its own.
   - `make-process-tabesh-gold-gallery.mjs` when there are vector outlines. It is the easiest to read.
   - Not `make-process-tabesh.mjs`: it writes an older format, for one word turned about its centre.
3. **Look at it:** `npm run build`, `npm run serve`, then
   <http://localhost:4173/portfolio/?film=off#tabesh> with the project's address at the end. Then
   without `?film=off`, for the film.
4. **Move the browser tests that need a project without a drawing.** `tests/e2e/film.spec.mjs` uses
   `melino-coffee` for that (three tests); if Melino gets a drawing, use another project there.
5. Update the number of drawings in `AGENTS.md`, in this file and in `README.md`.

**The file.** Positions are in the units of `box`; colours are names from `colors`.

| Key | What it holds |
|---|---|
| `box` | `[x, y, width, height]` of the page |
| `colors` | name → CSS colour. `rule` is the colour of the paper's lines |
| `pages` | `[{ "bg": colour name, "rule": optional CSS colour }]`, one for each page |
| `groups` | shapes that turn together: name → `{ "c": [x, y], "from": degrees }` |
| `items` | the shapes, in painting order (below) |
| `steps` | what happens, in order (below); `d` is each one's length in seconds |
| `photos` | optional: which of the project's pictures are photographed process sheets, **counted from 0**. The build stops if one of them no longer exists |

Every item has an `id`, its page `p` (from 0), and optionally `a` (opacity) and `show` (there from the
start). It is one of:

| Item | Keys |
|---|---|
| An outline the pen draws | `d` (SVG path) or `same` (another item's id, to reuse its outline), `c` (colour), `w`: `{ c: [x, y], a0, a1, track: [[x, y], ...] }`. The shape opens as a wedge round `c` from angle `a0` to `a1` (radians); `track` is the pen's way, in even steps of that angle |
| A dot or small piece | `d`, `c`, and `pop: [x, y]`, the point it grows from |
| A picture | `img` (a WebP `data:` address), `rect` (where it ends up), `from` (where it is taken from), `mat` (white border) |
| Words | `text`, `at`, `size`, `weight`, `c`. In the visitor's system font, so never for a logo |

Outlines also take `lw` (a line this wide instead of a filled shape), `eo` (even-odd fill, for holes)
and `g` (its group).

| Step `k` | What it does |
|---|---|
| `enter` `{ tool, tip }`, `leave` | The hand comes in or goes away. Tools: `marker`, `pencil`, `eraser`, `hand`. `tip` is a colour |
| `tool` `{ tool, tip }` | Changes the tool |
| `draw` `{ i }`, `pop` `{ i }` | Draws an outline; sets a dot in |
| `erase` `{ i: [ids], at, r }` | Rubs shapes out around `at`, `r` wide and high. With `quiet: true` they fade without the eraser |
| `take` `{ i, fade: [ids] }` | A finger draws a picture out onto the page, while `fade` goes |
| `spin` `{ g, to }` | Turns a group to `to` degrees |
| `turn` | Turns the page |

**Limits** (checked by `tests/build.test.mjs`): under 10 seconds in all; the drawing under 40 KB
without its pictures; each picture under 60 KB; the file under 100 KB.

**Watch for:**
- The last page must be the finished mark. Visitors who asked for less motion see only that page.
- A shape that doubles back on itself, such as an "o" with a tail, has to be split, because a wedge
  can only go round once.
- A wordmark is traced from her picture, never typed (see rule 8 in `AGENTS.md`).

### How a project page plays (the film)

The first time a project is opened in a visit, it plays as a short film on the project's colour,
the way a studio shows a logo on Instagram:

1. **How it was made** (projects with a drawing): the sketchbook plays full screen.
2. **The sketches burst out** from behind the finished mark and cover the screen, tilted and
   overlapping, then dim to become the background. They are the drawing's pages, each at its
   busiest moment, plus any photographed sheet among her pictures (a drawing names those with
   `"photos": [2]`, counted from 0; that picture then leaves the pieces).
3. **The pieces**, one by one, about 0.9 s each: her own pictures (a logo project leaves out its
   first picture, the logo board), then the mockups. Tall story pictures sit in a phone frame.
   Projects without a drawing start here.
4. **It lands** in the box at the top of the page (the finished mark, or the first picture), and
   the title, text and round pieces come in. The box's ▶ button plays it again.

A visitor can tap the right half to go on and the left half to go back (the other way round on
the Farsi page), hold to pause, press **Skip** or Escape to land at once, and use the arrow keys.
Visitors who asked for less motion get no film by itself; the ▶ button lets them step through it.
`?film=off` in the address turns it off; `?film-speed=4` plays it four times faster (for tests).

**Mockups.** A project's mockups are `content/mockups/<project address>/`: pictures and a `meta.json`
listing them (`{ "items": [{ "file": "01.jpg", "alt": { "fa": "...", "en": "..." } }] }`; both alt texts
are required). Any picture put there by hand works. `node scripts/make-mockups.mjs` puts each logo on a few objects (a tote bag, a paper
bag, a box, a sign, a bottle, a coffee pouch) and writes them to `content/mockups/<project
address>/` with a `meta.json` of alt texts. The marks are hers, unchanged: the outlines her
drawings end on, or the logo board with its white taken out. The objects are drawn in that script
in HTML and CSS and photographed by the browser the tests use; nothing is downloaded. Every mockup
carries a «ماکت» / "Mockup" label in the film and says so in its alt text, and none of them is
among the round pieces. Run it again with a project's address (`node scripts/make-mockups.mjs
tabesh`) after changing its objects; the table of objects per project is near the end of the
script. **It writes that project's `meta.json` anew, so mockups added by hand drop off the list;** with
no address it does this for all five. It stops if a mockup would be published at more than 150 KB.

## Updating the resume

Replace `content/resume.pdf` (GitHub: open the file, *Add file → Upload files*, same name) and
commit. The download button always serves that file.

For the resume *section* to be rebuilt from the PDF, the PDF must contain **real text**. The PDF
supplied at the start is a single picture with no text, so the section currently shows a hand
transcription of it (`data/resume.json`). Export from the design tool with live text (not
flattened to an image, not "outlined") and keep the same layout: the reader looks for the headings
PROFILE, EXPERIENCE, EDUCATION, CORE SKILLS, CONTACT, SKILLS OVERVIEW, AI & CREATIVE TOOLS and
LANGUAGE.

- If the PDF cannot be read, or what is read does not look like a resume, **the previous text
  stays** and the GitHub run shows a warning. Nothing breaks.
- Skill levels (the rows of dots) are drawings, not text, so they are kept from the previous
  version by skill name. Change them in `data/resume.json`. A new skill appears without dots
  until a level is added.
- **Farsi resume:** edit `content/resume.fa.json`. It is a draft translation and should be read
  through; the Farsi spellings of the company names in particular are guesses. To offer a Farsi
  PDF on the Farsi page, add `content/resume.fa.pdf`; it is used for the download button only.
- The portrait is `content/assets/portrait.jpg`; the laptop lid is `content/assets/lid.jpg`; the
  inside of the laptop is `content/assets/deck.jpg` (a photo of the keyboard seen from straight
  above, hinge at the top, about 1100 × 684 so it matches the laptop's shape); the wood of the
  table under the laptop is `content/assets/table.jpg` (a square picture that repeats). The back
  of the phone (the phone replaces the laptop on narrow screens) is `content/assets/phone-back.jpg`,
  four of the lid's stickers on its grey, 9 : 19.3; `node scripts/make-phone-back.mjs` makes it
  again from `lid.jpg` (run it only if the lid photo changes; the sticker boxes are in the
  script). Any photo of a phone's back in those proportions can replace it; leave the top-left
  corner clear, where the camera is drawn.

## First-time setup on GitHub

This repository is the source only: its Actions are off and it has no Pages. **A fork in another
account serves the site**, and these steps are done there.

1. Fork this repository into that account. A free GitHub Pages site needs
   a **public** repository, so everything committed here is public (including the resume PDF, the
   email address and the phone number in it). The 37 MB portfolio PDF, the video, the font
   screenshots and the supplied `.ttf` files are listed in `.gitignore` and are not committed (the
   site uses the compressed copy of Cinema Dots in `content/fonts/`, which is committed).
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Open **Actions** and enable the workflows (GitHub keeps them off in a new fork), then run
   **Deploy site → Run workflow**. The first run publishes the site and
   shows its address.
4. Put that address in `site.config.json` as `"siteUrl"` and push again. It is used for link
   previews and search engines only; the site works without it.
5. Optional: follow [Instagram](#instagram) to turn on the daily sync.

For a custom domain (verify it, set it in **Settings → Pages**, then the DNS records, then HTTPS and
`siteUrl`), the steps and the records are in the Farsi [README.md](../README.md#domain). With GitHub
Actions as the source, a `CNAME` file in the repository is ignored; the setting is what counts.

The site uses relative addresses throughout, so it works at `name.github.io/repo/`, at
`name.github.io/` and on a custom domain without changes.

## Instagram

The site reads the account's own posts through Meta's official *Instagram API with Instagram
Login*. This part has not been tested against the real account yet; `npm run ig:check` exists to
do exactly that. Meta changes its developer dashboard often, so expect the wording below to differ
a little.

1. The Instagram account must be a **professional** account (Creator or Business).
2. At developers.facebook.com create an app, add the **Instagram** product, and choose *API setup
   with Instagram login*. The permission needed is `instagram_business_basic`.
3. Add the Instagram account to the app (as a tester, or through *Generate access tokens → Add
   account*) and accept the invitation from inside Instagram.
4. Generate an access token for the account. It is long-lived: valid for 60 days and renewable.
5. Check it from this folder (the token is never printed):

   ```powershell
   $env:IG_TOKEN = "<the token>"; npm run ig:check
   ```

   It reports whether posts, captions, hashtags and album pictures come through, and shows the
   newest tagged post as the site would read it. A day later, run
   `npm run ig:check -- --refresh` to see whether renewing the token changes its value.
6. In the GitHub repository: **Settings → Secrets and variables → Actions → New repository
   secret**, name `IG_TOKEN`, value the token.
7. Only if step 5 said the refresh returns a **new** value: create a fine-grained personal access
   token for this one repository with *Secrets: Read and write*, and save it as the secret
   `GH_SECRETS_PAT`. The sync uses it to store the renewed Instagram token. That token itself
   expires (GitHub allows up to a year), so put a reminder in a calendar.

After that the **Sync Instagram** workflow runs every day at 05:17 UTC and can be started by hand
from the Actions tab. Each run shows a summary: how many posts were published, which were skipped
and why.

What protects the site if something goes wrong:

- If Instagram cannot be read, a picture cannot be downloaded, or the result suddenly has no posts
  or fewer than half, the run **fails without changing anything** and opens an issue in the
  repository. The site keeps showing what it showed before.
- If that drop is real (many posts were untagged on purpose), start the workflow by hand with
  **force** ticked.
- Pictures are downloaded into `media/` at sync time. Instagram's own picture addresses expire and
  are never stored or shown.
- Without a token the workflow still runs and simply publishes the folder posts.

## Fonts

**Farsi: Cinema Dots** (MaryamSoft), from the supplied `CinemaDots.ttf`, compressed to
`content/fonts/CinemaDots.woff2` (19 KB). It is used for all Farsi text, on both pages. It has one
weight, so it is declared for every weight (`"weight": "100 900"`): bold headings use the same
letters instead of an artificially thickened copy. Its letters are drawn about a quarter smaller
than usual for their size, so it is shown 25% larger (`"sizeAdjust": "125%"`); that keeps Farsi
lines about as wide as they were with the previous face. It has no Latin letters; English text in
a Farsi line falls through to the English face.

**Licence:** the font file says "Copyright (c) 2015 by MaryamSoft.com. All rights reserved." and
carries no licence text. Serving it on a public website (and from a public repository) needs a
web licence from MaryamSoft; please confirm one is held.

**English:** open-licence stand-ins, installed with `npm` and served from the site itself:
Bricolage Grotesque (headings) and Instrument Sans (text). The intended heading face is **Molen
Friend**; only a screenshot was supplied, and the file that is free to download is a demo marked
for personal use only. To switch, put the `.woff2` file in `content/fonts/` and change
`site.config.json`:

```json
"enDisplay": { "family": "Molen Friend", "file": "content/fonts/MolenFriend.woff2", "weight": "400" }
```

To use a different Farsi text face for long text, change `fonts.fa` the same way (remove
`sizeAdjust` unless the new face also needs it). The font files must be `.woff2`; a font with
separate files per weight needs one entry per file, which is a small code change.

The big Persian lettering at the top is a drawing (outlines in `src/lockup.json`, taken from the
design, where it is drawn in Cinema Dots without its dots), not live text, so it does not change
with the font setting. The ten dots are placed by `src/slots.json`.

## Working on it locally

Needs Node 20 or newer.

```powershell
npm ci                 # once
npm run all            # read posts, read the resume, build dist/
npm run serve          # look at it: http://localhost:4173/portfolio/
npm test               # unit tests
npm run test:e2e       # browser tests at desktop, tablet and phone size (first time: npx playwright install chromium)
```

| Command | What it does |
|---|---|
| `npm run sync` | Reads `content/posts/` (and Instagram when `IG_TOKEN` is set), resizes pictures into `media/`, writes `data/portfolio.json`. |
| `npm run resume` | Reads `content/resume.pdf` into `data/resume.json` if it has text and looks right. |
| `npm run build` | Writes `dist/` and refuses to finish if the result fails the publishing checks. |
| `npm run check` | Runs those checks on an existing `dist/`. |
| `npm run serve` | Serves `dist/` under `/portfolio/`, like a GitHub project site, so a root-only link shows up as broken. |

`data/` and `media/` are generated but committed on purpose: the published site is built from
them, and they are the "last good" copy when a sync fails.

## Settings and fine-tuning

**`site.config.json`** holds the name, email, social links, the category list (each with its
hashtags and its English and Farsi label), the hashtags that mean "portfolio" and "top", and the
fonts. Add a category by adding a line to `categories`.

**`content/overrides.json`** (optional) adjusts single projects by id. The id is the folder name
for folder posts and `ig-<number>` for Instagram posts (shown in the sync summary).

```json
{
  "ig-17912345678901234": {
    "short": { "en": "Spring fest", "fa": "جشنواره بهار" },
    "category": "poster",
    "colors": { "dot": "#ee5226", "bg": "#ee5226", "fg": "#2a0e03", "accent": "#2a0e03" },
    "contain": [2],
    "hidden": false
  }
}
```

- `short`: the label on the dot, the index and the screen (the title is used otherwise).
- `colors`: `dot` is the dot on the lettering, `bg`/`fg` the project page and its text, `accent`
  the small line above the title. Keep text readable; the automatic colours always are.
- `contain`: pictures (counted from 1) to show whole on white instead of cropped to a circle: logos.
- `hidden`: `true` keeps a post off the site.

A folder post can carry `short`, `colors` and `contain` in its own `meta.json` too, plus `date`, `logo`
(a file in the folder shown as a small plate), `logoHeight`, and `alts` (a caption per picture,
`{ "en": [...], "fa": [...] }`). **`hidden` and `category` work only in `content/overrides.json`.**
`colors` also takes `dotInner` and `title`; both are used by projects here.

**The first picture is the cover.** It is the picture on the dot, the tile on the screen and the
first circle inside the project, always cut to a circle from the middle of a square. For a
logo, make the first picture a square (named `00.png` so it sorts first) with the mark in the
middle, on its own background colour, and small enough that the whole mark sits inside the
circle: keep it within about 40% of the side from the centre. Then set `colors.dot` to that
background colour, so the dot and its picture are one colour; when the background is white,
which would vanish on the page, use the mark's own colour instead.

## How it is put together

```
content/        what people edit: posts, resume PDF, Farsi resume, portrait, overrides
                process (drawings), mockups, fonts, assets
data/           generated: portfolio.json (all projects), resume.json
media/          generated: every picture as small WebP files named by content
src/            the page: template.mjs, pages.mjs (addresses), styles.css, app.js, sketch.js
                (drawings), i18n/, lockup.json, slots.json
scripts/        sync, resume, build, check, serve, ig-check, ig-refresh, make-process-*,
                make-mockups, make-phone-back; the logic is in lib/, the sources in adapters/
tests/          unit tests (*.test.mjs) and browser tests (e2e/)
.github/workflows/  deploy.yml (build and publish), sync.yml (daily Instagram sync)
```

- **Speed.** Each page is one HTML file with its text in it, one stylesheet and one script: about
  75 KB compressed together with 13 projects (measured on 2026-12-30: 22 + 11 + 42), not counting the three
  font files (about 90 KB, shown with a fallback until they arrive). When the page opens it
  requests exactly one project picture (3 to 8 KB). Hover previews load on hover (on a touch
  screen, the first tap on a dot is the hover; see "The dots"); the screen's
  pictures, the laptop lid and the table top (24 and 22 KB; never on a phone, which shows no
  table) load once the visitor starts scrolling towards the laptop, one page of ten at a time. A
  phone fetches the back of the phone instead (14 KB) once the page is quiet, as it shows as soon
  as the phone comes into view; not without 3D or with reduced motion, where the phone lies face up
  (a slow connection or data saving still gets it, as it is part of the first view). A project's pictures
  load when it is opened; full-size pictures load in the viewer. On a mouse device with a normal
  connection the hover previews are also fetched quietly once the page is idle; that is skipped
  when the browser reports a 2G class connection or data saving (a 3G class one counts as normal:
  mobile data often reports it). The browser tests check
  these counts.
  Measured locally with an emulated slow connection in Chromium (compressed as GitHub Pages
  does), before the table scene and the Cinema Dots font were added: first paint after about
  1.5 s at 400 kbit/s with 400 ms delay, and about 2.6 s at 150 kbit/s with 800 ms delay; a phone
  fetched 7 files, 152 KB in all, 116 KB of it fonts (now about 90 KB).
- **Languages.** `/` is Farsi and right-to-left; `/en/` is English. Every visitor gets the Farsi
  page first, whatever their browser's language, and the button in the header switches (keeping
  an open project open). Once `siteUrl` is set in `site.config.json`, each page also tells search
  engines that the Farsi page is the main one and the English page its translation. Which
  language sits at `/` is `MAIN_LANG` in `src/pages.mjs`. The
  lettering, the dots and the laptop are identical in both.
- **The dots.** Until a visitor points at, clicks, taps or holds a dot (or its entry in the
  index), a random dot with a project takes the small preview every three seconds and the one
  before it closes; the first such touch stops this for good. Holding a dot (mouse or finger,
  0.4 s) and moving drags it: the other dots, the background dots and the ink of the lettering
  make way, and it springs home when let go. Dragging opens nothing and does not stop the turns
  (with a mouse, the hover before it already has). A touch screen has no hover, so there the
  first tap on a dot (or holding it without moving) is the hover: the dot expands to its big
  picture and title, and stays so. A second tap (or press) on the dot, its picture or its title opens the project; a
  tap anywhere else closes the preview, and a tap on another dot moves it there. A mouse click
  and the keyboard open a dot in one step. A tapped preview near the edge of the screen moves in
  so it is never cut off (the mouse hover is left as designed).
- **The address and the Back button.** An open project's address ends in `#its-id`, so it can be
  shared. A project opened on the site adds one step to the browser's history: the browser's Back
  button (or a phone's back gesture) closes it and returns to the home page, also from a picture
  open full size, and Forward opens it again. Moving to another project replaces that step, so
  Back still goes home; closing a project with its button or Escape takes the step back, so no
  extra step is left. A link to a project from elsewhere keeps the usual behaviour: Back returns
  to where the visitor came from (browsers skip a step a page adds before the visitor has touched
  it, so a home page put behind such a link would not hold). Back pressed while a project is
  opening or closing is followed the moment that ends, before anything else can be chosen; and
  if the tab's history holds nothing before the project's step, closing it just sets the home
  page's address.
- **Choosing a category on the screen.** When the projects have more than one category, the top of
  the open screen offers All and each category that has a project, in the order of
  `site.config.json`: chips on the laptop, a dropdown on the phone. Choosing one shows only its
  projects, filling the screen's places in order (projects from later screens move up to the
  first), ten to a screen, with the arrows only when there is more than one screen. To make room,
  the laptop's circles are drawn at 92% of their size and 7% lower; the phone's sit 9% lower. The
  choice takes clicks once every dot has landed, and goes back to All (and the first screen) as
  the visitor scrolls up and the dots rise back to the name, so the ten dots always fly to and
  from their own circles.
- **The phone.** On narrow screens the phone lies face down at first, showing its back with four
  of the lid's stickers, and turns over as the page scrolls, before its screen lights and the
  dots fall into it. Its page arrows sit beside it and the page count above it.
- **Motion.** Visitors who ask their device for reduced motion get the open laptop without the
  spin (the phone face up), still dots, no turns, no caught or falling dots, no pause and instant
  transitions.
- **Browsers.** The layout needs container queries, so: Chrome and Edge 105+, Firefox 110+,
  Safari 16+. The browser tests pass in Chromium, Firefox and WebKit at desktop, tablet and phone
  size (`E2E_BROWSERS=chromium,webkit,firefox npm run test:e2e`). **Real Safari has not been
  checked:** the WebKit build that runs on Windows cannot draw CSS 3D at all, so there the laptop
  was tested only in its flat form. Please open the site once on an iPhone or a Mac and scroll to
  the laptop. A browser that cannot draw 3D gets the screen alone, flat on the table seen from
  above, instead of the laptop.
- **The laptop scene** (from the design): the closed laptop turns on a wooden table with a
  notebook, a pencil, a sticker sheet and a cup of coffee; then the camera drops, the lid opens,
  and the whole table comes closer until the screen nearly fills the view and the keyboard runs
  off the bottom (on a landscape screen). The sticker sheet carries the colours of the projects
  on the dots. The laptop is laid out once at its final size and shrunk
  with a transform until the end of the scroll, where the scale is exactly 1: the screen is sharp
  when it fills the view, and the zoom costs no layout on each frame.
- **The dots are caught at the top, then fall into the screen.** As the name scrolls up, each
  dot that has a project rises with it until it touches a line just under the top edge of the
  view, and is caught there while the name scrolls on. Dots that would overlap roll sideways
  until they touch, so they wait in one row, tops on the line, in the order of the name. As the
  lid opens (the phone's screen lights up), each falls from the row and becomes its circle on
  page 1 of the screen; its picture shows as it lands. All of it follows the scroll, so scrolling
  back up runs it backwards and the dots return to the name. Coming-soon dots stay in the name, and
  a dot held in the hand is caught only once it is let go.
  The screen takes clicks once every dot has landed. The line and the gap between the dots are
  `lineY` and `ROW_EDGE`/`ROW_GAP` in `src/app.js`. A dot reached with the Tab key while it waits at the top brings the name back down, so it is seen in its place.
- **The pause before the resume.** Once the screen is fully open, it stays in view for one more
  screen-height of scrolling before the resume comes up. The length is `--hold` on `.n3-track`
  in `src/styles.css` (`100cqh` = one screen); the script reads it from there.

## Open points

- **Instagram access is untested** against the real account (see [Instagram](#instagram)). Until
  a token is added the site runs on the folder posts.
- **The resume reader was built against a test PDF** in the same layout, because no text PDF of
  the real resume exists yet. The first real export should be checked: run `npm run resume` and
  compare `data/resume.json`.
- **Skill levels** in `data/resume.json` (4, 4 and 2.5 out of 5) were read by eye from the picture.
- **Farsi text** (project descriptions, picture captions, interface wording, resume) is a first
  draft for the designer to correct, as are the Farsi spellings of client names.
- **Many starter pictures are small** (about 460 to 600 pixels wide), taken from the design mock-up.
  The covers and the newer logo pictures are 800 to 1600.
  They are replaced by full-size pictures as the real posts are tagged.
- **Fonts:** a web licence for Cinema Dots needs confirming; the English heading face is a
  stand-in until a licensed Molen Friend file arrives (see [Fonts](#fonts)).
- On a phone, some dots of the lettering (2 and 3, 4 to 6, 9 and 10) sit close, so their slightly
  enlarged touch areas meet between them. The middle of every dot opens that dot (a browser test
  checks it); the index below the lettering is the easiest way on a small screen.
- The versions of the GitHub actions in `.github/workflows/` were current as far as known when
  written. If a run warns that an action is outdated, raise its version number.
