// Browser tests. Each site under test is served from a sub-folder (/site/<name>/), the way a
// GitHub project site is, so an address that only works at the site root fails here.
import { test, expect } from '@playwright/test';

const isPhone = (info) => info.project.name === 'phone';
/** The device shown at this width: the laptop on wide screens, the phone on narrow ones. */
const screenOf = (info) => (isPhone(info) ? '[data-n3="scr2"]' : '[data-n3="scr"]');
const hiddenScreenOf = (info) => (isPhone(info) ? '[data-n3="scr"]' : '[data-n3="scr2"]');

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
/** Scrolls the page's inner scroller: 0..1 runs through the laptop section, 'resume' goes to the resume. */
async function scrollTo(page, where) {
  await page.evaluate((w) => {
    const home = document.querySelector('[data-n3="home"]');
    const track = document.querySelector('[data-n3="track"]');
    if (w === 'resume') home.scrollTop = document.querySelector('[data-n3="resume"]').offsetTop;
    else home.scrollTop = track.offsetTop + (track.offsetHeight - home.clientHeight) * w;
  }, where);
  await page.waitForTimeout(350);
}
const worldOpen = (page, id) => expect(page.locator(`.n3-world.n3-open[data-world="${id}"]`)).toBeVisible();
const homeInert = (page) => page.locator('[data-n3="home"]');

test.describe('loading', () => {
  for (const lang of ['', 'fa/']) {
    test(`the ${lang ? 'Farsi' : 'English'} page loads with no errors, no missing files and nothing fetched from other sites`, async ({ page }) => {
      const problems = watchProblems(page);
      await page.goto('n9/' + lang);
      await page.waitForTimeout(1200);
      await scrollTo(page, 1);
      await scrollTo(page, 'resume');
      await page.waitForTimeout(600);
      expect(problems).toEqual([]);
    });
  }

  test('when the page opens, exactly one project image is requested', async ({ page }) => {
    const media = watchMedia(page);
    await page.goto('n23/');
    await page.waitForTimeout(1500);
    expect(media).toHaveLength(1);
  });

  test('on a touch device no further images load while the page sits idle', async ({ page }, info) => {
    test.skip(!isPhone(info), 'the idle warm-up of hover previews only exists on devices with a mouse');
    const media = watchMedia(page);
    await page.goto('n23/');
    await page.waitForTimeout(8000);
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
    expect(await boxes('n9/fa/')).toEqual(await boxes('n9/'));
  });
});

