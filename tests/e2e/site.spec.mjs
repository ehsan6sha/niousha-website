// Browser tests. Each site under test is served from a sub-folder (/site/<name>/), the way a
// GitHub project site is, so an address that only works at the site root fails here.
import { test, expect } from '@playwright/test';

// The film a project opens with has tests of its own (film.spec.mjs). Here it is off, as if every
// project had already been seen in this visit, so a project opens straight onto its page.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { window.sessionStorage.setItem('n3-film', 'off'); } catch (err) { /* storage refused: the film plays */ } });
});

const isPhone = (info) => info.project.name.endsWith('phone');
/** The device shown at this width: the laptop on wide screens, the phone on narrow ones. */
const screenOf = (info) => (isPhone(info) ? '[data-n3="scr2"]' : '[data-n3="scr"]');
const hiddenScreenOf = (info) => (isPhone(info) ? '[data-n3="scr"]' : '[data-n3="scr2"]');
/** That device's page arrows and page count: on the laptop's screen, beside the phone. */
const pagerOf = (info) => (isPhone(info) ? '.n3-phpg' : '[data-n3="scr"]');

function watchMedia(page) {
  const urls = [];
  page.on('request', (r) => { if (r.url().includes('/media/')) urls.push(r.url()); });
  return urls;
}
function watchProblems(page) {
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('script error: ' + e.message));
  page.on('requestfailed', (r) => problems.push('request failed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(r.status() + ' ' + r.url()); });
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost')) problems.push('request left the site: ' + r.url()); });
  return problems;
}
/**
 * Scrolls the page's inner scroller: 0..1 runs through the opening of the laptop (1 = fully
 * open, at the start of the pause that follows), 'resume' goes to the resume.
 */
async function scrollTo(page, where) {
  await page.evaluate((w) => {
    const home = document.querySelector('[data-n3="home"]');
    const track = document.querySelector('[data-n3="track"]');
    const hold = document.querySelector('[data-n3="hold"]');
    const run = track.offsetHeight - home.clientHeight - (hold ? hold.offsetHeight : 0);
    if (w === 'resume') home.scrollTop = document.querySelector('[data-n3="resume"]').offsetTop;
    else home.scrollTop = track.offsetTop + run * w;
  }, where);
  await page.waitForTimeout(350);
}
/**
 * Clicks a page arrow, then takes the mouse off it and waits for its hover growth to settle. An arrow
 * still growing is "not stable" to Playwright, and its retry scrolls the arrow into view; the arrow sits
 * on the stuck laptop scene, so that scroll moves the page back up into the falling dots.
 */
async function pressArrow(page, arrow) {
  await arrow.click();
  await page.mouse.move(0, 0);
  await expect(arrow).toHaveCSS('scale', 'none');
}
const worldOpen = (page, id) => expect(page.locator(`.n3-world.n3-open[data-world="${id}"]`)).toBeVisible();
// open and finished opening: the close button has the focus (a project ignores clicks while it opens)
const worldReady = async (page, id) => { await worldOpen(page, id); await expect(page.locator('[data-n3="close"]')).toBeFocused(); };
const homeInert = (page) => page.locator('[data-n3="home"]');
// The page at the main address is the Farsi one, which writes its numbers in Farsi digits.
const faNum = (s) => s.replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

test.describe('loading', () => {
  for (const lang of ['', 'en/']) {
    test(`the ${lang ? 'English' : 'Farsi'} page loads with no errors, no missing files and nothing fetched from other sites`, async ({ page }) => {
      const problems = watchProblems(page);
      await page.goto('real/' + lang);
      await page.waitForTimeout(1200);
      await scrollTo(page, 1);
      await scrollTo(page, 'resume');
      await page.waitForTimeout(600);
      expect(problems).toEqual([]);
    });
  }

  test('when the page opens, exactly one project image is requested', async ({ page }) => {
    // Counted over 2.5 seconds from the first picture's request, not from the end of loading: the
    // next dot's preview is fetched ahead for its turn 3 seconds after the script starts (which is
    // after that first request), by design, and a page that finishes loading late (slow connection,
    // busy machine) would otherwise reach past that.
    let first = 0;
    const media = [];
    page.on('request', (r) => {
      if (!r.url().includes('/media/')) return;
      if (!first) first = Date.now();
      if (Date.now() - first < 2500) media.push(r.url());
    });
    // a slow first picture, so the page finishes loading late
    await page.route('**/media/*-s320.webp', async (route) => { await new Promise((r) => setTimeout(r, 2000)); await route.continue(); });
    await page.goto('n23/');
    await page.waitForTimeout(1500);
    expect(media).toHaveLength(1);
  });

  test('on a touch device, while the page sits idle, only the previews of the dots taking turns are fetched', async ({ page }, info) => {
    test.skip(!isPhone(info), 'the idle warm-up of hover previews only exists on devices with a mouse');
    const media = watchMedia(page);
    await page.goto('n23/');
    await page.waitForTimeout(8000);
    // the first dot, the dot whose turn came at about 5 s, and the one fetched ahead for about 8 s
    expect(media.length).toBeLessThanOrEqual(4);
    const previews = await page.locator('.n3-dot .n3-pv').evaluateAll((els) => els.map((e) => e.getAttribute('srcset') || e.getAttribute('data-srcset')).join(' '));
    for (const url of media) expect(previews).toContain(url.split('/site/n23/')[1]);
  });

  // Mobile data often reports a 3G class connection; only 2G counts as slow (and data saving, below).
  test('on a phone on a 3G class connection the dots take turns, fetching each preview ahead, as on any other connection', async ({ page }, info) => {
    test.skip(!isPhone(info), 'the turns are checked on a touch device');
    await page.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: '3g', saveData: false }) }); });
    const media = watchMedia(page);
    await page.goto('n23/');
    await page.waitForTimeout(8000);
    expect(media.length).toBeGreaterThanOrEqual(2);
  });

  test('on a phone on a 2G class connection the turns fetch nothing', async ({ page }, info) => {
    test.skip(!isPhone(info), 'the turns are checked on a touch device');
    await page.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: '2g', saveData: false }) }); });
    const media = watchMedia(page);
    await page.goto('n23/');
    await page.waitForTimeout(8000);
    expect(media).toHaveLength(1);
  });

  test('on a connection the browser reports as slow (2G), hover previews are not fetched ahead of time', async ({ page }, info) => {
    test.skip(isPhone(info), 'the idle warm-up only exists on devices with a mouse');
    for (const type of ['2g', 'slow-2g']) {
      await page.addInitScript((t) => { Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: t, saveData: false }) }); }, type);
      const media = watchMedia(page);
      await page.goto('n23/');
      await page.waitForTimeout(8500);
      expect(media, type).toHaveLength(1);
    }
  });

  test('with data saving switched on, hover previews are not fetched ahead of time', async ({ page }, info) => {
    test.skip(isPhone(info), 'the idle warm-up only exists on devices with a mouse');
    await page.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: '4g', saveData: true }) }); });
    const media = watchMedia(page);
    await page.goto('n23/');
    await page.waitForTimeout(8500);
    expect(media).toHaveLength(1);
  });

  test('hovering a dot loads that dot\'s preview', async ({ page }, info) => {
    test.skip(isPhone(info), 'hover needs a mouse');
    const media = watchMedia(page);
    await page.goto('n23/');
    await page.waitForTimeout(1200);
    const before = media.length;
    await page.locator('.n3-dot[data-dot="4"]').hover();
    await expect(page.locator('.n3-dot[data-dot="4"] .n3-pv')).toHaveAttribute('data-done', '1');
    await expect.poll(() => media.length).toBeGreaterThan(before);
  });
});

