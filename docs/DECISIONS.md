# Decisions

What was decided, why, what was turned down, and what was reversed. Newest section last. Written on
2026-12-30 from the working plans, the commit messages and the recorded answers; later entries are
added as things change. "Asked" means the maintainer or Niousha asked for it; "our call" means the
builder chose it and said so.

Short hashes are commits: `git show <hash>` has the detail.

## The thinking behind the design

- **The dot is the idea.** In Persian design the dot of the pen is the unit of measure. Niousha's name
  in Persian has ten dots, so the ten dots are the ten featured projects. Almost everything on the
  home page follows from that: dots expand, take turns, can be dragged, get caught, fall, and become
  the first page of the laptop.
- **One continuous scroll tells the story:** her name, then her table and laptop, then her work, then
  her resume. Movement follows the scroll, so scrolling back runs it backwards.
- **She keeps it up to date without code.** Content is text files and pictures; the site is rebuilt
  from them.
- **It must open on a slow connection.** Plain HTML, small files, and project pictures only when they
  are about to be seen.
- **Honesty in the work shown.** Mockups say they are mockups. Drawings of the process follow what she
  did. A guess is written down as a guess.

## 2026-12-01: the foundation

| Decision | Why | Turned down |
|---|---|---|
| Version 4 of the design canvas is the look (asked) | Named in the first request | The canvas's other versions |
| Plain HTML, CSS and JS, one Node build script | Fast, free to host, little to maintain | A framework, a site generator |
| Projects come from **Instagram** through the official API (asked, after advice) | LinkedIn, the first idea, gives no official way to read a person's posts | LinkedIn; scraping |
| A folder per project works too (`content/posts/`) | Instagram access can fail; the site must not depend on it | Instagram only |
| Captions hold the text: `*تیتر:`, `*توضیحات:`, then `**English**` (asked) | She writes once, where she already posts | A separate admin tool |
| `**English**` rather than `##English##` (our call; both work) | Instagram turns `##English##` into a hashtag | |
| `#portfolio` publishes, `#topportfolio` marks for the dots (asked) | | |
| All ten dots are projects; empty ones say "coming soon" (asked) | Version 4 had nine projects and a resume dot | A resume dot |
| The resume section is read from the PDF (asked) | One file to update | |
| If the PDF has no text, the last good version stays | The PDF supplied is one flat picture | Reading the picture by OCR |
| An Instagram sync that finds nothing, or less than half, changes nothing | A failed fetch must not empty the site | |
| `data/` and `media/` are committed | They are the last good copy, and the site builds without a network | Building from Instagram each time |
| The publishing check refuses private or huge files, and addresses from the site's root | The site must work under any folder or domain | |

## 2026-12-02: the table scene and living dots

- **The laptop stands on a wooden table** with a notebook, pencil, stickers and coffee, and the camera
  moves in until the screen fills the view (asked, from the updated design). `10d2455`
- **Farsi font: Cinema Dots** (asked), shown 25% larger because its letters are small for their size.
  Its web licence is not confirmed.
- **The scene is laid out once and scaled**, instead of resized on each frame: late frames fell from
  40 to 11–18 in the measured stretch. `4412820`
- **The dots take turns** showing a small preview every three seconds until the visitor touches one
  (asked). `2ae048d`
- **A dot can be held and dragged**, and the other dots, the background and the ink make way.
  `b70cdc4`

## 2026-12-13: dots into the laptop, Farsi first

- **The dots fall into the screen** and become its first page, so page 1 is always the ten featured
  projects (asked). `4fa63b9`
- **The open screen stays for one more screen of scrolling** before the resume (asked): the resume
  seemed to cover it. `4fa63b9`
- **The dots are caught at the top edge first**, in one row, and fall when the lid opens (asked).
  `a901494`
- **Each project opens on its logo**, centred, and the dot takes the logo's background colour (asked).
  On a white background the dot takes the mark's own colour, or it would vanish. `e306410`
- **Farsi at the main address for everyone, English in `/en/`** (asked). This **reversed** the first
  plan, which had English at `/`. The visitor's browser language is not used. `5f9bd9e`
- **One folder per project with separate Farsi and English files, and a PDF per project,** was
  considered and dropped: the maintainer looked at the current format and found it simple enough.

## 2026-12-16: the phone

- **First tap expands a dot, second tap opens it** (asked, option chosen). A phone has no hover, and
  few people find a long press. `2405ef5`. A small "tap again to open" tip was added later (asked).
  `5362003`
- **Page arrows sit beside the phone,** not at the bottom, where the browser's bar covered them (asked,
  option chosen). `30110c1`
- **The phone starts face down with four of the lid's stickers,** then turns over (asked). `58ec937`
- **3G counts as a normal connection.** Mobile data often reports itself as 3G, so the stickers and
  the turns were missing on real phones. Only 2G and data saving go easy on data. `21b3677`, `e06a26b`