test.describe('opening a project', () => {
  test('a dot opens its project; Escape returns to the lettering and to that dot', async ({ page }) => {
    await page.goto('n9/');
    await page.waitForTimeout(2600);
    await page.locator('.n3-dot[data-dot="2"]').click({ force: true });
    await worldOpen(page, 'watchtyme');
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
    await page.locator('.n3-it[data-k="chiako"]').click();
    await worldOpen(page, 'chiako');
    await expect(page.locator('.n3-world.n3-open .n3-wtitle')).toHaveText('Chiako');
  });

  test('a link to a project opens that project straight away', async ({ page }) => {
    await page.goto('n9/#quad-burger');
    await worldOpen(page, 'quad-burger');
    await expect(page.locator('.n3-world.n3-open .n3-wtitle')).toHaveText('Quad Burger');
  });

  test('the pictures of a project load only when the project is opened', async ({ page }) => {
    const media = watchMedia(page);
    await page.goto('n9/');
    await page.waitForTimeout(800);
    expect(media.filter((u) => /-v\d+\.webp/.test(u))).toHaveLength(0);
    await page.locator('.n3-it[data-k="posters"]').click();
    await worldOpen(page, 'posters');
    await expect(page.locator('.n3-world.n3-open .n3-b img[data-done]')).toHaveCount(7);
    expect(media.filter((u) => /-v\d+\.webp/.test(u))).toHaveLength(0); // full-size files still wait for the viewer
  });

  test('a picture opens full size; arrows move through the set; Escape closes the picture, then the project', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); // keeps the bubbles still so they can be clicked
    await page.goto('n9/#posters');
    await worldOpen(page, 'posters');
    await page.locator('.n3-world.n3-open .n3-b[data-b="1"]').click();
    const view = page.locator('[data-n3="view"]');
    await expect(view).toHaveClass(/n3-open/);
    await expect(page.locator('[data-n3="vimg"]')).toHaveAttribute('src', /-v\d+\.webp$/);
    await expect(page.locator('[data-n3="vcount"]')).toHaveText('2 / 7');
    await page.locator('[data-n3="vnext"]').click();
    await expect(page.locator('[data-n3="vcount"]')).toHaveText('3 / 7');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-n3="vcount"]')).toHaveText('2 / 7');
    await page.keyboard.press('Escape');
    await expect(view).not.toHaveClass(/n3-open/);
    await worldOpen(page, 'posters');
    await page.keyboard.press('Escape');
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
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

  test('23 projects are shown ten to a page, and the arrows walk through all three pages', async ({ page }, info) => {
    await page.goto('n23/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    const visibleTiles = s.locator('.n3-tile:not([hidden])');
    await expect(s.locator('[data-n3="pgcount"]')).toHaveText('1 / 3');
    await expect(visibleTiles).toHaveCount(10);
    await expect(s.locator('[data-pg="-1"]')).toBeDisabled();
    await s.locator('[data-pg="1"]').click();
    await expect(s.locator('[data-n3="pgcount"]')).toHaveText('2 / 3');
    await expect(visibleTiles).toHaveCount(10);
    await expect(visibleTiles.first()).toHaveAttribute('data-k', 'fx-11');
    await s.locator('[data-pg="1"]').click();
    await expect(s.locator('[data-n3="pgcount"]')).toHaveText('3 / 3');
    await expect(visibleTiles).toHaveCount(3);
    await expect(s.locator('[data-pg="1"]')).toBeDisabled();
    await expect(s.locator(`.n3-tile[data-page="2"] img[data-done]`)).toHaveCount(3);
    await s.locator('[data-pg="-1"]').click();
    await expect(s.locator('[data-n3="pgcount"]')).toHaveText('2 / 3');
  });

  test('a project on a later page opens from its tile', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n23/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    await s.locator('[data-pg="1"]').click();
    await s.locator('.n3-tile[data-k="fx-15"]').click();
    await worldOpen(page, 'fx-15');
  });

  test('ten projects fit one page, so there are no page arrows', async ({ page }, info) => {
    await page.goto('n10/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    await expect(s.locator('.n3-tile:not([hidden])')).toHaveCount(10);
    await expect(s.locator('[data-pg="1"]')).toBeHidden();
  });

  test('eleven projects need a second page', async ({ page }, info) => {
    await page.goto('n11/');
    await scrollTo(page, 1);
    const s = page.locator(screenOf(info));
    await expect(s.locator('[data-n3="pgcount"]')).toHaveText('1 / 2');
    await s.locator('[data-pg="1"]').click();
    await expect(s.locator('.n3-tile:not([hidden])')).toHaveCount(1);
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
      if (pageNo === 0) await s.locator('[data-pg="1"]').click();
    }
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

  test('switching language keeps the open project', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/#chiako');
    await worldOpen(page, 'chiako');
    await expect(page.locator('[data-n3="lang"]')).toHaveAttribute('href', 'fa/#chiako');
    await page.evaluate(() => { window.location.href = document.querySelector('[data-n3="lang"]').href; });
    await page.waitForURL(/\/fa\/#chiako$/);
    await worldOpen(page, 'chiako');
    await expect(page.locator('.n3-world.n3-open .n3-wtitle')).toHaveText('چیاکو');
  });

  test('the Farsi page reads right to left and puts the back button on the right', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('n9/fa/#chiako');
    await worldOpen(page, 'chiako');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.waitForTimeout(1200);
    const box = await page.locator('[data-n3="close"]').boundingBox();
    expect(box.x + box.width / 2).toBeGreaterThan(page.viewportSize().width / 2);
  });

  test('Instagram and LinkedIn links are present and open in a new tab', async ({ page }) => {
    await page.goto('n9/');
    await scrollTo(page, 'resume');
    for (const host of ['instagram.com/niyooch', 'linkedin.com/in/niousha-fatemi']) {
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
      expect(await page.locator('[data-n3="lap"]').evaluate((el) => el.style.transform)).toMatch(/rotateZ\(0(\.00)?deg\)/);
    }
    await expect(page.locator(`${screenOf(info)} .n3-tile:not([hidden])`).first()).toBeVisible();
  });
});