test.describe('the ten dots', () => {
  test('there are ten dots; with three projects, seven say coming soon', async ({ page }) => {
    await page.goto('n3/');
    await expect(page.locator('.n3-dot')).toHaveCount(10);
    await expect(page.locator('.n3-dot[data-soon]')).toHaveCount(7);
  });

  test('with no projects at all the page still works and every dot says coming soon', async ({ page }) => {
    const problems = watchProblems(page);
    await page.goto('n0/');
    await expect(page.locator('.n3-dot[data-soon]')).toHaveCount(10);
    await scrollTo(page, 1);
    expect(problems).toEqual([]);
  });

  test('an empty dot shows its coming-soon preview and opens nothing', async ({ page }) => {
    await page.goto('n3/');
    await page.waitForTimeout(2400);
    // Dot 7 stands alone in the lettering; dots 9 and 10 sit so close that on a phone their touch areas overlap.
    const dot = page.locator('.n3-dot[data-dot="7"]');
    await dot.click({ force: true });
    await expect(dot).toHaveClass(/is-hot/);
    await expect(dot.locator('.n3-soon')).toBeVisible();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect(homeInert(page)).not.toHaveAttribute('inert', '');
  });

  /** A point in the name's area that is plain page: no dot, button or link under it. */
  const emptySpot = (page) => page.evaluate(() => {
    const r = document.querySelector('.n3-lock').getBoundingClientRect();
    for (let y = r.top + 4; y < r.bottom; y += 6) {
      for (let x = 4; x < 40; x += 6) {
        // clear of anything to press by a finger's width too: a browser moves a touch that lands
        // near a button onto that button (such as the × of the tap-again tip)
        const clear = [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16], [12, 12], [-12, 12], [12, -12], [-12, -12]].every(([dx, dy]) => {
          const el = document.elementFromPoint(x + dx, y + dy);
          return !el || !el.closest('button, a, [data-dot], [data-n3="hint"]');
        });
        const el = document.elementFromPoint(x, y);
        if (el && clear) return { x: Math.round(x), y: Math.round(y) };
      }
    }
    return null;
  });
  /** Which dot shows its preview, and whether at the small size; sampled `times` times, `gap` ms apart. */
  const sampleHot = async (page, times, gap) => {
    const seen = [];
    for (let i = 0; i < times; i++) {
      seen.push(await page.evaluate(() => {
        const hot = [...document.querySelectorAll('.n3-dot.is-hot')].map((d) => d.getAttribute('data-dot'));
        return { hot, small: document.querySelector('.n3-root').hasAttribute('data-hold') };
      }));
      if (i < times - 1) await page.waitForTimeout(gap);
    }
    return seen;
  };

  test('left alone, a different dot takes the small preview every three seconds, one at a time', async ({ page }) => {
    await page.goto('n9/');
    await page.waitForTimeout(3500);
    const seen = await sampleHot(page, 4, 3000); // about 3.5, 6.5, 9.5 and 12.5 s after opening
    for (const s of seen) {
      expect(s.hot).toHaveLength(1); // the dot before it has closed
      expect(s.small).toBe(true); // the small size the first dot shows, not the full one
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i].hot[0]).not.toBe(seen[i - 1].hot[0]);
    const real = await page.locator('.n3-dot:not([data-soon])').evaluateAll((els) => els.map((e) => e.getAttribute('data-dot')));
    for (const s of seen) expect(real).toContain(s.hot[0]); // only dots with a project take turns
  });

  test('pointing at a dot stops the turns for good', async ({ page }, info) => {
    test.skip(isPhone(info), 'pointing needs a mouse');
    await page.goto('n9/');
    await page.waitForTimeout(6000);
    await page.locator('.n3-dot[data-dot="7"]').hover();
    await page.waitForTimeout(400);
    await page.mouse.move(5, 5); // away, onto the header
    await page.waitForTimeout(1200);
    const seen = await sampleHot(page, 4, 2000);
    for (const s of seen) expect(s.hot).toEqual([]);
  });

  test('pointing at the dot whose turn it is gives it the full preview, which closes when the mouse leaves', async ({ page }, info) => {
    test.skip(isPhone(info), 'pointing needs a mouse');
    await page.goto('n9/');
    await page.waitForTimeout(5800); // the second dot has had its turn
    const [now] = (await sampleHot(page, 1, 0))[0].hot;
    await page.locator(`.n3-dot[data-dot="${now}"]`).hover({ force: true });
    await page.waitForTimeout(300);
    const during = (await sampleHot(page, 1, 0))[0];
    expect(during).toEqual({ hot: [now], small: false });
    await page.mouse.move(5, 5);
    await page.waitForTimeout(1200);
    expect((await sampleHot(page, 1, 0))[0].hot).toEqual([]);
  });

  test('holding a finger on a dot stops the turns for good', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.goto('n9/');
    await page.waitForTimeout(2500);
    const cdp = await page.context().newCDPSession(page);
    const r = await page.locator('.n3-dot[data-dot="7"] .n3-fill').boundingBox();
    const p = { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(600);
    // the held dot stays expanded until the next tap; a tap on empty page closes it
    const empty = await emptySpot(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [empty] });
    await page.waitForTimeout(60);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(1000);
    const seen = await sampleHot(page, 4, 2000);
    for (const s of seen) expect(s.hot).toEqual([]);
  });

  test('visitors who ask for less motion get no turns: the first dot keeps its preview', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(1000);
    const seen = await sampleHot(page, 3, 3500);
    for (const s of seen) expect(s.hot).toEqual(['1']);
  });

  // A touch screen has no hover, so the first tap on a dot is the hover: it expands the dot to the
  // full preview with its label. A second tap on it (or on its big picture) opens the project; a tap
  // anywhere else closes the preview, or moves it to the dot tapped.
  const touchPad = async (page) => {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: p.x, y: p.y }] });
    return {
      centre: async (sel) => { const r = await page.locator(sel).boundingBox(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; },
      tap: async (p) => { await touch('touchStart', p); await page.waitForTimeout(60); await touch('touchEnd', p); await page.waitForTimeout(500); },
      hold: async (p, after = 500) => { await touch('touchStart', p); await page.waitForTimeout(800); await touch('touchEnd', p); await page.waitForTimeout(after); },
      // a finger dragged up or down the page, as when scrolling
      swipe: async (p, dy) => {
        await touch('touchStart', p);
        for (let i = 1; i <= 6; i++) { await touch('touchMove', { x: p.x, y: Math.round(p.y + (dy * i) / 6) }); await page.waitForTimeout(16); }
        await touch('touchEnd', p);
        await page.waitForTimeout(500);
      },
    };
  };
  /** The dot showing the full preview (not the small one of a turn), or null. */
  const fullHot = (page) => page.evaluate(() => {
    const d = document.querySelector('.n3-dot.is-hot');
    return d && !document.querySelector('.n3-root').hasAttribute('data-hold') ? d.getAttribute('data-dot') : null;
  });

  test('on a touch screen a tap expands a dot like a mouse hover; it stays until a tap elsewhere, and a second tap opens it', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.emulateMedia({ reducedMotion: 'reduce' }); // dots at rest, so the finger lands where measured
    await page.goto('n9/');
    await page.waitForTimeout(800);
    const pad = await touchPad(page);
    const opened = page.locator('.n3-world.n3-open');

    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    await expect(opened).toHaveCount(0); // the first tap opens nothing
    expect(await fullHot(page)).toBe('7'); // it shows the full preview
    const tag = page.locator('.n3-dot[data-dot="7"] .n3-tag');
    await expect(tag).toBeVisible(); // with its label, inside the view
    await expect(tag).toHaveCSS('opacity', '1');
    const tb = await tag.boundingBox();
    expect(tb.x).toBeGreaterThanOrEqual(0);
    expect(tb.x + tb.width).toBeLessThanOrEqual(page.viewportSize().width);
    await page.waitForTimeout(3000);
    expect(await fullHot(page)).toBe('7'); // and keeps it: no timer closes it

    await pad.tap(await pad.centre('.n3-dot[data-dot="3"] .n3-fill'));
    await expect(opened).toHaveCount(0);
    expect(await fullHot(page)).toBe('3'); // a tap on another dot moves the preview there

    await pad.swipe(await emptySpot(page), -40);
    expect(await fullHot(page)).toBe('3'); // scrolling leaves it
    await page.evaluate(() => { document.querySelector('[data-n3="home"]').scrollTop = 0; });
    await page.waitForTimeout(400);

    await pad.tap(await emptySpot(page));
    await expect(page.locator('.n3-dot.is-hot')).toHaveCount(0); // a tap on plain page closes it
    await expect(opened).toHaveCount(0);

    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    expect(await fullHot(page)).toBe('7');
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    await worldOpen(page, await page.locator('.n3-dot[data-dot="7"]').getAttribute('data-k')); // the second tap opens it
  });

  // The second tap is easy to miss, so a finger's first tap also shows a small tip beside the
  // expanded dot: tap again to open. Its × hides it for the rest of the visit; so does opening a
  // project with a second tap (the visitor has found out). A mouse never sees it.
  const TIP = { fa: 'برای باز کردن، دوباره بزنید', en: 'Tap again to open' };
  const apart = (a, b) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
  test('on a touch screen the first tap shows a small tip beside the dot to tap again, which its × closes', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(800);
    const pad = await touchPad(page);
    const tip = page.locator('[data-n3="hint"]');
    await expect(tip).toBeHidden(); // nothing before a tap
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    expect(await fullHot(page)).toBe('7');
    await expect(tip).toBeVisible();
    const lang = await page.evaluate(() => document.documentElement.lang);
    await expect(tip).toContainText(TIP[lang.startsWith('fa') ? 'fa' : 'en']);
    // small and quiet, beside the preview, not over it or its label
    const look = await tip.evaluate((el) => { const s = getComputedStyle(el); return { size: parseFloat(s.fontSize), weight: parseInt(s.fontWeight, 10) }; });
    expect(look.size).toBeLessThanOrEqual(13);
    expect(look.weight).toBeLessThanOrEqual(500);
    const tb = await tip.boundingBox();
    expect(tb.height).toBeLessThanOrEqual(40);
    for (const part of ['.n3-big', '.n3-tag']) expect(apart(tb, await page.locator(`.n3-dot[data-dot="7"] ${part}`).boundingBox()), part).toBe(true);
    // the tip moves with the preview to another dot
    await pad.tap(await pad.centre('.n3-dot[data-dot="3"] .n3-fill'));
    expect(await fullHot(page)).toBe('3');
    await expect(tip).toBeVisible();
    for (const part of ['.n3-big', '.n3-tag']) expect(apart(await tip.boundingBox(), await page.locator(`.n3-dot[data-dot="3"] ${part}`).boundingBox()), part).toBe(true);
    // its × hides the tip and leaves the preview as it is
    const x = tip.locator('[data-n3="hintx"]');
    await expect(x).toHaveAttribute('aria-label', /.+/);
    const xb = await x.boundingBox();
    expect(Math.min(xb.width, xb.height)).toBeGreaterThanOrEqual(24);
    await pad.tap(await pad.centre('[data-n3="hintx"]'));
    await expect(tip).toBeHidden();
    expect(await fullHot(page)).toBe('3');
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    // and it stays hidden for the rest of the visit
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    expect(await fullHot(page)).toBe('7');
    await expect(tip).toBeHidden();
  });

  test('the tip goes away with the preview, and once a second tap has opened a project it does not come back', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(800);
    const pad = await touchPad(page);
    const tip = page.locator('[data-n3="hint"]');
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    await expect(tip).toBeVisible();
    await pad.tap(await emptySpot(page));
    await expect(page.locator('.n3-dot.is-hot')).toHaveCount(0);
    await expect(tip).toBeHidden(); // closed with the preview
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    await expect(tip).toBeVisible();
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    await worldOpen(page, await page.locator('.n3-dot[data-dot="7"]').getAttribute('data-k'));
    await expect(tip).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await page.waitForTimeout(900);
    await pad.tap(await pad.centre('.n3-dot[data-dot="3"] .n3-fill'));
    expect(await fullHot(page)).toBe('3');
    await expect(tip).toBeHidden(); // the visitor has found the second tap
  });

  test('a mouse never sees the tap-again tip', async ({ page }, info) => {
    test.skip(isPhone(info), 'pointing needs a mouse');
    await page.goto('n9/');
    await page.waitForTimeout(800);
    await page.locator('.n3-dot[data-dot="7"]').hover({ force: true });
    await page.waitForTimeout(400);
    await expect(page.locator('.n3-dot[data-dot="7"]')).toHaveClass(/is-hot/);
    await expect(page.locator('[data-n3="hint"]')).toBeHidden();
  });

  test('on a phone a tapped dot keeps its picture and its label inside the screen, even a dot at the edge', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    test.setTimeout(120000); // every dot, at two sizes
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const size of [null, { width: 320, height: 568 }]) {
      if (size) await page.setViewportSize(size);
      await page.goto('n9/');
      await page.waitForTimeout(800);
      const pad = await touchPad(page);
      const W = page.viewportSize().width;
      // dots with a project whose centre a finger can reach (on the smallest screen the tiniest
      // dots are close enough for a neighbour's touch area to cover them)
      const dots = await page.$$eval('.n3-dot', (els) => els.filter((e) => {
        const f = e.querySelector('.n3-fill').getBoundingClientRect();
        const under = document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2);
        return !e.getAttribute('data-k').startsWith('soon-') && under && under.closest('[data-dot]') === e;
      }).map((e) => e.getAttribute('data-dot')));
      expect(dots).toContain('1'); // the dot nearest the edge
      for (const n of dots) {
        await pad.tap(await emptySpot(page)); // nothing expanded, and the dots back home
        await page.waitForTimeout(700);
        await pad.tap(await pad.centre(`.n3-dot[data-dot="${n}"] .n3-fill`));
        await page.waitForTimeout(300);
        expect(await fullHot(page), `dot ${n} at ${W}px`).toBe(n);
        for (const part of ['.n3-big', '.n3-tag']) {
          const b = await page.locator(`.n3-dot[data-dot="${n}"] ${part}`).boundingBox();
          expect(b.x, `${part} of dot ${n} at ${W}px`).toBeGreaterThanOrEqual(0);
          expect(b.x + b.width, `${part} of dot ${n} at ${W}px`).toBeLessThanOrEqual(W);
        }
        // the tap-again tip too, beside them, not over them
        const tip = await page.locator('[data-n3="hint"]').boundingBox();
        expect(tip, `tip of dot ${n} at ${W}px`).not.toBeNull();
        expect(tip.x, `tip of dot ${n} at ${W}px`).toBeGreaterThanOrEqual(0);
        expect(tip.x + tip.width, `tip of dot ${n} at ${W}px`).toBeLessThanOrEqual(W);
        expect(tip.y, `tip of dot ${n} at ${W}px`).toBeGreaterThanOrEqual(0);
        for (const part of ['.n3-big', '.n3-tag']) {
          const b = await page.locator(`.n3-dot[data-dot="${n}"] ${part}`).boundingBox();
          const off = tip.x >= b.x + b.width || tip.x + tip.width <= b.x || tip.y >= b.y + b.height || tip.y + tip.height <= b.y;
          expect(off, `tip over ${part} of dot ${n} at ${W}px`).toBe(true);
        }
      }
    }
  });

  test('on a touch screen a tap on the big picture of the expanded dot opens its project, even beyond the dot itself', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(800);
    const pad = await touchPad(page);
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    expect(await fullHot(page)).toBe('7');
    await page.waitForTimeout(400); // the picture finishes growing
    const fill = await page.locator('.n3-dot[data-dot="7"] .n3-fill').boundingBox();
    const big = await page.locator('.n3-dot[data-dot="7"] .n3-big').boundingBox();
    // a point on the picture, well outside the small dot
    const p = { x: Math.round(big.x + big.width / 2), y: Math.round(big.y + big.height * 0.82) };
    expect(p.y).toBeGreaterThan(fill.y + fill.height + 4);
    await pad.tap(p);
    await worldOpen(page, await page.locator('.n3-dot[data-dot="7"]').getAttribute('data-k'));
  });

  test('on a touch screen a tap on the title of the expanded dot opens its project too', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(800);
    const pad = await touchPad(page);
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    expect(await fullHot(page)).toBe('7');
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-tag'));
    await worldOpen(page, await page.locator('.n3-dot[data-dot="7"]').getAttribute('data-k'));
  });

  test('on a touch screen a quick tap right after a long press opens the project', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(800);
    const pad = await touchPad(page);
    const p = await pad.centre('.n3-dot[data-dot="7"] .n3-fill');
    await pad.hold(p, 150); // the finger lifts, and taps again at once
    expect(await fullHot(page)).toBe('7');
    await pad.tap(p);
    await worldOpen(page, await page.locator('.n3-dot[data-dot="7"]').getAttribute('data-k'));
  });

  test('on a touch screen a longer press on a dot already expanded by a tap opens it, as a tap would', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(800);
    const pad = await touchPad(page);
    const p = await pad.centre('.n3-dot[data-dot="7"] .n3-fill');
    await pad.tap(p);
    expect(await fullHot(page)).toBe('7');
    await pad.hold(p);
    await worldOpen(page, await page.locator('.n3-dot[data-dot="7"]').getAttribute('data-k'));
  });

  test('a mouse hover keeps the preview where the design puts it, even at the edge of a narrow window: only a finger\'s preview moves in', async ({ page }, info) => {
    test.skip(!info.project.name.endsWith('desktop'), 'a mouse, in a narrow desktop window');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(800);
    await page.locator('.n3-dot[data-dot="1"]').hover({ force: true });
    await page.waitForTimeout(300);
    expect(await fullHot(page)).toBe('1');
    expect(await page.locator('.n3-dot[data-dot="1"]').evaluate((el) => el.style.getPropertyValue('--nx'))).toBe('');
  });

  test('on a touch screen a long press also expands the dot, and the next tap opens it; a dot showing a turn expands on the first tap', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.emulateMedia({ reducedMotion: 'reduce' }); // no turns: the first dot keeps the small preview
    await page.goto('n9/');
    await page.waitForTimeout(800);
    const pad = await touchPad(page);
    const opened = page.locator('.n3-world.n3-open');

    expect(await page.evaluate(() => document.querySelector('.n3-root').hasAttribute('data-hold'))).toBe(true);
    await pad.tap(await pad.centre('.n3-dot[data-dot="1"] .n3-fill'));
    await expect(opened).toHaveCount(0); // the small preview grows to the full one; nothing opens
    expect(await fullHot(page)).toBe('1');

    await pad.hold(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    await expect(opened).toHaveCount(0); // lifting the finger opens nothing
    await page.waitForTimeout(2600);
    expect(await fullHot(page)).toBe('7'); // and the preview stays
    await pad.tap(await pad.centre('.n3-dot[data-dot="7"] .n3-fill'));
    await worldOpen(page, await page.locator('.n3-dot[data-dot="7"]').getAttribute('data-k'));
  });

  const boxCentre = (page, n) => page.locator(`.n3-dot[data-dot="${n}"]`).evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  test('holding a dot with the mouse and moving it drags it, pushing its neighbour and the ink aside; let go, it springs home', async ({ page }, info) => {
    test.skip(isPhone(info), 'this one uses a mouse');
    await page.goto('n9/');
    await page.waitForTimeout(2500);
    const home5 = await boxCentre(page, 5), home4 = await boxCentre(page, 4);
    await page.mouse.move(home5.x, home5.y);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.move(home5.x - 60, home5.y + 120, { steps: 4 }); // a quick, long move: the pointer runs ahead of the dot
    await page.waitForTimeout(400);
    // the dot itself is carried, not its big preview (which a mouse over a dot would normally show)
    await expect(page.locator('.n3-dot[data-dot="5"]')).not.toHaveClass(/is-hot/);
    await expect(page.locator('.n3-dot[data-dot="5"] .n3-big')).toHaveCSS('opacity', '0');
    await page.mouse.move(home4.x, home4.y, { steps: 12 }); // onto its neighbour's place
    await page.waitForTimeout(600);
    expect(gap(await boxCentre(page, 5), home4)).toBeLessThan(6); // it follows the mouse
    await expect(page.locator('.n3-dot[data-dot="5"]')).not.toHaveClass(/is-hot/);
    expect(gap(await boxCentre(page, 4), home4)).toBeGreaterThan(10); // the neighbour made way
    expect(await page.locator('.n3-ink path[filter]').count()).toBeGreaterThan(0); // the ink is pushed aside
    await page.mouse.up();
    await page.mouse.move(5, 5); // away, so no dot is hovered (a hovered dot's preview pushes its neighbours)
    await page.waitForTimeout(2200);
    expect(gap(await boxCentre(page, 5), home5)).toBeLessThan(1.5); // back home
    expect(gap(await boxCentre(page, 4), home4)).toBeLessThan(1.5);
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0); // letting go opened nothing
    await expect(page.locator('.n3-ink path[filter]')).toHaveCount(0); // once it has settled (a busy machine takes longer)
  });

  test('on a touch screen a dot can be held and dragged too, without scrolling the page, and the turns carry on', async ({ page, browserName }, info) => {
    test.skip(!isPhone(info) || browserName !== 'chromium', 'real touch input is sent through Chromium on the phone size');
    await page.goto('n9/');
    await page.waitForTimeout(1300);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(p.x), y: Math.round(p.y) }] });
    // Dot 7 has no close neighbours, so no other dot's turn can push it while this runs.
    const home7 = await boxCentre(page, 7);
    const target = { x: home7.x - 90, y: home7.y + 50 };
    await touch('touchStart', home7);
    await page.waitForTimeout(600);
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', { x: home7.x + (target.x - home7.x) * i / 10, y: home7.y + (target.y - home7.y) * i / 10 });
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(500);
    expect(gap(await boxCentre(page, 7), target)).toBeLessThan(8);
    expect(await page.locator('[data-n3="home"]').evaluate((el) => el.scrollTop)).toBe(0); // the page did not scroll
    await touch('touchEnd', target);
    await page.waitForTimeout(2000);
    expect(gap(await boxCentre(page, 7), home7)).toBeLessThan(1.5); // back home
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await page.waitForTimeout(2500);
    const [s] = await sampleHot(page, 1, 0);
    expect(s.hot).toHaveLength(1); // a dot has its turn again: dragging did not stop the turns
    expect(s.small).toBe(true);
  });

  test('the middle of every dot belongs to that dot, even where dots sit close together', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); // dots at rest, not bobbing
    await page.goto('n9/');
    await page.waitForTimeout(600);
    const owners = await page.evaluate(() => [...document.querySelectorAll('.n3-dot')].map((d) => {
      const r = d.querySelector('.n3-fill').getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const owner = hit && hit.closest('.n3-dot');
      return owner ? owner.getAttribute('data-dot') : null;
    }));
    expect(owners).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });

  test('with more than ten projects the dots carry the latest ten tagged top', async ({ page }) => {
    await page.goto('n23/');
    const ids = await page.locator('.n3-dot').evaluateAll((els) => els.map((e) => e.getAttribute('data-k')));
    expect(ids).toEqual(['fx-2', 'fx-4', 'fx-6', 'fx-8', 'fx-10', 'fx-12', 'fx-14', 'fx-16', 'fx-18', 'fx-20']);
  });

  test('the lettering sits in exactly the same place in English and in Farsi', async ({ page }) => {
    const boxes = async (url) => {
      await page.goto(url);
      return page.evaluate(() => {
        const lock = document.querySelector('.n3-lock').getBoundingClientRect();
        return [...document.querySelectorAll('.n3-wb')].map((w) => { const r = w.getBoundingClientRect(); return [r.x - lock.x, r.y - lock.y, r.width, r.height].map(Math.round); });
      });
    };
    expect(await boxes('n9/en/')).toEqual(await boxes('n9/'));
  });
});