- **The browser's Back button closes a project** instead of leaving the site. `8b54568`
- **A category filter** on the laptop and phone screens. `3e44019`
- **Niousha's photo in the round head of the «م»** was added (asked) `9503d5b`, then **removed the same
  day** (asked; no reason was recorded) `ecb0a52`. Don't bring it back unless the maintainer asks.
  Two tests check that it is gone. The photo stays in the history on purpose; it is not
  private.
- **This repository is the source, a fork serves the site** (asked). Public, because free Pages needs
  it. Actions are off here, because every deploy would fail without Pages.

## 2026-12-19: how a logo was made

- **A drawing at the top of the project page** shows the thinking, not a pen tracing finished lines:
  writing, erasing, turning, new pages (asked). Drawn live by the page's own code.
  *Turned down:* a video (heavier, soft on big screens) and an animation library (about 250 KB).
- **Under ten seconds, by playing faster, not by cutting steps** (asked).
- **Tabesh (the swirl):** Niousha wrote تابش by hand in Kereshmeh style with a calligraphy marker,
  **strokes first and dots last**, then took the dots away and turned the word a quarter three times, which makes four words. `c6e1ca9`
- **The two Tabesh logos are two projects** (asked): Tabesh, and Tabesh Gold Gallery with the tag "AI
  Design", which took Watchtyme's place at 03. Watchtyme is hidden, not deleted. `6a8f094`
- **Tabesh Gold Gallery:** frame, table, name, then **the dots become sparkles at the end**. It was
  first built with the sparkles at the start and **corrected** (asked). `761f012`
- **Parastoo:** the dots of پ move onto its line and it turns upright; a frame of the studio's own reel,
  a dancer in a white skirt, becomes the circle; then both together (asked). `1ad5455`

## 2026-12-19: a project opens as a film

- **The first opening plays like a studio reel** (asked): the drawing, full screen; its sketches come
  out from behind the finished logo and become the background; the pieces land on it one by one; then
  it shrinks into the box at the top and the page follows. `5147dd9`
- **Projects without a drawing start at the pieces** (asked). This **replaced** an earlier choice to
  start them with the logo.
- **Once per visit, always skippable,** never by itself for people who asked for less motion (our
  call).
- **Mockups for the five logo projects** (asked). Drawn in HTML and CSS and photographed, not made from
  downloaded templates (our call: no licences, no downloads). They appear only in the film, labelled,
  and are never mixed with her real pieces. `ab86ddf`
- **Pieces land at random spots, on top of the earlier ones** (asked), instead of all in the middle.
  `13df3f7`

## 2026-12-30: handover

- **The README is the owner's guide, in Farsi** (asked). The English one became `docs/TECHNICAL.md`.
- **The plans and this log are in the repository** (asked), so work can continue without the earlier
  conversation. The conversation itself is not here: the repository is public.
- **Tests no longer insist on today's projects.** Trying out the guide showed that adding a mockup by
  hand, removing a drawing or a mockup, adding a Farsi resume PDF, or emptying a social link failed a
  test and so blocked publishing. Expected values now come from the content. The browser tests still
  name real projects; publishing doesn't run them.
- **A mockup's size is limited where it is made** (our call): `scripts/make-mockups.mjs` stops above
  150 KB. As a test it would have stopped the owner from adding a photo of her own.
- **A new agent read only the repository and answered questions about it.** What it found wrong or
  missing was corrected the same day, and the format of the drawings was written down in full.

## On hold: a page for making NFTs

**Status: stopped by the maintainer on 2026-12-30. Nothing was built. Don't build it unless the maintainer asks.**

*What was asked:* a page where a visitor uploads one or more pictures, names them, sets the owner's
wallet, and gets NFTs with an OpenSea link, at the lowest possible cost; and a contract-address field
per project that shows an "open on OpenSea" button.

*Answers given before it stopped:* the visitor's own wallet pays, so the page is open to everyone; it
lives on this site.

*What the research found (2026-12-25; prices move, so check again):*
- Possible on GitHub Pages alone, because the visitor's wallet pays. GitHub Actions can't act as the
  server; its terms rule that out.
- Base looked the best fit among the networks checked: by estimate, about half a US cent for one NFT
  and about one cent for ten. Not measured with a real mint.
- Pictures could go to Arweave through ArDrive Turbo, free up to 105 KiB each and 10 MiB in total.
  They would be public for good.
- Paying the fee for visitors (Coinbase Paymaster) would need a server to guard it.

*Never confirmed:* that OpenSea lists such NFTs by itself, and the form of its links. The first step
would be one real mint.

*Worries:* OpenSea's terms bar people in countries under US sanctions, which matters for visitors in
Iran. The page should not carry Niousha's name on what strangers publish.
