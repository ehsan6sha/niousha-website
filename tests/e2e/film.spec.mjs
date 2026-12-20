// The film a project opens with (src/app.js, "the film a project opens with"): a logo's drawing full
// screen, its sketches bursting out behind it, the pieces cut in one by one, then it lands in the box
// at the top of the page. Served from the real content (/site/real/).
import { test, expect } from '@playwright/test';

const isPhone = (info) => info.project.name.endsWith('phone');
function watchProblems(page) {
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('script error: ' + e.message));
  page.on('requestfailed', (r) => problems.push('request failed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(r.status() + ' ' + r.url()); });
  return problems;
}
const film = (page) => page.locator('[data-n3="film"]');
const worldOpen = (page, id) => expect(page.locator(`.n3-world.n3-open[data-world="${id}"]`)).toBeVisible();
/** Clicks a point of the film, a share of the way across and down it. */
async function tapAt(page, fx, fy = 0.5) {
  const b = await film(page).boundingBox();
  await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy);
}

test.describe('the film a project opens with', () => {
  test('a logo with a drawing: the drawing, its sketches behind the pieces, the pieces in turn, then it lands in the box and the page comes in', async ({ page }) => {
    const problems = watchProblems(page);
    await page.goto('real/en/?film-speed=2#parastoo-dance-studio');
    await worldOpen(page, 'parastoo-dance-studio');
    await expect(film(page)).toBeVisible();
    await expect(film(page)).toHaveAttribute('data-scene', 'draw');
    await expect(page.locator('[data-n3="fstage"]')).toBeVisible();
    // the page waits under it
    await expect(page.locator('[data-world="parastoo-dance-studio"]')).toHaveAttribute('data-filming', '');
    await expect(film(page)).toHaveAttribute('data-scene', 'piece', { timeout: 20000 });
    // the sketches cover the screen behind the first piece
    const sheets = page.locator('[data-n3="fpile"] .n3-fsheet');
    expect(await sheets.count()).toBeGreaterThanOrEqual(4);
    const vw = page.viewportSize();
    const spread = await sheets.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
    expect(Math.min(...spread.map((p) => p[0]))).toBeLessThan(vw.width * 0.4);
    expect(Math.max(...spread.map((p) => p[0]))).toBeGreaterThan(vw.width * 0.6);
    expect(Math.min(...spread.map((p) => p[1]))).toBeLessThan(vw.height * 0.4);
    expect(Math.max(...spread.map((p) => p[1]))).toBeGreaterThan(vw.height * 0.6);
    const card = page.locator('[data-n3="fcard"]');
    await expect(card).toBeVisible();
    await expect(page.locator('[data-n3="fimg"]')).toHaveAttribute('src', /media\/.+\.webp$/);
    // its words reach a screen reader, not the screen
    await expect(page.locator('[data-n3="flive"]')).not.toHaveText('');
    const live = await page.locator('[data-n3="flive"]').boundingBox();
    expect(live.width).toBeLessThanOrEqual(1);
    // then it lands, and the page comes in with the finished mark in its box
    await expect(film(page)).toBeHidden({ timeout: 20000 });
    await expect(page.locator('[data-world="parastoo-dance-studio"]')).not.toHaveAttribute('data-filming', '');
    await expect(page.locator('.n3-world.n3-open [data-n3="sk"]')).toHaveAttribute('data-state', 'done');
    await expect(page.locator('.n3-world.n3-open .n3-wtitle')).toBeVisible();
    await expect(page.locator('[data-n3="close"]')).toBeFocused();
    expect(problems).toEqual([]);
  });

  test('it plays by itself once a visit; the box button plays it again', async ({ page }) => {
    await page.goto('real/en/?film-speed=2#melino-coffee');
    await expect(film(page)).toBeVisible();
    await expect(film(page)).toBeHidden({ timeout: 20000 });
    await page.locator('[data-n3="close"]').click();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(0);
    await page.locator('.n3-it[data-k="melino-coffee"]').click();
    await worldOpen(page, 'melino-coffee');
    await expect(page.locator('[data-n3="close"]')).toBeFocused();
    await expect(film(page)).toBeHidden();
    await page.locator('.n3-world.n3-open [data-n3="skplay"]').click();
    await expect(film(page)).toBeVisible();
    await expect(film(page)).toHaveAttribute('data-scene', 'piece');
  });

  test('her pieces come first, then the mockups, each labelled as one', async ({ page }) => {
    await page.goto('real/en/?film-speed=0.25#melino-coffee');
    await expect(film(page)).toHaveAttribute('data-i', '0');
    await expect(page.locator('[data-n3="fcard"]')).toBeVisible();
    await expect(page.locator('[data-n3="fchip"]')).toBeHidden();
    const last = String(await film(page).evaluate((el) => el.querySelectorAll('[data-n3="fbar"] > *').length - 1));
    for (let i = 0; i < 6 && (await film(page).getAttribute('data-i')) !== last; i++) await tapAt(page, 0.8);
    await expect(film(page)).toHaveAttribute('data-i', last);
    await expect(page.locator('[data-n3="fchip"]')).toBeVisible();
    await expect(page.locator('[data-n3="fchip"]')).toHaveText('Mockup');
    await expect(page.locator('[data-n3="flive"]')).toContainText('Mockup');
  });

  test('a project without a drawing starts at its pieces, on its own colour', async ({ page }) => {
    await page.goto('real/en/?film-speed=0.5#melino-coffee');
    await expect(film(page)).toBeVisible();
    await expect(film(page)).toHaveAttribute('data-scene', 'piece');
    await expect(page.locator('[data-n3="fstage"]')).toBeHidden();
    await expect(page.locator('[data-n3="fpile"]')).toBeHidden();
    const bg = await page.locator('[data-world="melino-coffee"]').getAttribute('data-bg');
    const filmBg = await film(page).evaluate((el) => el.style.background);
    expect(filmBg.replace(/\s/g, '')).toBe(await page.evaluate((c) => { const d = document.createElement('i'); d.style.background = c; return d.style.background; }, bg).then((s) => s.replace(/\s/g, '')));
    // a logo's first picture is its board, which is not one of its pieces
    await expect(page.locator('[data-n3="fimg"]')).not.toHaveAttribute('src', await page.locator('[data-world="melino-coffee"] .n3-b[data-b="0"] img').getAttribute('data-full'));
  });

  test('Skip lands at once, and so does Escape', async ({ page }) => {
    await page.goto('real/en/?film-speed=0.5#parastoo-dance-studio');
    await expect(film(page)).toHaveAttribute('data-scene', 'draw');
    await page.locator('[data-n3="fskip"]').click();
    await expect(film(page)).toBeHidden();
    await expect(page.locator('.n3-world.n3-open .n3-wtitle')).toBeVisible();
    await page.locator('.n3-world.n3-open [data-n3="skplay"]').click();
    await expect(film(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(film(page)).toBeHidden();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(1); // Escape landed the film; the project stays open
  });

  for (const [lang, forward] of [['en/', 0.8], ['', 0.2]]) {
    test(`a tap on the ${forward > 0.5 ? 'right' : 'left'} half goes on, on the other half back (${lang ? 'English' : 'Farsi'})`, async ({ page }) => {
      await page.goto(`real/${lang}?film-speed=0.25#posters`);
      await expect(film(page)).toHaveAttribute('data-i', '0');
      await tapAt(page, forward);
      await expect(film(page)).toHaveAttribute('data-i', '1');
      await tapAt(page, 1 - forward);
      await expect(film(page)).toHaveAttribute('data-i', '0');
    });
  }

  test('each piece lands somewhere new, over the ones before, which stay in view; going back takes the top one off', async ({ page }) => {
    await page.goto('real/en/?film-speed=0.25#posters');
    await expect(film(page)).toHaveAttribute('data-i', '0');
    const cards = page.locator('.n3-fcard[data-on]');
    await expect(cards).toHaveCount(1);
    const centre = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const vw = page.viewportSize();
    // the whole card on the screen (a few pixels' grace for its tilt)
    const inside = async (loc) => { const b = await loc.boundingBox(); expect(b.x).toBeGreaterThan(-10); expect(b.x + b.width).toBeLessThan(vw.width + 10); expect(b.y).toBeGreaterThan(-10); expect(b.y + b.height).toBeLessThan(vw.height + 10); };
    await page.waitForTimeout(300); // its arrival settles
    const first = await centre(cards.nth(0));
    await tapAt(page, 0.8);
    await expect(film(page)).toHaveAttribute('data-i', '1');
    await expect(cards).toHaveCount(2);
    await page.waitForTimeout(300);
    const second = await centre(cards.nth(1));
    expect(Math.hypot(second[0] - first[0], second[1] - first[1])).toBeGreaterThan(40);
    await inside(cards.nth(0)); await inside(cards.nth(1));
    // the newest is the one in front, and the one the page speaks of
    await expect(cards.nth(1)).toHaveAttribute('data-n3', 'fcard');
    await expect(page.locator('[data-n3="fcard"]')).toHaveCount(1);
    await tapAt(page, 0.2);
    await expect(film(page)).toHaveAttribute('data-i', '0');
    await expect(cards).toHaveCount(1);
  });

  test('holding it pauses, letting go goes on', async ({ page }) => {
    await page.goto('real/en/#posters');
    await expect(film(page)).toHaveAttribute('data-scene', 'piece');
    const b = await film(page).boundingBox();
    await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5);
    await page.mouse.down();
    await expect(film(page)).toHaveAttribute('data-held', '');
    const at = await film(page).getAttribute('data-i');
    await page.waitForTimeout(2000); // two pieces' worth
    await expect(film(page)).toHaveAttribute('data-i', at);
    await page.mouse.up();
    await expect(film(page)).not.toHaveAttribute('data-held', '');
    await expect(film(page)).not.toHaveAttribute('data-i', at);
  });

  test('a stretched-out story sits in a phone frame', async ({ page }) => {
    await page.goto('real/en/?film-speed=0.25#quad-burger');
    await expect(film(page)).toHaveAttribute('data-scene', 'piece');
    await tapAt(page, 0.8); // its second picture is a story
    await expect(page.locator('[data-n3="fpic"]')).toHaveClass(/is-tall/);
  });

  test('going to another project from the dock stops the film without a problem', async ({ page }, info) => {
    test.skip(isPhone(info), 'the dock arrows are hidden on a phone');
    const problems = watchProblems(page);
    await page.goto('real/en/?film-speed=0.5#parastoo-dance-studio');
    await expect(film(page)).toHaveAttribute('data-scene', 'draw');
    await page.locator('[data-n3="nextw"]').click();
    await expect(page.locator('.n3-world.n3-open')).toHaveCount(1);
    await expect(page.locator('.n3-world.n3-open')).not.toHaveAttribute('data-world', 'parastoo-dance-studio');
    await expect(page.locator('[data-world="parastoo-dance-studio"]')).not.toHaveAttribute('data-filming', '');
    expect(problems).toEqual([]);
  });

  test('visitors who asked for less motion get no film by itself; its button lets them step through it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('real/en/#posters');
    await worldOpen(page, 'posters');
    await page.waitForTimeout(600);
    await expect(film(page)).toBeHidden();
    await page.locator('.n3-world.n3-open [data-n3="skplay"]').click();
    await expect(film(page)).toBeVisible();
    await expect(film(page)).toHaveAttribute('data-manual', '');
    await expect(film(page)).toHaveAttribute('data-i', '0');
    await page.waitForTimeout(1500);
    await expect(film(page)).toHaveAttribute('data-i', '0'); // it does not move on by itself
    await page.keyboard.press('ArrowRight');
    await expect(film(page)).toHaveAttribute('data-i', '1');
    await page.keyboard.press('Escape');
    await expect(film(page)).toBeHidden();
  });

  test('?film=off opens a project straight onto its page', async ({ page }) => {
    await page.goto('real/en/?film=off#parastoo-dance-studio');
    await worldOpen(page, 'parastoo-dance-studio');
    await expect(page.locator('[data-n3="close"]')).toBeFocused();
    await expect(film(page)).toBeHidden();
    await expect(page.locator('.n3-world.n3-open [data-n3="sk"]')).toHaveAttribute('data-state', /playing|done/);
  });
});