test.describe('opening a project', () => {
  test('a dot opens its project; Escape returns to the lettering and to that dot', async ({ page }) => {
    await page.goto('n9/');
    await page.waitForTimeout(2600);
    await page.locator('.n3-dot[data-dot="2"]').click({ force: true });
    await worldOpen(page, 'fx-2');
    await expect(homeInert(page)).toHaveAttribute('inert', '');
    await expect(page.locator('[data-n3="close"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(homeInert(page)).not.toHaveAttribute('inert', '');
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect(page.locator('.n3-dot[data-dot="2"]')).toBeFocused();
  });

  test('an entry in the index opens its project', async ({ page }) => {
    await page.goto('n9/');
    await page.waitForTimeout(600);
    await page.locator('.n3-it[data-k="fx-3"]').click();
    await worldOpen(page, 'fx-3');
    await expect(page.locator('.n3-world.n3-open .n3-wtitle')).toHaveText('پروژه 3');
  });

  test('a link to a project opens that project straight away', async ({ page }) => {
    await page.goto('n9/#fx-4');
    await worldOpen(page, 'fx-4');
    await expect(page.locator('.n3-world.n3-open .n3-wtitle')).toHaveText('پروژه 4');
  });

  // The browser's Back button closes an open project and stays on the site; Forward opens it again.
  test('the browser\'s Back button closes an open project and returns to the home page, and Forward opens it again', async ({ page }) => {
    await page.goto('n9/');
    await page.waitForTimeout(600);
    const home = page.url();
    await page.locator('.n3-it[data-k="fx-3"]').click();
    await worldReady(page, 'fx-3');
    expect(await page.evaluate(() => location.hash)).toBe('#fx-3');
    await page.goBack();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect(homeInert(page)).not.toHaveAttribute('inert', '');
    expect(page.url()).toBe(home);
    await page.goForward();
    await worldOpen(page, 'fx-3');
  });

  test('moving between projects and then pressing Back returns to the home page, not to the project before', async ({ page }) => {
    await page.goto('n9/');
    await page.waitForTimeout(600);
    const home = page.url();
    await page.locator('.n3-it[data-k="fx-3"]').click();
    await worldReady(page, 'fx-3');
    await page.locator('.n3-mini[data-k="fx-5"]').click(); // the dock, on every device
    await worldReady(page, 'fx-5');
    expect(await page.evaluate(() => location.hash)).toBe('#fx-5');
    await page.goBack();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    expect(page.url()).toBe(home);
  });

  test('Back pressed while a project is still opening closes it once it has opened', async ({ page }) => {
    await page.goto('n9/');
    await page.waitForTimeout(600);
    await page.locator('.n3-it[data-k="fx-3"]').click();
    await page.goBack();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0, { timeout: 4000 });
    await expect(homeInert(page)).not.toHaveAttribute('inert', '');
    expect(await page.evaluate(() => location.hash)).toBe('');
  });

  test('another project chosen the moment an opening that Back was pressed during ends does not take the home page\'s place in history', async ({ page }) => {
    await page.goto('about:blank');
    await page.goto('n9/');
    await page.waitForTimeout(600);
    const home = page.url();
    // The instant the opening ends, a quick visitor picks another project in the dock.
    await page.evaluate(() => {
      const w = document.querySelector('.n3-world[data-world="fx-3"]');
      const mo = new MutationObserver(() => {
        if (w.style.clipPath !== 'none') return;
        mo.disconnect();
        window.__chose = true;
        document.querySelector('.n3-mini[data-k="fx-5"]').click();
      });
      mo.observe(w, { attributes: true, attributeFilter: ['style'] });
    });
    await page.locator('.n3-it[data-k="fx-3"]').click();
    await page.evaluate(() => history.back()); // at once, well within the opening (page.goBack() may wait it out)
    await expect.poll(() => page.evaluate(() => window.__chose === true)).toBe(true);
    // Back wins: the project closes and the home page keeps its own step, with the step before the site behind it.
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0, { timeout: 4000 });
    await page.waitForTimeout(400);
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    expect(page.url()).toBe(home);
    await page.goBack();
    await expect.poll(() => page.url()).toBe('about:blank');
  });

  test('closing a project with nothing before it in the tab\'s history sets the home page\'s address instead of stepping back', async ({ page }) => {
    await page.goto('n9/');
    // a tab whose history holds only this project's step (as a browser may restore a lone tab)
    await page.evaluate(() => history.replaceState({ n3: 'fx-3' }, '', '#fx-3'));
    await page.reload();
    await worldReady(page, 'fx-3');
    test.skip(await page.evaluate(() => history.length) !== 1, 'this browser keeps a step before the first page');
    await page.locator('[data-n3="close"]').click();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
    await expect(page.locator('.n3-lock')).toBeVisible();
  });

  test('Back pressed while a picture is open full size closes the picture and the project', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); // keeps the bubbles still so they can be clicked
    await page.goto('n9/');
    await page.waitForTimeout(600);
    await page.locator('.n3-it[data-k="fx-8"]').click();
    await worldReady(page, 'fx-8');
    await page.locator('.n3-world.n3-open .n3-b[data-b="1"]').click();
    await expect(page.locator('[data-n3="view"]')).toHaveClass(/n3-open/);
    await page.goBack();
    await expect(page.locator('[data-n3="view"]')).not.toHaveClass(/n3-open/);
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect(homeInert(page)).not.toHaveAttribute('inert', '');
  });

  test('closing a project with its close button leaves no extra step: Back then leaves the site as it would have before', async ({ page }) => {
    await page.goto('about:blank');
    await page.goto('n9/');
    await page.waitForTimeout(600);
    await page.locator('.n3-it[data-k="fx-3"]').click();
    await worldReady(page, 'fx-3');
    await page.locator('[data-n3="close"]').click();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
    await page.goBack();
    await expect.poll(() => page.url()).toBe('about:blank');
  });

  test('a link to a project from elsewhere: Back returns to where the visitor came from, as with any link; closing it shows the home page', async ({ page }) => {
    await page.goto('about:blank');
    await page.goto('n9/#fx-4');
    await worldReady(page, 'fx-4');
    await page.locator('[data-n3="close"]').click();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
    await expect(page.locator('.n3-lock')).toBeVisible();
    await page.goBack();
    await expect.poll(() => page.url()).toBe('about:blank');
  });

  test('reloading an open project keeps one step back to the home page, not two', async ({ page }) => {
    await page.goto('about:blank'); // a step before the site (Firefox does not count the first blank page)
    await page.goto('n9/');
    await page.waitForTimeout(600);
    const home = page.url();
    await page.locator('.n3-it[data-k="fx-3"]').click();
    await worldReady(page, 'fx-3');
    await page.reload();
    await worldReady(page, 'fx-3');
    await page.goBack();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    expect(page.url()).toBe(home);
    await page.goBack();
    await expect.poll(() => page.url()).not.toBe(home); // the step before the site, not a second home page
  });
  test('the pictures of a project load only when the project is opened', async ({ page }) => {
    const media = watchMedia(page);
    await page.goto('n9/');
    await page.waitForTimeout(800);
    expect(media.filter((u) => /-v\d+\.webp/.test(u))).toHaveLength(0);
    await page.locator('.n3-it[data-k="fx-8"]').click();
    await worldOpen(page, 'fx-8');
    await expect(page.locator('.n3-world.n3-open .n3-b img[data-done]')).toHaveCount(7);
    expect(media.filter((u) => /-v\d+\.webp/.test(u))).toHaveLength(0); // full-size files still wait for the viewer
  });

  // The arrow key pointing back is the left one on the English page and the right one on the
  // right-to-left Farsi page.
  for (const [lang, num, back] of [['', faNum, 'ArrowRight'], ['en/', String, 'ArrowLeft']]) {
    test(`a picture opens full size; arrows move through the set; Escape closes the picture, then the project (${lang ? 'English' : 'Farsi'})`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' }); // keeps the bubbles still so they can be clicked
      await page.goto(`n9/${lang}#fx-8`);
      await worldOpen(page, 'fx-8');
      await page.locator('.n3-world.n3-open .n3-b[data-b="1"]').click();
      const view = page.locator('[data-n3="view"]');
      await expect(view).toHaveClass(/n3-open/);
      await expect(page.locator('[data-n3="vimg"]')).toHaveAttribute('src', /-v\d+\.webp$/);
      await expect(page.locator('[data-n3="vcount"]')).toHaveText(num('2 / 7'));
      await page.locator('[data-n3="vnext"]').click();
      await expect(page.locator('[data-n3="vcount"]')).toHaveText(num('3 / 7'));
      await page.keyboard.press(back);
      await expect(page.locator('[data-n3="vcount"]')).toHaveText(num('2 / 7'));
      await page.keyboard.press('Escape');
      await expect(view).not.toHaveClass(/n3-open/);
      await worldOpen(page, 'fx-8');
      await page.keyboard.press('Escape');
      await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    });
  }

  test('closing a picture and opening another straight away leaves the second one open', async ({ page }) => {
    await page.goto('n9/#fx-8');
    await worldOpen(page, 'fx-8');
    const press = (n) => page.evaluate((i) => document.querySelector(`.n3-world.n3-open [data-b="${i}"]`).click(), n);
    const view = page.locator('[data-n3="view"]');
    await press(1);
    await expect(view).toHaveClass(/n3-open/);
    await page.waitForTimeout(900);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120); // the first picture is still closing
    await press(2);
    await page.waitForTimeout(1400);
    await expect(view).toHaveClass(/n3-open/);
    await expect(page.locator('[data-n3="vcount"]')).toHaveText(faNum('3 / 7'));
    await expect(page.locator('[data-n3="vclose"]')).toBeVisible();
  });

  test('Escape closes a project opened from a direct link, before anything has been clicked', async ({ page }) => {
    await page.goto('n9/#fx-4');
    await worldOpen(page, 'fx-4');
    await page.keyboard.press('Escape');
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect(homeInert(page)).not.toHaveAttribute('inert', '');
  });

  test('the page behind is out of reach from the moment a project starts to open', async ({ page }) => {
    await page.goto('n9/');
    await page.waitForTimeout(600);
    await page.locator('.n3-it[data-k="fx-3"]').click();
    await expect(homeInert(page)).toHaveAttribute('inert', '', { timeout: 400 });
  });

  test('while a picture is open full size, the project behind it is out of reach of the keyboard', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/#fx-8');
    await worldOpen(page, 'fx-8');
    const world = page.locator('.n3-world.n3-open');
    await world.locator('.n3-b[data-b="0"]').click();
    await expect(world).toHaveAttribute('inert', '');
    await page.keyboard.press('Escape');
    await expect(world).not.toHaveAttribute('inert', '');
    await expect(world.locator('.n3-b[data-b="0"]')).toBeFocused();
  });

  test('pressing next and then previous in a hurry leaves the dock pointing at the project that is open', async ({ page }, info) => {
    test.skip(isPhone(info), 'the dock arrows are hidden on a phone');
    await page.goto('n23/#fx-1');
    await worldOpen(page, 'fx-1');
    await page.evaluate(() => { document.querySelector('[data-n3="nextw"]').click(); document.querySelector('[data-n3="prevw"]').click(); });
    await page.waitForTimeout(1600);
    const open = await page.evaluate(() => decodeURIComponent(location.hash.slice(1)));
    await worldOpen(page, open);
    await expect(page.locator('.n3-mini.is-current')).toHaveAttribute('data-k', open);
  });

  test('every one of 23 projects can be reached with the dock arrows, each exactly once', async ({ page }, info) => {
    test.skip(isPhone(info), 'the dock arrows are hidden on a phone; the dock buttons are tested separately');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n23/#fx-1');
    await worldOpen(page, 'fx-1');
    const seen = ['fx-1'];
    for (let i = 0; i < 22; i++) {
      await page.locator('[data-n3="nextw"]').click();
      await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash.slice(1)))).not.toBe(seen[seen.length - 1]);
      seen.push(await page.evaluate(() => decodeURIComponent(location.hash.slice(1))));
    }
    expect(new Set(seen).size).toBe(23);
    await page.locator('[data-n3="nextw"]').click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#fx-1');
  });

  test('the dock shows ten projects at a time and marks the open one', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n23/#fx-13');
    await worldOpen(page, 'fx-13');
    await expect(page.locator('.n3-mini:not([hidden])')).toHaveCount(10);
    await expect(page.locator('.n3-mini.is-current')).toHaveAttribute('data-k', 'fx-13');
    await page.locator('.n3-mini[data-k="fx-17"]').click();
    await worldOpen(page, 'fx-17');
  });

  test('the dock fits inside the screen', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n23/#fx-1');
    await worldOpen(page, 'fx-1');
    await page.waitForTimeout(1200);
    const box = await page.locator('.n3-dock').boundingBox();
    const width = page.viewportSize().width;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  });
});

test.describe('the laptop or phone screen', () => {
  test('its pictures load only once it comes near, and only for the device that is shown', async ({ page }, info) => {
    await page.goto('n23/');
    await page.waitForTimeout(700);
    const shown = screenOf(info);
    await expect(page.locator(`${shown} .n3-tile img[data-done]`)).toHaveCount(0);
    await scrollTo(page, 0.7);
    await expect(page.locator(`${shown} .n3-tile[data-page="0"] img[data-done]`)).toHaveCount(10);
    await expect(page.locator(`${shown} .n3-tile[data-page="2"] img[data-done]`)).toHaveCount(0);
    await expect(page.locator(`${hiddenScreenOf(info)} .n3-tile img[data-done]`)).toHaveCount(0);
  });

  test('the lid, the keyboard deck and the table top are fetched only once the laptop comes near, and never on a phone', async ({ page }, info) => {
    const scenery = [];
    page.on('request', (r) => { if (/\/assets\/(lid|deck|table)\.webp$/.test(r.url())) scenery.push(r.url().split('/').pop()); });
    await page.goto('n9/');
    await page.waitForTimeout(1500);
    expect(scenery).toEqual([]);
    await scrollTo(page, 0.2);
    await page.waitForTimeout(800);
    // A browser that cannot draw 3D shows the screen flat on the table, never the closed lid or the keyboard.
    const flat = await page.locator('.n3-root').evaluate((el) => el.classList.contains('n3-flat'));
    if (isPhone(info)) expect(scenery).toEqual([]);
    else expect(scenery.sort()).toEqual(flat ? ['table.webp'] : ['deck.webp', 'lid.webp', 'table.webp']);
  });

  // The phone lies face down at first, its back covered in stickers from the laptop lid, and turns
  // over as the page scrolls, before its screen lights.
  const phoneFace = (page) => page.evaluate(() => {
    const shown = (sel) => { const s = getComputedStyle(document.querySelector(sel)); return s.visibility === 'visible' && s.opacity !== '0' && s.display !== 'none'; };
    const ph = document.querySelector('.n3-ph');
    const m = /rotateY\(([-\d.]+)deg\)/.exec(ph.style.transform);
    return { back: shown('.n3-phb'), screen: shown('.n3-phs'), turn: m ? Math.round(Number(m[1])) : 0 };
  });
  const phoneBackRequests = (page) => {
    const got = [];
    page.on('request', (r) => { if (/\/assets\/phone-back\.webp$/.test(r.url())) got.push(r.url()); });
    return got;
  };

  test('on a phone the phone lies face down at first, showing its back, and turns over as the page scrolls', async ({ page }, info) => {
    test.skip(!isPhone(info), 'the phone is shown on narrow screens');
    await page.goto('n9/');
    const flat = await page.locator('.n3-root').evaluate((el) => el.classList.contains('n3-flat'));
    test.skip(flat, 'a browser that cannot draw 3D shows the phone face up');
    await scrollTo(page, 0);
    await page.waitForTimeout(300);
    expect(await phoneFace(page)).toEqual({ back: true, screen: false, turn: 180 });
    await expect(page.locator('.n3-phb img')).toHaveAttribute('src', /assets\/phone-back\.webp$/);
    await scrollTo(page, 0.12);
    await page.waitForTimeout(300);
    const early = await phoneFace(page);
    expect(early.back && !early.screen && early.turn > 0 && early.turn < 180, JSON.stringify(early)).toBe(true);
    await scrollTo(page, 0.26);
    await page.waitForTimeout(300);
    const late = await phoneFace(page);
    expect(!late.back && late.screen && late.turn > 0 && late.turn < 180, JSON.stringify(late)).toBe(true);
    await scrollTo(page, 0.4); // before the first dot falls, it lies face up
    await page.waitForTimeout(300);
    expect(await phoneFace(page)).toEqual({ back: false, screen: true, turn: 0 });
  });

  test('all through its turn the phone shows the side that faces the visitor: the back while it faces away, the screen after', async ({ page }, info) => {
    test.skip(!isPhone(info), 'the phone is shown on narrow screens');
    await page.goto('n9/');
    const flat = await page.locator('.n3-root').evaluate((el) => el.classList.contains('n3-flat'));
    test.skip(flat, 'a browser that cannot draw 3D shows the phone face up');
    await page.waitForTimeout(800);
    // The phone turns about its own centre, which sits on the line of sight (the perspective
    // origin), so it faces away exactly when its turned normal points away from the viewer: m33 < 0.
    const stops = await page.evaluate(async () => {
      const home = document.querySelector('[data-n3="home"]');
      const track = document.querySelector('[data-n3="track"]');
      const hold = document.querySelector('[data-n3="hold"]');
      const run = track.offsetHeight - home.clientHeight - (hold ? hold.offsetHeight : 0);
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const shown = (sel) => { const s = getComputedStyle(document.querySelector(sel)); return s.visibility === 'visible' && s.opacity !== '0'; };
      const out = [];
      for (let i = 2; i <= 38; i++) {
        home.scrollTop = track.offsetTop + run * (i / 100);
        await frame();
        const m33 = new DOMMatrix(getComputedStyle(document.querySelector('.n3-ph')).transform).m33;
        out.push({ p: i / 100, m33: Math.round(m33 * 1000) / 1000, back: shown('.n3-phb'), screen: shown('.n3-phs') });
      }
      return out;
    });
    const judged = stops.filter((s) => Math.abs(s.m33) >= 0.03); // edge on, either face is right
    const wrong = judged.filter((s) => s.back !== s.m33 < 0 || s.screen !== s.m33 > 0);
    expect(wrong, JSON.stringify(wrong)).toEqual([]);
    expect(judged.some((s) => s.m33 < 0) && judged.some((s) => s.m33 > 0), 'both sides are seen').toBe(true);
  });

  test('the back of the phone is fetched once the page is quiet, only where the phone is shown and can turn over', async ({ page }, info) => {
    const got = phoneBackRequests(page);
    await page.goto('n9/');
    await page.waitForTimeout(5000);
    const flat = await page.locator('.n3-root').evaluate((el) => el.classList.contains('n3-flat'));
    const wanted = isPhone(info) && !flat ? 1 : 0;
    expect(got).toHaveLength(wanted);
    await scrollTo(page, 0.2);
    await page.waitForTimeout(800);
    expect(got).toHaveLength(wanted);
  });

  test('visitors who ask for less motion get the phone face up, and its back is never fetched', async ({ page }, info) => {
    test.skip(!isPhone(info), 'the phone is shown on narrow screens');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const got = phoneBackRequests(page);
    await page.goto('n9/');
    await page.waitForTimeout(4500);
    await scrollTo(page, 0);
    await page.waitForTimeout(500);
    expect(got).toEqual([]);
    expect(await phoneFace(page)).toEqual({ back: false, screen: true, turn: 0 });
  });

  // The back is part of the first thing a phone visitor sees, like the lid on a laptop, so a slow
  // connection (mobile data often reports 3G) or data saving still gets it (14 KB).
  for (const [name, conn] of [['a 3G class connection', { effectiveType: '3g', saveData: false }], ['data saving', { effectiveType: '4g', saveData: true }]]) {
    test(`on ${name} the back of the phone still shows its stickers`, async ({ page }, info) => {
      test.skip(!isPhone(info), 'the phone is shown on narrow screens');
      await page.addInitScript((c) => { Object.defineProperty(navigator, 'connection', { configurable: true, get: () => c }); }, conn);
      const got = phoneBackRequests(page);
      await page.goto('n9/');
      const flat = await page.locator('.n3-root').evaluate((el) => el.classList.contains('n3-flat'));
      test.skip(flat, 'a browser that cannot draw 3D shows the phone face up');
      await scrollTo(page, 0);
      await expect.poll(() => got.length, { timeout: 8000 }).toBe(1);
      await expect.poll(() => page.locator('.n3-phb img').evaluate((img) => img.complete && img.naturalWidth > 0), { timeout: 8000 }).toBe(true);
    });
  }

  test('at the end of the scroll the open screen nearly fills the view and the keyboard runs off the bottom', async ({ page }, info) => {
    test.skip(isPhone(info), 'the phone has no keyboard');
    await page.goto('n9/');
    await scrollTo(page, 1);
    const flat = await page.locator('.n3-root').evaluate((el) => el.classList.contains('n3-flat'));
    const view = page.viewportSize();
    const screen = await page.locator('[data-n3="scr"]').boundingBox();
    expect(screen.width).toBeGreaterThan(view.width * 0.6);
    expect(screen.y).toBeGreaterThan(0); // the top of the screen is not cut off
    expect(screen.y + screen.height).toBeLessThan(view.height);
    // On a landscape screen the keyboard runs off the bottom; on a tall one (the tablet) it stays in view.
    if (!flat && info.project.name.endsWith('desktop')) {
      // the keys fill the half of the deck photo nearest the hinge
      const deck = await page.locator('.n3-deck').boundingBox();
      expect(deck.y + deck.height * 0.5).toBeGreaterThan(view.height);
    }
  });

  test('the table carries the stickers, the notebook and the cup, and the sticker sheet has the project colours', async ({ page }, info) => {
    test.skip(isPhone(info), 'the table is only shown with the laptop');
    await page.goto('n3/');
    await scrollTo(page, 0);
    for (const sel of ['.n3-nb', '.n3-pen', '.n3-sheet']) await expect(page.locator(sel)).toBeVisible();
    await expect(page.locator('.n3-sheet i:not(.n3-off)')).toHaveCount(3);
    await expect(page.locator('[data-n3="table"]')).toHaveCSS('background-image', /table\.webp/);
  });

  test('once open, the screen is big enough to use, whether or not the browser can draw 3D', async ({ page }, info) => {
    await page.goto('n9/');
    await scrollTo(page, 1);
    const box = await page.locator(screenOf(info)).boundingBox();
    const view = page.viewportSize();
    expect(box.height).toBeGreaterThan(200);
    expect(box.width).toBeGreaterThan(view.width * 0.4);
    if (!isPhone(info)) expect(box.width / box.height).toBeLessThan(2.3); // a screen, not a thin strip
    const tile = await page.locator(`${screenOf(info)} .n3-tile:not([hidden])`).first().boundingBox();
    expect(Math.abs(tile.width - tile.height)).toBeLessThan(tile.width * 0.12); // a circle, not a squashed one
  });

  test('23 projects are shown ten to a page, and the arrows walk through all three pages', async ({ page }, info) => {
    await page.goto('n23/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    const g = page.locator(pagerOf(info));
    const visibleTiles = s.locator('.n3-tile:not([hidden])');
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('1 / 3'));
    await expect(visibleTiles).toHaveCount(10);
    await expect(g.locator('[data-pg="-1"]')).toBeDisabled();
    await pressArrow(page, g.locator('[data-pg="1"]'));
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('2 / 3'));
    await expect(visibleTiles).toHaveCount(10);
    // page 1 holds the ten projects on the dots (tagged top); page 2 starts with the newest of the rest
    await expect(visibleTiles.first()).toHaveAttribute('data-k', 'fx-1');
    await pressArrow(page, g.locator('[data-pg="1"]'));
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('3 / 3'));
    await expect(visibleTiles).toHaveCount(3);
    await expect(g.locator('[data-pg="1"]')).toBeDisabled();
    await expect(s.locator(`.n3-tile[data-page="2"] img[data-done]`)).toHaveCount(3);
    await pressArrow(page, g.locator('[data-pg="-1"]'));
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('2 / 3'));
  });

  test('a project on a later page opens from its tile', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n23/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    await page.locator(pagerOf(info)).locator('[data-pg="1"]').click();
    await s.locator('.n3-tile[data-k="fx-15"]').click();
    await worldOpen(page, 'fx-15');
  });

  test('ten projects fit one page, so there are no page arrows', async ({ page }, info) => {
    await page.goto('n10/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    await expect(s.locator('.n3-tile:not([hidden])')).toHaveCount(10);
    await expect(page.locator(pagerOf(info)).locator('[data-pg="1"]')).toBeHidden();
  });

  test('eleven projects need a second page', async ({ page }, info) => {
    await page.goto('n11/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    const g = page.locator(pagerOf(info));
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('1 / 2'));
    await g.locator('[data-pg="1"]').click();
    await expect(s.locator('.n3-tile:not([hidden])')).toHaveCount(1);
  });

  test('on a phone the page arrows sit beside the phone and the page count above it, all in view, even on a short screen', async ({ page }, info) => {
    test.skip(!isPhone(info), 'the phone is shown on narrow screens only');
    const g = page.locator('.n3-phpg');
    for (const size of [null, { width: 390, height: 650 }, { width: 320, height: 568 }]) {
      if (size) await page.setViewportSize(size);
      const view = page.viewportSize();
      const at = `at ${view.width}×${view.height}`;
      await page.goto('n23/');
      await scrollTo(page, 0.62); // the dots are still falling: the arrows cannot be pressed yet
      await expect(g.locator('[data-pg="1"]'), at).toBeHidden();
      await scrollTo(page, 1);
      await expect(g.locator('[data-pg="1"]'), at).toBeVisible();
      await page.waitForTimeout(400); // the arrows fade in
      const box = (sel) => page.locator(sel).boundingBox();
      const phone = await box('[data-n3="ph"]');
      const back = await box('.n3-phpg [data-pg="-1"]');
      const next = await box('.n3-phpg [data-pg="1"]');
      const count = await box('.n3-phpg [data-n3="pgcount"]');
      const cap = await box('[data-n3="cap"]');
      const inView = (b) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.width <= view.width + 0.5 && b.y + b.height <= view.height + 0.5;
      expect(inView(phone), `${at}: the whole phone is in view`).toBe(true);
      for (const [name, b] of [['back arrow', back], ['next arrow', next], ['page count', count]]) expect(inView(b), `${at}: the ${name} is in view`).toBe(true);
      // one arrow on each side of the phone, outside it, about halfway up, big enough for a finger
      const [left, right] = back.x < next.x ? [back, next] : [next, back];
      expect(left.x + left.width, `${at}: left arrow outside the phone`).toBeLessThanOrEqual(phone.x + 0.5);
      expect(right.x, `${at}: right arrow outside the phone`).toBeGreaterThanOrEqual(phone.x + phone.width - 0.5);
      for (const b of [left, right]) {
        expect(Math.abs(b.y + b.height / 2 - (phone.y + phone.height / 2)), `${at}: halfway up the phone`).toBeLessThan(phone.height * 0.1);
        expect(Math.min(b.width, b.height), `${at}: big enough to tap`).toBeGreaterThanOrEqual(44);
      }
      // the count between the caption and the phone
      expect(count.y + count.height, `${at}: count above the phone`).toBeLessThanOrEqual(phone.y + 0.5);
      expect(count.y, `${at}: count below the caption`).toBeGreaterThanOrEqual(cap.y + cap.height - 0.5);
      // and they work
      await pressArrow(page, g.locator('[data-pg="1"]'));
      await expect(g.locator('[data-n3="pgcount"]'), at).toHaveText(faNum('2 / 3'));
    }
  });

  test('no two circles on a page overlap', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n23/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    for (const pageNo of [0, 1]) {
      const circles = await s.locator('.n3-tile:not([hidden])').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; }));
      expect(circles).toHaveLength(10);
      for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
          const d = Math.hypot(circles[i].x - circles[j].x, circles[i].y - circles[j].y);
          expect(d, `page ${pageNo + 1}: circles ${i + 1} and ${j + 1}`).toBeGreaterThan(circles[i].r + circles[j].r);
        }
      }
      if (pageNo === 0) await page.locator(pagerOf(info)).locator('[data-pg="1"]').click();
    }
  });
});

test.describe('choosing a category on the screen', () => {
  // The 23-project site has logos (3, 6, 9, ...), posters (1, 4, 7, ...) and branding (2, 5, 8, ...),
  // spread over its three screens.
  const LOGOS = ['fx-3', 'fx-6', 'fx-9', 'fx-12', 'fx-15', 'fx-18', 'fx-21'];
  const BRANDING = ['fx-2', 'fx-5', 'fx-8', 'fx-11', 'fx-14', 'fx-17', 'fx-20', 'fx-23'];
  const control = (info) => (isPhone(info) ? '[data-n3="catsel"]' : '[data-n3="cats"]');
  const choose = async (page, info, key) => {
    if (isPhone(info)) await page.locator('[data-n3="catsel"]').selectOption(key);
    else await page.locator(`[data-n3="cats"] .n3-cat[data-cat="${key}"]`).click();
  };
  const shown = (page, info) => page.locator(`${screenOf(info)} .n3-tile:not([hidden])`).evaluateAll((els) => els.map((e) => e.getAttribute('data-k')));
  const places = (page, info, sel) => page.locator(`${screenOf(info)} ${sel}`).evaluateAll((els) => els.map((e) => ['--tx', '--ty', '--tw'].map((v) => e.style.getPropertyValue(v)).join(' ')));
  const chosen = (page, info) => (isPhone(info)
    ? page.locator('[data-n3="catsel"]').inputValue()
    : page.locator('[data-n3="cats"] .n3-cat[aria-pressed="true"]').getAttribute('data-cat'));
  const sorted = (a) => [...a].sort();

  test('the open screen offers All and each category, with All chosen: chips on the laptop, a dropdown on the phone', async ({ page }, info) => {
    await page.goto('n23/');
    await scrollTo(page, 1);
    await expect(page.locator(control(info))).toBeVisible();
    if (isPhone(info)) await expect(page.locator('[data-n3="catsel"] option')).toHaveCount(4);
    else await expect(page.locator('[data-n3="cats"] .n3-cat')).toHaveCount(4);
    expect(await chosen(page, info)).toBe('');
  });

  test('choosing a category shows only its projects; those from later screens move up to fill the first, in the screen\'s own places', async ({ page }, info) => {
    await page.goto('n23/');
    await scrollTo(page, 1);
    const g = page.locator(pagerOf(info));
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('1 / 3'));
    const firstScreen = await shown(page, info);
    const firstPlaces = await places(page, info, '.n3-tile:not([hidden])');
    await choose(page, info, 'logo');
    expect(sorted(await shown(page, info))).toEqual(sorted(LOGOS)); // three of them were on the second and third screens
    expect(await places(page, info, '.n3-tile:not([hidden])')).toEqual(firstPlaces.slice(0, LOGOS.length));
    await expect(g.locator('[data-n3="pgcount"]')).toBeHidden(); // they all fit one screen: no arrows, no count
    await expect(page.locator(`${screenOf(info)} .n3-tile:not([hidden]) img[data-done]`)).toHaveCount(LOGOS.length);
    expect(await chosen(page, info)).toBe('logo');
    await choose(page, info, '');
    await expect(g.locator('[data-n3="pgcount"]')).toBeVisible();
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('1 / 3'));
    expect(await shown(page, info)).toEqual(firstScreen);
    expect(await places(page, info, '.n3-tile:not([hidden])')).toEqual(firstPlaces);
  });

  test('a new choice starts at its first screen, wherever the visitor had paged to', async ({ page }, info) => {
    await page.goto('n23/');
    await scrollTo(page, 1);
    const g = page.locator(pagerOf(info));
    await pressArrow(page, g.locator('[data-pg="1"]'));
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('2 / 3'));
    await choose(page, info, 'branding');
    await expect(g.locator('[data-n3="pgcount"]')).toBeHidden();
    expect(sorted(await shown(page, info))).toEqual(sorted(BRANDING));
    await expect(page.locator(screenOf(info))).not.toHaveClass(/n3-mirror/); // the first screen's layout
  });

  test('scrolling back up as the dots rise to the name brings back All and the first screen, and the dots land in their own circles again', async ({ page }, info) => {
    await page.goto('n23/');
    await scrollTo(page, 1);
    const firstScreen = await shown(page, info);
    await choose(page, info, 'logo');
    await scrollTo(page, 0.75); // mid-fall: every flying dot is heading for a circle that is shown
    expect(await chosen(page, info)).toBe('');
    const targets = await page.evaluate((sel) => [...document.querySelectorAll('.n3-fl.is-on')].map((f) => {
      const t = document.querySelector(`${sel} .n3-tile[data-k="${f.getAttribute('data-k')}"]`);
      return { k: f.getAttribute('data-k'), hidden: !t || t.hidden, page: t && t.getAttribute('data-page') };
    }), screenOf(info));
    expect(targets.length).toBeGreaterThan(0);
    for (const t of targets) expect(t, t.k).toEqual({ k: t.k, hidden: false, page: '0' });
    await scrollTo(page, 0.3);
    await scrollTo(page, 1);
    await expect.poll(() => shown(page, info)).toEqual(firstScreen);
    await expect(page.locator(`${screenOf(info)} .n3-tile.is-away`)).toHaveCount(0);
    await expect(page.locator('.n3-fl.is-on')).toHaveCount(0);
  });

  test('the choice cannot be made before the screen has opened and the dots have landed', async ({ page }, info) => {
    await page.goto('n23/');
    await scrollTo(page, 0.62);
    expect(await page.locator(control(info)).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    await scrollTo(page, 1);
    expect(await page.locator(control(info)).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('auto');
  });

  test('no circle on the open screen covers the choice of category, on any screen, and the chips fit in one row', async ({ page }, info) => {
    const sizes = isPhone(info) ? [null, { width: 320, height: 568 }] : [null];
    for (const size of sizes) {
      if (size) await page.setViewportSize(size);
      for (const url of ['n23/', 'real/', 'real/en/']) {
        await page.goto(url);
        await scrollTo(page, 1);
        const where = `${url}${size ? ` at ${size.width}x${size.height}` : ''}`;
        const box = page.locator(control(info));
        await expect(box, where).toBeVisible();
        if (!isPhone(info)) expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${where}: one row, nothing scrolled out`).toBe(true);
        const g = page.locator(pagerOf(info));
        const count = await g.locator('[data-n3="pgcount"]').isHidden() ? '1/1' : (await g.locator('[data-n3="pgcount"]').textContent()).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
        const screens = Number(count.split('/')[1]);
        for (let screen = 0; screen < screens; screen++) {
          if (screen) await pressArrow(page, g.locator('[data-pg="1"]'));
          const c = await box.boundingBox();
          const circles = await page.locator(`${screenOf(info)} .n3-tile:not([hidden]) .n3-tc`).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; }));
          expect(circles.length).toBeGreaterThan(0);
          for (const k of circles) {
            // the point of the control's box nearest the circle's centre lies outside the circle
            const nx = Math.max(c.x, Math.min(k.x, c.x + c.width)), ny = Math.max(c.y, Math.min(k.y, c.y + c.height));
            expect(Math.hypot(k.x - nx, k.y - ny) - k.r, `${where}, screen ${screen + 1}`).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }
  });

  test('the choice is kept when the window narrows from the laptop to the phone, and scrolling up and down again brings back All', async ({ page }, info) => {
    test.skip(isPhone(info), 'starts on the laptop');
    await page.goto('n23/');
    await scrollTo(page, 1);
    const firstLaptop = await shown(page, info);
    await choose(page, info, 'logo');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    await scrollTo(page, 1);
    await expect(page.locator('[data-n3="catsel"]')).toHaveValue('logo');
    const phoneShown = () => page.locator('[data-n3="scr2"] .n3-tile:not([hidden])').evaluateAll((els) => els.map((e) => e.getAttribute('data-k')));
    expect(sorted(await phoneShown())).toEqual(sorted(LOGOS));
    await scrollTo(page, 0.3);
    await scrollTo(page, 1);
    await expect(page.locator('[data-n3="catsel"]')).toHaveValue('');
    await expect.poll(phoneShown).toEqual(firstLaptop); // the same projects make the first screen on both
    await expect(page.locator('[data-n3="scr2"] .n3-tile.is-away')).toHaveCount(0);
    await expect(page.locator('.n3-fl.is-on')).toHaveCount(0);
  });
});

test.describe('the pause after the laptop opens', () => {
  test('once the screen is fully open it stays in view for most of a screen of scrolling before the resume comes up', async ({ page }, info) => {
    await page.goto('n9/');
    await scrollTo(page, 1);
    const view = page.viewportSize();
    await page.evaluate((dy) => { document.querySelector('[data-n3="home"]').scrollTop += dy; }, Math.round(view.height * 0.8));
    await page.waitForTimeout(350);
    const resumeTop = await page.locator('[data-n3="resume"]').evaluate((el) => el.getBoundingClientRect().top);
    expect(resumeTop).toBeGreaterThanOrEqual(view.height - 1);
    const s = await page.locator(screenOf(info)).boundingBox();
    expect(s.width).toBeGreaterThan(view.width * 0.4);
    expect(s.y + s.height / 2).toBeGreaterThan(0);
    expect(s.y + s.height / 2).toBeLessThan(view.height);
  });
});

test.describe('the dots fall into the screen', () => {
  /** Lets the dots drop into the lettering, then pauses every CSS animation so positions do not depend on timing. */
  const still = async (page) => {
    await page.waitForTimeout(600);
    // the last dots to drop in land later on a small screen
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.animationName === 'n3-drop').map((a) => a.finished)));
    // A dot reached by keyboard stops the dots taking turns for good (a preview opening pushes its
    // neighbours aside); leaving it closes its preview, and the dots spring back and stay put.
    await page.keyboard.press('Shift');
    await page.locator('.n3-dot:not([data-soon])').first().focus();
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(1500);
    await page.addStyleTag({ content: '*,*::before,*::after{animation-play-state:paused !important}' });
  };
  /**
   * In the page, for each stop (laptop progress p, or a scroll position px): scroll there, let the
   * page draw, and note where each project on a dot is drawn: the dot in the name ('d'), its
   * flying dot, caught at the top or falling ('f'), its circle on the first page of the screen
   * ('t'), or nowhere (null). `n` counts how many of the three are shown at once. `under` is where
   * the dot in the name is drawn, whether it is seen or not.
   */
  const sweep = (page, scrSel, stops) => page.evaluate(async ({ scrSel, stops }) => {
    const home = document.querySelector('[data-n3="home"]');
    const track = document.querySelector('[data-n3="track"]');
    const hold = document.querySelector('[data-n3="hold"]');
    const run = track.offsetHeight - home.clientHeight - (hold ? hold.offsetHeight : 0);
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const seen = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
    const keys = [...document.querySelectorAll('.n3-dot:not([data-soon])')].map((d) => d.getAttribute('data-k'));
    const out = [];
    for (const stop of stops) {
      home.scrollTop = stop.px !== undefined ? stop.px : Math.round(track.offsetTop + run * stop.p);
      // sent now as well, so the page has drawn this scroll position before it is measured,
      // whichever frame the browser sends its own scroll event in
      home.dispatchEvent(new Event('scroll'));
      await frames();
      const snap = { px: home.scrollTop, at: {}, n: {}, under: {} };
      for (const k of keys) {
        const d = document.querySelector(`.n3-dot[data-k="${k}"]`);
        const fill = d.querySelector('.n3-fill');
        const f = document.querySelector(`.n3-fl[data-k="${k}"]`);
        const t = document.querySelector(`${scrSel} .n3-tile[data-page="0"][data-k="${k}"]`);
        const fr = fill.getBoundingClientRect();
        const dotShown = seen(fill) && getComputedStyle(d).opacity !== '0' && fr.bottom > 0 && fr.top < innerHeight;
        // a circle still waiting for its dot is see-through (it stays reachable by keyboard)
        const tileShown = seen(t) && getComputedStyle(t).opacity !== '0';
        snap.n[k] = [dotShown, seen(f), tileShown].filter(Boolean).length;
        snap.under[k] = box(fill);
        snap.at[k] = seen(f) ? { kind: 'f', ...box(f) } : tileShown ? { kind: 't', ...box(t.querySelector('.n3-tc')) } : dotShown ? { kind: 'd', ...box(fill) } : null;
      }
      out.push(snap);
    }
    return out;
  }, { scrSel, stops });
  /** Scroll positions through the name (px) and then through the opening laptop (p). */
  const journey = async (page, heroSteps, lapSteps) => {
    const top = await page.evaluate(() => document.querySelector('[data-n3="track"]').offsetTop);
    return [
      ...Array.from({ length: heroSteps }, (_, i) => ({ px: Math.round((top * i) / heroSteps) })),
      ...Array.from({ length: lapSteps + 1 }, (_, i) => ({ p: i / lapSteps })),
    ];
  };

  test('as the name scrolls away its dots are caught at the top, wait there in a row, and fall into the screen as the lid opens', async ({ page }, info) => {
    test.setTimeout(150000); // dozens of scroll stops; a 3D frame drawn without a GPU is slow
    await page.goto('n9/');
    await still(page);
    const view = page.viewportSize();
    const dotX = await page.locator('.n3-dot:not([data-soon])').evaluateAll((els) => Object.fromEntries(els.map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('data-k'), r.left + r.width / 2]; })));
    const keys = Object.keys(dotX);
    expect(keys).toHaveLength(9); // the empty tenth dot has no project: it scrolls away with the name
    const stops = await journey(page, 24, 40);
    const shots = await sweep(page, screenOf(info), stops);
    for (const k of keys) {
      const kinds = shots.map((s) => (s.at[k] ? s.at[k].kind : '-')).join('');
      expect(kinds, k).toMatch(/^d+f+t+$/); // in the name, then caught and falling, then a circle on the screen
      expect(shots.every((s) => s.n[k] === 1), `${k} is drawn exactly once at every stop`).toBe(true);
      const flying = shots.map((s) => s.at[k]).filter((s) => s && s.kind === 'f');
      expect(flying[flying.length - 1].y, `${k} falls`).toBeGreaterThan(flying[0].y + view.height * 0.15);
    }
    // When the laptop section reaches the top, before the lid opens, every dot waits in one row at
    // the top: tops on one line, inside the view, none overlapping, in the order of the name.
    const row = shots[stops.findIndex((s) => s.p === 0)].at;
    const caught = keys.map((k) => ({ k, ...row[k] }));
    expect(caught.every((c) => c.kind === 'f')).toBe(true);
    const tops = caught.map((c) => c.y - c.h / 2);
    expect(Math.max(...tops) - Math.min(...tops), 'tops on one line').toBeLessThan(1.5);
    expect(Math.min(...tops)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...tops)).toBeLessThan(20);
    for (const c of caught) {
      expect(c.x - c.w / 2, `${c.k} inside the view`).toBeGreaterThanOrEqual(-0.5);
      expect(c.x + c.w / 2, `${c.k} inside the view`).toBeLessThanOrEqual(view.width + 0.5);
      expect(Math.abs(c.x - dotX[c.k]), `${c.k} waits near its place in the name`).toBeLessThan(Math.max(60, view.width * 0.08));
    }
    const byX = [...caught].sort((a, b) => a.x - b.x);
    expect(byX.map((c) => c.k), 'in the order of the name').toEqual([...keys].sort((a, b) => dotX[a] - dotX[b]));
    for (let i = 1; i < byX.length; i++) expect(byX[i].x - byX[i - 1].x, 'not overlapping').toBeGreaterThanOrEqual((byX[i].w + byX[i - 1].w) / 2 - 0.5);
    // the coming-soon dot is never taken out of the name
    expect(await page.locator('.n3-dot[data-soon]').evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    // back at the top, the name has every one of its dots again, and nothing is in the air
    await page.evaluate(() => { document.querySelector('[data-n3="home"]').scrollTop = 0; });
    await page.waitForTimeout(300);
    for (let i = 1; i <= 10; i++) {
      const dot = page.locator(`.n3-dot[data-dot="${i}"]`);
      await expect(dot.locator('.n3-fill')).toBeVisible();
      expect(await dot.evaluate((el) => getComputedStyle(el).opacity), `dot ${i}`).toBe('1');
    }
    await expect(page.locator('.n3-fl').filter({ visible: true })).toHaveCount(0);
  });

  test('each dot is caught at the top of the view without a jump', async ({ page }, info) => {
    test.setTimeout(150000);
    await page.goto('n9/');
    await still(page);
    // every dot held at the top of its bob (lifted and grown), so a caught dot that took its place
    // in the name instead of where it is drawn would be seen to jump
    await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === 'n3-bob').forEach((a) => { a.currentTime = (a.effect.getTiming().delay || 0) + 0.35 * 2600; }));
    const scr = screenOf(info);
    const stops = await journey(page, 30, 0);
    const shots = await sweep(page, scr, stops.slice(0, 30));
    const keys = Object.keys(shots[0].at);
    for (const k of keys) {
      const a = shots.findLastIndex((s) => s.at[k] && s.at[k].kind === 'd');
      const b = shots.findIndex((s) => s.at[k] && s.at[k].kind === 'f');
      expect(a, `${k} starts in the name`).toBeGreaterThanOrEqual(0);
      expect(b, `${k} is caught straight after`).toBe(a + 1);
      // narrow down to the first scroll position, to the pixel, with the dot caught
      let lo = shots[a].px, hi = shots[b].px, first = shots[b].at[k], under = shots[b].under[k];
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        const [s] = await sweep(page, scr, [{ px: mid }]);
        if (s.at[k] && s.at[k].kind === 'd') lo = mid;
        else { expect(s.at[k] && s.at[k].kind, k).toBe('f'); hi = mid; first = s.at[k]; under = s.under[k]; }
      }
      // There, the caught dot is drawn exactly where the dot in the name would be at that moment.
      // Both are measured in the same frame: the dots in the name may be moving by themselves
      // (bouncing aside for a preview, drawn towards the pointer), so two frames can differ.
      expect(Math.hypot(under.x - first.x, under.y - first.y), `${k} is caught where it was drawn`).toBeLessThan(1.5);
      expect(Math.abs(under.w - first.w), `${k} keeps its size when caught`).toBeLessThan(Math.max(1, first.w * 0.03));
    }
  });

  /** Holds every dot's bob at this point of its swing (0 at rest, 0.35 lifted and grown). */
  const bobAt = (page, phase) => page.evaluate((ph) => document.getAnimations().filter((a) => a.animationName === 'n3-bob').forEach((a) => { a.currentTime = (a.effect.getTiming().delay || 0) + ph * 2600; }), phase);
  /** The project dot highest in the name (the first to be caught), with its top at rest. */
  const highest = (page) => page.locator('.n3-dot:not([data-soon])').evaluateAll((els) => els.map((e) => {
    const oy = parseFloat((e.style.translate || '').split(' ')[1]) || 0;
    return { k: e.getAttribute('data-k'), top: e.getBoundingClientRect().top - oy };
  }).sort((a, b) => a.top - b.top)[0]);
  const lineOf = (page) => (page.viewportSize().width < 700 ? 8 : 12);
  /** Scrolls the page to y and lets it draw. */
  const scrollY = (page, y) => page.evaluate(async (v) => {
    const h = document.querySelector('[data-n3="home"]');
    h.scrollTop = v; h.dispatchEvent(new Event('scroll'));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, y);

  test('a caught dot keeps following its dot as it settles onto the line, so it never twitches when the scroll stops and starts again', async ({ page }) => {
    await page.goto('n9/');
    await still(page);
    await bobAt(page, 0.35);
    const top = await highest(page);
    const fl = page.locator(`.n3-fl[data-k="${top.k}"]`);
    // caught a few pixels ago: still mostly where its dot is drawn
    const y0 = Math.round(top.top - lineOf(page) + 4);
    await scrollY(page, y0);
    await expect(fl).toBeVisible();
    const a = await fl.boundingBox();
    // the hidden dot in the name moves on (its bob comes down) while the page is still: the
    // caught dot goes with it, by its share of the way not yet settled
    await bobAt(page, 0);
    await page.waitForTimeout(150);
    const a2 = await fl.boundingBox();
    expect(Math.hypot(a2.x - a.x, a2.y - a.y), 'it follows its dot').toBeGreaterThan(1);
    // one more pixel of scrolling then moves it by about that pixel's share of the way to the line
    await scrollY(page, y0 + 1);
    const b = await fl.boundingBox();
    expect(Math.hypot(b.x - a2.x, b.y - a2.y), 'no twitch').toBeLessThan(1);
    expect(Math.abs(b.width - a2.width), 'no twitch').toBeLessThan(1);
  });

  test('scrolling back up, a caught dot goes back to where its dot is drawn now', async ({ page }, info) => {
    await page.goto('n9/');
    await still(page);
    await bobAt(page, 0.35);
    const top = await highest(page);
    const y0 = Math.round(top.top - lineOf(page));
    // caught, and on into the row; meanwhile its dot in the name moves on (its bob comes down)
    await scrollY(page, y0 + 2);
    await scrollY(page, y0 + 150);
    await bobAt(page, 0);
    await page.waitForTimeout(150);
    // back up, pixel by pixel, past the point where it was caught
    const shots = await sweep(page, screenOf(info), Array.from({ length: 9 }, (_, i) => ({ px: y0 + 4 - i })));
    const kinds = shots.map((s) => (s.at[top.k] ? s.at[top.k].kind : '-')).join('');
    expect(kinds, top.k).toMatch(/^f+d+$/);
    const last = shots.findLast((s) => s.at[top.k] && s.at[top.k].kind === 'f');
    expect(Math.hypot(last.under[top.k].x - last.at[top.k].x, last.under[top.k].y - last.at[top.k].y), 'it goes back to where its dot is').toBeLessThan(1.5);
    expect(Math.abs(last.under[top.k].w - last.at[top.k].w), 'at its size').toBeLessThan(1);
  });

  test('a preview showing on a dot closes when the dot is caught', async ({ page }) => {
    await page.goto('n9/');
    await still(page);
    const top = await highest(page);
    const dot = page.locator(`.n3-dot[data-k="${top.k}"]`);
    await page.keyboard.press('Shift');
    await dot.focus(); // reached by keyboard: its preview opens and stays
    await expect(dot).toHaveClass(/is-hot/);
    await scrollY(page, Math.round(top.top - lineOf(page) + 10));
    await expect(dot).toHaveClass(/is-caught/);
    await expect(dot).not.toHaveClass(/is-hot/);
  });

  test('the dots take turns only among the dots still in the name', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('n9/');
    await page.waitForTimeout(600);
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.animationName === 'n3-drop').map((a) => a.finished)));
    // half the dots caught; the lettering, with the rest, still in view
    const tops = await page.locator('.n3-dot:not([data-soon])').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top).sort((a, b) => a - b));
    await scrollY(page, Math.round(tops[Math.floor(tops.length / 2)] - lineOf(page) + 5));
    expect(await page.locator('.n3-dot.is-caught').count()).toBeGreaterThan(2);
    const seen = await page.evaluate(() => new Promise((resolve) => {
      const out = [], t0 = performance.now();
      const look = () => {
        for (const d of document.querySelectorAll('.n3-dot.is-hot')) out.push({ k: d.getAttribute('data-k'), caught: d.classList.contains('is-caught') });
        if (performance.now() - t0 < 10000) setTimeout(look, 100); else resolve(out);
      };
      look();
    }));
    expect(new Set(seen.map((s) => s.k)).size, 'the dots took turns').toBeGreaterThan(1);
    expect(seen.filter((s) => s.caught), 'a caught dot never takes a turn').toEqual([]);
  });

  test('a dot pushed far aside by an open preview is caught where it is drawn', async ({ page }, info) => {
    test.setTimeout(150000);
    await page.goto('n9/');
    await still(page);
    const line = page.viewportSize().width < 700 ? 8 : 12;
    // A dot reached by keyboard opens its preview, which stays open and pushes its neighbours
    // aside. Find a preview that pushes a neighbour further than the neighbour's own size, where
    // the neighbour sits higher in the name and so is caught while the preview is still open.
    await page.keyboard.press('Shift');
    let pick = null;
    for (const dot of await page.locator('.n3-dot:not([data-soon])').all()) {
      await dot.focus();
      await expect(dot).toHaveClass(/is-hot/);
      await page.waitForTimeout(1500);
      pick = await page.evaluate((hk) => {
        const at = (el) => {
          const r = el.getBoundingClientRect();
          const [ox, oy] = (el.style.translate || '').split(' ').map((v) => parseFloat(v) || 0);
          return { k: el.getAttribute('data-k'), ox: ox || 0, oy: oy || 0, r: r.width / 2, top: r.top - (oy || 0) };
        };
        const all = [...document.querySelectorAll('.n3-dot:not([data-soon])')].map(at);
        const hot = all.find((d) => d.k === hk);
        // further than a dot still dropping in at load can be from its place (2r + 24)
        const far = all.filter((d) => d.k !== hk && d.top < hot.top - 4 && Math.max(Math.abs(d.ox), Math.abs(d.oy)) > 2 * d.r + 28);
        far.sort((a, b) => b.oy - a.oy); // the one pushed least upwards stays longest in view
        return far.length ? { hot: hk, ...far[0] } : null;
      }, await dot.getAttribute('data-k'));
      if (pick) break;
    }
    // on a big screen the previews are big enough to push a dot that far; on a small one they may not be
    if (info.project.name.endsWith('desktop')) expect(pick, 'a preview pushes a higher neighbour far aside').not.toBeNull();
    test.skip(!pick, 'no preview at this size pushes a higher dot that far');
    // the scroll position at which the neighbour is caught, give or take a few pixels
    const c0 = Math.round(pick.top - line);
    const shots = await sweep(page, screenOf(info), Array.from({ length: 9 }, (_, i) => ({ px: c0 - 4 + i })));
    const kinds = shots.map((s) => (s.at[pick.k] ? s.at[pick.k].kind : '-')).join('');
    // ('-': pushed upwards out of view just before it is caught)
    expect(kinds, pick.k).toMatch(/^[d-]+f+$/);
    const first = shots.find((s) => s.at[pick.k] && s.at[pick.k].kind === 'f');
    expect(Math.hypot(first.under[pick.k].x - first.at[pick.k].x, first.under[pick.k].y - first.at[pick.k].y), `${pick.k} is caught where it was drawn`).toBeLessThan(1.5);
    await expect(page.locator(`.n3-dot[data-k="${pick.hot}"]`)).toHaveClass(/is-hot/); // the preview was open all along
  });

  test('a dot held in the hand is not caught while held, and joins the row once let go', async ({ page }) => {
    await page.goto('n9/');
    await still(page);
    const line = page.viewportSize().width < 700 ? 8 : 12;
    // the highest dot in the name: the first to be caught
    const top = await page.locator('.n3-dot:not([data-soon])').evaluateAll((els) => els.map((e) => {
      const oy = parseFloat((e.style.translate || '').split(' ')[1]) || 0;
      return { k: e.getAttribute('data-k'), top: e.getBoundingClientRect().top - oy };
    }).sort((a, b) => a.top - b.top)[0]);
    const dot = page.locator(`.n3-dot[data-k="${top.k}"]`);
    const fl = page.locator(`.n3-fl[data-k="${top.k}"]`);
    const b = await dot.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.move(b.x + b.width / 2 + 30, b.y + b.height / 2 + 60, { steps: 4 });
    await expect(dot).toHaveClass(/is-held/);
    // the page scrolls on (a mouse wheel) until the dot's place in the name is well past the line
    await page.evaluate((y) => { const h = document.querySelector('[data-n3="home"]'); h.scrollTop = y; h.dispatchEvent(new Event('scroll')); }, Math.round(top.top - line + 30));
    await page.waitForTimeout(300);
    await expect(dot).not.toHaveClass(/is-caught/);
    expect(await dot.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    await expect(fl).toBeHidden();
    await page.mouse.up();
    await expect(dot).toHaveClass(/is-caught/);
    await expect(fl).toBeVisible();
  });

  test('each falling dot becomes its circle on the screen without a jump', async ({ page }, info) => {
    test.setTimeout(150000);
    await page.goto('n9/');
    await still(page);
    const scr = screenOf(info);
    const shots = await sweep(page, scr, Array.from({ length: 26 }, (_, i) => ({ p: 0.45 + i / 50 })));
    const keys = Object.keys(shots[0].at);
    for (const k of keys) {
      const a = shots.findLastIndex((s) => s.at[k] && s.at[k].kind === 'f');
      const b = shots.findIndex((s) => s.at[k] && s.at[k].kind === 't');
      expect(a, `${k} falls`).toBeGreaterThanOrEqual(0);
      expect(b, `${k} lands straight after falling`).toBe(a + 1);
      // narrow down to two scroll positions one pixel apart: the last with the falling dot, the first with the circle
      let lo = shots[a].px, hi = shots[b].px, last = shots[a].at[k], first = shots[b].at[k];
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        const [s] = await sweep(page, scr, [{ px: mid }]);
        if (s.at[k] && s.at[k].kind === 'f') { lo = mid; last = s.at[k]; } else { expect(s.at[k] && s.at[k].kind, k).toBe('t'); hi = mid; first = s.at[k]; }
      }
      expect(Math.hypot(last.x - first.x, last.y - first.y), `${k} lands where its circle is`).toBeLessThan(6);
      expect(Math.abs(last.w - first.w), `${k} lands at its circle's width`).toBeLessThan(Math.max(3, first.w * 0.05));
      expect(Math.abs(last.h - first.h), `${k} lands at its circle's height`).toBeLessThan(Math.max(3, first.h * 0.05));
    }
  });

  test('scrolling back up into the fall brings the screen back to its first page; the screen takes clicks only once every dot has landed', async ({ page }, info) => {
    await page.goto('n23/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    const g = page.locator(pagerOf(info));
    await g.locator('[data-pg="1"]').click();
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('2 / 3'));
    await scrollTo(page, 0.62);
    await expect(g.locator('[data-n3="pgcount"]')).toHaveText(faNum('1 / 3'));
    await expect.poll(() => s.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    await scrollTo(page, 1);
    // Waited for rather than read once. This failed twice in Firefox (once even after 5 s) and has
    // not been reproduced since; on a failure the received value says which part did not happen:
    // the last scroll never applied (circles still waiting, `away` > 0) or the screen left shut.
    await expect.poll(async () => {
      const pe = await s.evaluate((el) => getComputedStyle(el).pointerEvents);
      if (pe === 'auto') return pe;
      return pe + ' ' + JSON.stringify(await page.evaluate(() => ({
        scrolled: document.querySelector('[data-n3="home"]').scrollTop,
        away: document.querySelectorAll('.n3-tile.is-away').length,
        flying: document.querySelectorAll('.n3-fl.is-on').length,
        page: document.querySelector('[data-n3="pgcount"]')?.textContent,
      })));
    }).toBe('auto');
    const first = s.locator('.n3-tile[data-page="0"]');
    await expect(first).toHaveCount(10);
    for (const t of await first.all()) await expect(t).toBeVisible();
  });

  test('a keyboard visitor who tabs into the screen before it has opened is taken to the open screen', async ({ page }, info) => {
    await page.goto('n9/');
    await page.waitForTimeout(800);
    await scrollTo(page, 0.1);
    const s = page.locator(screenOf(info));
    const tile = s.locator('.n3-tile[data-page="0"]').first();
    await tile.focus();
    await expect(tile).toBeFocused(); // the circles waiting for their dots can still be reached
    await expect.poll(() => s.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('auto');
    expect(await tile.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    if (!isPhone(info)) expect(await s.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  });

  test('a dot reached with the Tab key while it waits at the top brings the name back with the dot in its place; focus given any other way leaves the page where it is', async ({ page }) => {
    await page.goto('n9/');
    await still(page);
    const dot = page.locator('.n3-dot[data-dot="1"]');
    // scroll just far enough for the first dot to be caught, while most of it is still in view
    const top = await dot.evaluate((el) => el.getBoundingClientRect().top);
    await page.evaluate((y) => { document.querySelector('[data-n3="home"]').scrollTop = y; }, Math.round(top));
    await expect(dot).toHaveClass(/is-caught/);
    const scrolled = () => page.evaluate(() => document.querySelector('[data-n3="home"]').scrollTop);
    const before = await scrolled();
    // focus handed back by the page (closing a project it opened) or by the window becoming active again
    await dot.evaluate((el) => el.focus({ preventScroll: true }));
    await page.waitForTimeout(300);
    expect(await scrolled(), 'the page stays where it is').toBe(before);
    await expect(dot).toHaveClass(/is-caught/);
    // with the keyboard: from whatever comes before it in the page, onto it with the Tab key
    await dot.evaluate((el) => {
      const all = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')].filter((e) => e.tabIndex >= 0 && !e.disabled && !e.closest('[inert]') && e.getClientRects().length);
      all[all.indexOf(el) - 1].focus({ preventScroll: true });
    });
    await expect(dot).not.toBeFocused();
    await expect(dot).toHaveClass(/is-caught/);
    await page.keyboard.press('Tab');
    await expect(dot).toBeFocused();
    await expect(dot).not.toHaveClass(/is-caught/);
    expect(await dot.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    expect(await dot.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(12);
  });

  test('people who ask for less motion get the screen with its circles and no falling dots', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    // the dots simply scroll away with the name: none is caught at the top
    await page.evaluate(() => { const home = document.querySelector('[data-n3="home"]'); home.scrollTop = document.querySelector('[data-n3="track"]').offsetTop * 0.8; });
    await page.waitForTimeout(300);
    expect(await page.locator('.n3-dot').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))).toEqual(Array(10).fill('1'));
    await scrollTo(page, 0.6);
    await expect(page.locator('.n3-fl')).toHaveCount(0);
    await expect(page.locator(`${screenOf(info)} .n3-tile[data-page="0"]`).first()).toBeVisible();
  });
});

test.describe('resume and languages', () => {
  test('the download button fetches the resume PDF', async ({ page, request }) => {
    await page.goto('n9/');
    await scrollTo(page, 'resume');
    const link = page.locator('.n3-dl');
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('download', '');
    const href = await link.evaluate((a) => a.href);
    const res = await request.get(href);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('application/pdf');
    expect((await res.body()).length).toBeGreaterThan(10000);
  });

  test('the header button scrolls to the resume', async ({ page }, info) => {
    test.skip(isPhone(info), 'the header resume button is hidden on a phone');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.locator('[data-n3="toresume"]').click();
    await expect(page.locator('.n3-rname')).toBeInViewport();
  });

  test('the main address opens in Farsi; switching to English keeps the open project, and back again', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/#fx-3');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await worldOpen(page, 'fx-3');
    await expect(page.locator('[data-n3="lang"]')).toHaveAttribute('href', 'en/#fx-3');
    await page.evaluate(() => { window.location.href = document.querySelector('[data-n3="lang"]').href; });
    await page.waitForURL(/\/n9\/en\/#fx-3$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await worldOpen(page, 'fx-3');
    await expect(page.locator('.n3-world.n3-open .n3-wtitle')).toHaveText('Project 3');
    await expect(page.locator('[data-n3="lang"]')).toHaveAttribute('href', '../#fx-3');
    await page.evaluate(() => { window.location.href = document.querySelector('[data-n3="lang"]').href; });
    await page.waitForURL(/\/n9\/#fx-3$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await worldOpen(page, 'fx-3');
  });

  test('the Farsi page reads right to left and puts the back button on the right', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/#fx-3');
    await worldOpen(page, 'fx-3');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.waitForTimeout(1200);
    const box = await page.locator('[data-n3="close"]').boundingBox();
    expect(box.x + box.width / 2).toBeGreaterThan(page.viewportSize().width / 2);
  });

  test('Instagram and LinkedIn links are present and open in a new tab', async ({ page }) => {
    await page.goto('n9/');
    await scrollTo(page, 'resume');
    for (const host of ['instagram.com', 'linkedin.com']) {
      const link = page.locator(`.n3-social a[href*="${host}"]`);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /noopener/);
    }
  });
});

test.describe('reduced motion', () => {
  test('the screen is simply open, with no spin and no bouncing dots', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/');
    await page.waitForTimeout(500);
    expect(await page.locator('.n3-dot .n3-fill').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await page.evaluate(() => { const h = document.querySelector('[data-n3="home"]'); h.scrollTop = document.querySelector('[data-n3="track"]').offsetTop; });
    await page.waitForTimeout(400);
    if (isPhone(info)) {
      expect(Number(await page.locator('[data-n3="phoff"]').evaluate((el) => getComputedStyle(el).opacity))).toBe(0);
    } else {
      expect(Number(await page.locator('[data-n3="scr"]').evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
      // No spin left: either the laptop stands at zero rotation, or (no 3D) it is the flat screen.
      expect(await page.locator('[data-n3="lap"]').evaluate((el) => el.style.transform)).not.toMatch(/rotateZ\((?!0(\.00)?deg\))/);
    }
    await expect(page.locator(`${screenOf(info)} .n3-tile:not([hidden])`).first()).toBeVisible();
  });
});

// The Tabesh project (real site) has a drawing of how it was made: a sketchbook that plays on opening.
test.describe('how it was made', () => {
  const sk = (page) => page.locator('[data-world="tabesh"] [data-n3="sk"]');
  /** The colour of the sketchbook's canvas at a point of the drawing (logo picture pixels). */
  const colourAt = (page, x, y) => page.evaluate(([x, y]) => {
    const c = document.querySelector('[data-world="tabesh"] [data-n3="skc"]');
    // the scene shows the square 60..1140 of the logo picture
    const px = Math.round(((x - 60) / 1080) * c.width), py = Math.round(((y - 60) / 1080) * c.height);
    return Array.from(c.getContext('2d').getImageData(px, py, 1, 1).data);
  }, [x, y]);
  const isInk = ([r, g, b]) => r < 90 && g < 100 && b < 130; // the navy of the finished mark
  const isSand = ([r, g, b]) => Math.abs(r - 212) < 18 && Math.abs(g - 198) < 18 && Math.abs(b - 172) < 18; // the clean second page, #d4c6ac

  test('the drawing is fetched only when its project opens, then plays to the finished mark', async ({ page }) => {
    const problems = watchProblems(page);
    const fetched = [];
    page.on('request', (r) => { if (r.url().includes('/assets/process/')) fetched.push(r.url()); });
    await page.goto('real/?sketch-speed=8');
    await page.waitForTimeout(1500);
    expect(fetched).toEqual([]);
    await page.locator('.n3-it[data-k="dr-mirmojarabian"]').click();
    await worldReady(page, 'dr-mirmojarabian');
    expect(fetched).toEqual([]); // a project without one fetches nothing
    await page.locator('[data-n3="close"]').click();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await page.locator('.n3-it[data-k="tabesh"]').click();
    await worldReady(page, 'tabesh');
    await expect(sk(page)).toHaveAttribute('data-state', 'playing');
    await expect(sk(page)).toHaveAttribute('data-state', 'done', { timeout: 10000 });
    expect(fetched).toHaveLength(1);
    expect(isInk(await colourAt(page, 600, 300))).toBe(true); // the top arm
    expect(isInk(await colourAt(page, 896, 600))).toBe(true); // the same arm turned a quarter
    expect(isSand(await colourAt(page, 150, 150))).toBe(true);
    expect(problems).toEqual([]);
  });

  test('its button plays it again from the start', async ({ page }) => {
    await page.goto('real/?sketch-speed=8#tabesh');
    await worldReady(page, 'tabesh');
    await expect(sk(page)).toHaveAttribute('data-state', 'done', { timeout: 10000 });
    const button = sk(page).locator('[data-n3="skplay"]');
    const box = await button.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(43.5); // 44px (Firefox measures 43.99998)
    expect(box.height).toBeGreaterThanOrEqual(43.5);
    await button.click();
    await expect(sk(page)).toHaveAttribute('data-state', 'playing');
    expect(isSand(await colourAt(page, 600, 300))).toBe(false); // back on the first page, the arm not yet bold on sand
    await expect(sk(page)).toHaveAttribute('data-state', 'done', { timeout: 10000 });
  });

  test('closing the project stops it, and opening it again starts it from the beginning', async ({ page }) => {
    const problems = watchProblems(page);
    await page.goto('real/?sketch-speed=0.5#tabesh');
    await worldReady(page, 'tabesh');
    await expect(sk(page)).toHaveAttribute('data-state', 'playing');
    await page.keyboard.press('Escape');
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await expect(sk(page)).toHaveAttribute('data-state', 'stopped');
    await page.locator('.n3-it[data-k="tabesh"]').click();
    await worldReady(page, 'tabesh');
    await expect(sk(page)).toHaveAttribute('data-state', 'playing');
    expect(problems).toEqual([]);
  });

  test('it waits while a picture is open full size', async ({ page }) => {
    await page.goto('real/?sketch-speed=4#tabesh');
    await worldReady(page, 'tabesh');
    await expect(sk(page)).toHaveAttribute('data-state', 'playing');
    await page.locator('.n3-world.n3-open .n3-b[data-b="0"]').dispatchEvent('click');
    await expect(page.locator('[data-n3="view"]')).toHaveClass(/n3-open/);
    await page.waitForTimeout(3500); // longer than the whole drawing at this speed
    await expect(sk(page)).toHaveAttribute('data-state', 'playing');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-n3="view"]')).not.toHaveClass(/n3-open/);
    await expect(sk(page)).toHaveAttribute('data-state', 'done', { timeout: 10000 });
  });

  test('visitors who asked for less motion see the finished mark and a button to watch it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('real/#tabesh');
    await worldReady(page, 'tabesh');
    await expect(sk(page)).toHaveAttribute('data-state', 'done');
    expect(isInk(await colourAt(page, 600, 300))).toBe(true);
    const button = sk(page).locator('[data-n3="skplay"]');
    await expect(button).toHaveAttribute('aria-label', 'تماشای روند ساخت');
    await button.click();
    await expect(sk(page)).toHaveAttribute('data-state', 'playing');
  });

  test('on the English page it is labelled in English and sits above the title on a phone, beside the text on a wide screen', async ({ page }, info) => {
    await page.goto('real/en/?sketch-speed=8#tabesh');
    await worldReady(page, 'tabesh');
    await expect(sk(page).locator('.n3-skcap')).toHaveText('How it was made');
    await expect(sk(page).locator('[data-n3="skplay"]')).toHaveAttribute('aria-label', 'Play again');
    const s = await sk(page).boundingBox();
    const title = await page.locator('[data-world="tabesh"] .n3-wtitle').boundingBox();
    if (isPhone(info)) expect(s.y + s.height).toBeLessThanOrEqual(title.y);
    else expect(s.x).toBeGreaterThanOrEqual(title.x + title.width);
    // the whole text stays on screen on a wide screen (it scrolls on a phone)
    if (!isPhone(info)) {
      const last = await page.locator('[data-world="tabesh"] .n3-info > *').last().boundingBox();
      expect(last.y + last.height).toBeLessThanOrEqual(page.viewportSize().height - 80);
    }
  });

  // The table mark (Tabesh Gold Gallery) is put together over four pages; its last page is the mark
  // itself, ivory and gold on navy, as in its picture. Points are page pixels of the 1080 square.
  const gg = (page) => page.locator('[data-world="tabesh-gold-gallery"] [data-n3="sk"]');
  const ggAt = (page, x, y) => page.evaluate(([x, y]) => {
    const c = document.querySelector('[data-world="tabesh-gold-gallery"] [data-n3="skc"]');
    return Array.from(c.getContext('2d').getImageData(Math.round((x / 1080) * c.width), Math.round((y / 1080) * c.height), 1, 1).data);
  }, [x, y]);
  const near = ([r, g, b], [R, G, B], d = 26) => Math.abs(r - R) < d && Math.abs(g - G) < d && Math.abs(b - B) < d;
  const NAVY = [29, 43, 69], IVORY = [244, 239, 231], GOLD = [198, 156, 93];
  const finishedMark = async (page) => {
    expect(near(await ggAt(page, 150, 150), NAVY)).toBe(true); // the navy page
    expect(near(await ggAt(page, 287, 540), IVORY)).toBe(true); // the frame's side
    expect(near(await ggAt(page, 694, 432), GOLD)).toBe(true); // the edge facing the light
    expect(near(await ggAt(page, 694, 580), GOLD)).toBe(true); // the upper sparkle, in the cut up the side
    expect(near(await ggAt(page, 472, 793), NAVY)).toBe(true); // the cut across the bottom
  };

  test('the table mark is drawn over several pages and ends on the finished mark', async ({ page }) => {
    const problems = watchProblems(page);
    await page.goto('real/?sketch-speed=2#tabesh-gold-gallery');
    await worldReady(page, 'tabesh-gold-gallery');
    await expect(gg(page)).toHaveAttribute('data-state', 'playing');
    // early on it is still a paper page of the notebook, not yet the navy one
    expect(near(await ggAt(page, 150, 150), NAVY)).toBe(false);
    await expect(gg(page)).toHaveAttribute('data-state', 'done', { timeout: 15000 });
    await finishedMark(page);
    expect(problems).toEqual([]);
  });

  test('visitors who asked for less motion see the finished table mark', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('real/en/#tabesh-gold-gallery');
    await worldReady(page, 'tabesh-gold-gallery');
    await expect(gg(page)).toHaveAttribute('data-state', 'done');
    await finishedMark(page);
    await expect(gg(page).locator('[data-n3="skplay"]')).toHaveAttribute('aria-label', 'Watch how it was made');
  });

  // Parastoo: پ laid down and turned upright, the frame of the studio's reel, then letter and circle
  // together on the mark's green. Points are the logo picture's pixels (the page shows 60..1140 by
  // -15..1065 of them).
  const pa = (page) => page.locator('[data-world="parastoo-dance-studio"] [data-n3="sk"]');
  const paAt = (page, x, y) => page.evaluate(([x, y]) => {
    const c = document.querySelector('[data-world="parastoo-dance-studio"] [data-n3="skc"]');
    return Array.from(c.getContext('2d').getImageData(Math.round(((x - 60) / 1080) * c.width), Math.round(((y + 15) / 1080) * c.height), 1, 1).data);
  }, [x, y]);
  const GREEN = [24, 46, 43], PGOLD = [220, 148, 44];
  const parastooMark = async (page) => {
    expect(near(await paAt(page, 150, 150), GREEN)).toBe(true); // the green page
    expect(near(await paAt(page, 760, 700), GREEN)).toBe(true); // inside the circle, away from the letter
    expect(near(await paAt(page, 883, 520), PGOLD, 40)).toBe(true); // the circle's right side
    expect(near(await paAt(page, 664, 400), PGOLD, 40)).toBe(true); // the letter, above its squares
  };

  test('Parastoo\'s mark is drawn over three pages, one of them her reel, and ends on the finished mark', async ({ page }) => {
    const problems = watchProblems(page);
    await page.goto('real/?sketch-speed=2#parastoo-dance-studio');
    await worldReady(page, 'parastoo-dance-studio');
    await expect(pa(page)).toHaveAttribute('data-state', 'playing');
    expect(near(await paAt(page, 150, 150), GREEN)).toBe(false); // a paper page first
    await expect(pa(page)).toHaveAttribute('data-state', 'done', { timeout: 15000 });
    await parastooMark(page);
    expect(problems).toEqual([]);
  });

  test('visitors who asked for less motion see Parastoo\'s finished mark', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('real/en/#parastoo-dance-studio');
    await worldReady(page, 'parastoo-dance-studio');
    await expect(pa(page)).toHaveAttribute('data-state', 'done');
    await parastooMark(page);
  });

  for (const vp of [{ width: 1366, height: 768 }, { width: 1280, height: 720 }]) {
    test(`on a ${vp.width} × ${vp.height} laptop the sketchbook stays large and no picture reaches the dock`, async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop' && !info.project.name.endsWith('-desktop'), 'a laptop-sized window');
      await page.setViewportSize(vp);
      await page.emulateMedia({ reducedMotion: 'reduce' }); // pictures at rest, the sketchbook on its last page
      for (const [url, id] of [['real/#tabesh', 'tabesh'], ['real/en/#tabesh', 'tabesh'], ['real/#tabesh-gold-gallery', 'tabesh-gold-gallery'], ['real/en/#tabesh-gold-gallery', 'tabesh-gold-gallery'], ['real/#parastoo-dance-studio', 'parastoo-dance-studio'], ['real/en/#parastoo-dance-studio', 'parastoo-dance-studio']]) {
        const sk = (page) => page.locator(`[data-world="${id}"] [data-n3="sk"]`);
        await page.goto(url);
        await worldReady(page, id);
        await expect(sk(page)).toHaveAttribute('data-state', 'done');
        const side = (await sk(page).locator('.n3-skbox').boundingBox()).width;
        expect(side, url).toBeGreaterThanOrEqual(200);
        const dockTop = (await page.locator('.n3-dock').boundingBox()).y;
        const s = await sk(page).boundingBox();
        expect(s.y + s.height, url).toBeLessThanOrEqual(dockTop);
        for (const b of await page.locator(`[data-world="${id}"] .n3-b:not([hidden])`).all()) {
          const r = await b.boundingBox();
          expect(r.y + r.height, url).toBeLessThanOrEqual(dockTop);
          // no picture lies over the sketchbook
          const apart = r.x >= s.x + s.width || r.x + r.width <= s.x || r.y >= s.y + s.height || r.y + r.height <= s.y;
          expect(apart, url).toBe(true);
        }
      }
    });
  }
});