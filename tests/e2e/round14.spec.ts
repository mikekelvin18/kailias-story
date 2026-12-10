import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, startGame, hook, CHILD_ID } from './helpers';

// ── Round 14 (2026-12-04): Muse's QA of build 714143c ──
// Played like the reviewer: a 1919×950 desktop, motion on. Each check
// guards one thing the review found.

const MUSE = { width: 1919, height: 950 };
const PLAYTIME = `kailia_playtime_v1::${CHILD_ID}`;

/** Minutes of play the break reminder has counted (lib/wellbeing.ts). */
const breakMin = (page: Page) => page.evaluate(k => {
  for (const s of [localStorage, sessionStorage]) {
    const v = JSON.parse(s.getItem(k) ?? 'null');
    if (v && typeof v.breakMs === 'number') return v.breakMs / 60_000;
  }
  return 0;
}, PLAYTIME);
/** Pretend `min` minutes have been played since the last break, last counted just now. */
const setBreakMin = (page: Page, min: number) => page.evaluate(([k, min]) => {
  const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  localStorage.setItem(k as string, JSON.stringify({ day, ms: (min as number) * 60_000, breakMs: (min as number) * 60_000, last: Date.now() }));
}, [PLAYTIME, min] as const);

/** A child tapping away for `ms` (a tap every 3 s somewhere harmless). */
async function keepTapping(page: Page, ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await page.waitForTimeout(3000);
  }
}

/** Buttons and links the "Rest time soon" sign sits on (should be none). */
async function signCovers(page: Page) {
  const s = (await page.getByTestId('break-soon').boundingBox())!;
  return page.evaluate(({ x, y, w, h }) => {
    const hits: string[] = [];
    for (const el of document.querySelectorAll('button, a, [data-read-aloud], h1, h2')) {
      if ((el as HTMLElement).closest('[data-testid="break-soon"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height && r.left < x + w && r.right > x && r.top < y + h && r.bottom > y) hits.push((el.textContent ?? '').trim().slice(0, 30) || el.getAttribute('aria-label') || el.tagName);
    }
    return hits;
  }, { x: s.x, y: s.y, w: s.width, h: s.height });
}

// ── 1. Break reminder ──
// Muse played ~26 minutes in one tab and never saw it. The old timer only
// counted on /play pages, only while the browser said the page was visible
// (an unfocused/covered reviewer window can say "hidden"), and its 10 s
// ticks slow to once a minute in such a window. Now it counts real time
// between ticks and taps, also during the placement games, and a "rest time
// soon" sign shows two minutes before.
test('Break reminder: counts during placement and with a window the browser calls hidden, warns first, then comes on the map', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    // the reviewer's browser window: the page is told it is hidden
    Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true });
  });
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play');
  await expect(page.locator('[data-star-total]')).toBeVisible({ timeout: 30_000 });
  await keepTapping(page, 16_000);
  const onMap = await breakMin(page);
  expect(onMap, 'play on the map counts, even in a window called hidden').toBeGreaterThanOrEqual(0.2);

  // the placement games count too
  await page.goto('/assessment/games');
  await expect(page.getByText("Kailia's Treasure Hunt")).toBeVisible({ timeout: 30_000 });
  await keepTapping(page, 16_000);
  expect(await breakMin(page), 'play in the placement games counts').toBeGreaterThanOrEqual(onMap + 0.2);

  // 18½ minutes in: the "rest time soon" sign shows (no break yet)
  await setBreakMin(page, 18.5);
  await page.goto('/play');
  await keepTapping(page, 7_000);
  await expect(page.getByTestId('break-soon')).toBeVisible();
  await expect(page.getByTestId('break-screen')).toHaveCount(0);
  expect(await signCovers(page), 'the rest-soon sign covers nothing to tap or read').toEqual([]);
  await page.screenshot({ path: test.info().outputPath('desktop-rest-soon.png') });

  // play on past 20 minutes: the break comes on the map
  await setBreakMin(page, 19.85);
  const box = page.getByTestId('break-screen');
  for (let i = 0; i < 12 && !(await box.isVisible()); i++) await keepTapping(page, 3000);
  await expect(box).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('break-soon')).toHaveCount(0);
  await box.getByRole('button', { name: /We moved/ }).click();
  await expect(box).toHaveCount(0);
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.locator('[data-star-total]')).toBeVisible();
  expect(await breakMin(page), 'the count starts again after the break').toBeLessThan(1);
});

// ── 2. Placement resume ──
// Muse replayed the placement (Robin's check-up already done), left on
// Question 2 of Reading and came back: it restarted at Question 1 with no
// "Noel saved your spot". The spot was only offered on the very first
// check-up.
test('Placement replay: leaving on Question 2 comes back to Question 2 with "Noel saved your spot"', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { ageMonths: 78 });
  await page.goto('/assessment/games');
  await expect(page.getByText("Kailia's Treasure Hunt")).toBeVisible({ timeout: 30_000 });
  const counter = page.locator('[data-placement-counter]');
  await expect(counter).toContainText('Question 1 of 6');
  const opt = page.locator('button[data-correct="true"]').first();
  for (let i = 0; i < 5 && !(await page.locator('button[data-picked="true"]').count()); i++) { await opt.click({ force: true }); await page.waitForTimeout(150); }
  await page.getByRole('button', { name: /That’s my answer/ }).click({ force: true });
  await page.getByRole('button', { name: /Next Question/ }).click({ force: true });
  await expect(counter).toContainText('Question 2 of 6');
  const q2 = await page.locator('main p.text-lg').first().innerText();
  await page.waitForTimeout(600); // the save lands
  // leave for the map, then come back
  await page.goto('/play');
  await expect(page.locator('[data-star-total]')).toBeVisible({ timeout: 30_000 });
  await page.goto('/assessment/games');
  const resume = page.locator('[data-placement-resume]');
  await expect(resume).toContainText('Noel saved your spot');
  await expect(resume).toContainText('question 2');
  await page.getByRole('button', { name: /Keep going/ }).click();
  await expect(counter).toContainText('Question 2 of 6');
  await expect(page.locator('main p.text-lg').first()).toHaveText(q2);
});

// ── 3. Firefly Trails ──
// The firefly stayed at the left start while the dots lit, and a slow drag
// from the firefly left the first valley's dots asleep (the press itself
// was dropped when the browser reported it with no button held).
test('Firefly Trails: one slow drag from the firefly lights the first valley, and the firefly travels with the light', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await startGame(page, '/play/firefly-trails');
  await expect(page.locator('h1')).toContainText('Lv 1');
  const { pts } = await hook<{ pts: { x: number; y: number }[] }>(page, 'trail');
  await page.waitForTimeout(600);
  const box = (await page.locator('[data-trace]').boundingBox())!;
  const at = (p: { x: number; y: number }) => ({ x: box.x + p.x * box.width, y: box.y + p.y * box.height });
  // the lowest dot of the first valley
  let valley = 0;
  for (let i = 0; i < pts.length / 3; i++) if (pts[i].y > pts[valley].y) valley = i;
  const start = at(pts[0]);
  const fireflyAt = async () => Number(await page.locator('[data-firefly]').getAttribute('data-firefly', { timeout: 1000 }).catch(() => '-1'));
  expect(await fireflyAt(), 'the firefly waits at the start').toBe(0);
  // Press on the firefly (she hovers just above her dot) the way Muse's
  // browser did: the press arrives with no button held, and the finger is
  // already sliding down the first slope when the next move arrives.
  const send = (type: string, x: number, y: number, buttons: number) => page.evaluate(({ type, x, y, buttons }) => {
    const el = document.elementFromPoint(x, y) ?? document.querySelector('[data-trace]')!;
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons, clientX: x, clientY: y }));
  }, { type, x, y, buttons });
  await send('pointerdown', start.x, start.y - 14, 0);
  const seen: number[] = [];
  let last = { x: start.x, y: start.y - 14 };
  for (let i = Math.max(5, valley - 4); i < pts.length; i++) {
    const p = at(pts[i]);
    // a slow hand: small steps between the dots
    // (the first move only arrives once the finger is already a few dots down)
    const first = last.x === start.x && last.y === start.y - 14;
    for (let k = first ? 3 : 1; k <= 3; k++) await send('pointermove', last.x + (p.x - last.x) * k / 3, last.y + (p.y - last.y) * k / 3, 1);
    last = p;
    await page.waitForTimeout(30);
    if (i % 8 === 0) seen.push(await fireflyAt());
    if (await page.getByTestId('game-finish').count()) break;
  }
  await send('pointerup', last.x, last.y, 0);
  // every dot from the firefly down into the first valley woke up
  const lit = (await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-trace] > span.rounded-full')]
    .map(s => /253, 224, 71|fde047/i.test(s.style.background)))).slice(0, pts.length);
  const asleep = lit.slice(0, valley + 1).map((v, i) => v ? -1 : i).filter(i => i >= 0);
  expect(asleep, 'first-valley dots still asleep after one slow drag').toEqual([]);
  // the firefly flew ahead of the light, all the way along
  expect(seen.length).toBeGreaterThan(3);
  for (let k = 1; k < seen.length; k++) {
    if (seen[k] < 0) break; // the picture finished (she flies off)
    expect(seen[k], `the firefly moves on with the light (${seen.join(', ')})`).toBeGreaterThan(seen[k - 1]);
  }
  // one drag was enough: the level finishes
  await expect(page.getByTestId('game-finish')).toBeVisible({ timeout: 10_000 });
});

// ── 4. Map header starlight ──
// The header counted up from 0 on every map load, so a quick look read a
// different number each time (1306, 1641, 1170…).
test('Map: the starlight in the header reads the real total straight away, every time', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play');
  await expect(page.locator('[data-star-total]')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(k => {
    const r = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...r, starlight: 1789 }));
  }, `kailia_rewards_v1::${CHILD_ID}`);
  for (let visit = 0; visit < 3; visit++) {
    await page.goto(visit === 1 ? '/play/firefly-trails' : '/play');
    if (visit === 1) { await page.goto('/play'); }
    // sample the header from inside the page from the moment it appears
    const readings = await page.evaluate(() => new Promise<string[]>(done => {
      const out: string[] = [];
      const t0 = performance.now();
      const look = () => {
        const el = document.querySelector('[data-star-total]');
        if (el) out.push(el.textContent ?? '');
        if (performance.now() - t0 < 2500) requestAnimationFrame(look); else done(out);
      };
      look();
    }));
    const odd = [...new Set(readings.filter(r => r !== '1789'))];
    expect(odd, `map visit ${visit + 1}: the header only ever reads 1789`).toEqual([]);
  }
});

// ── 5. Firefly Forest land box ──
// Muse saw the game list change between openings. It must be the same
// games every time, however the map was reached.
test('Map: Firefly Forest lists the same games every time it opens', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  const list = async () => {
    await expect(page.locator('[data-star-total]')).toBeVisible({ timeout: 30_000 });
    // the land bobs (never "still" for a normal click), and a pop-up may be
    // opening on a slow machine: tap it like a child until its box opens
    const dlg = page.getByRole('dialog', { name: 'Firefly Forest' });
    await expect(async () => {
      // a different pop-up (the daily pet visit) is set aside first, like a child closing it
      if (!(await dlg.count()) && await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
      if (!(await dlg.count())) await page.getByRole('button', { name: /Firefly Forest/ }).first().click({ force: true, timeout: 2000 });
      await expect(dlg).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    const titles = await dlg.locator('[data-quest-title]').evaluateAll(els => els.map(e => e.getAttribute('data-quest-title') ?? ''));
    await dlg.getByRole('button', { name: /Back to the map/ }).click();
    await expect(dlg).toHaveCount(0);
    return titles.map(t => t.trim());
  };
  await page.goto('/play');
  const first = await list();
  // Noel's Roll (2026-12-08) and Gentle Garden (2026-12-10) are extras: they come last and never count for the land's stars
  expect(first).toEqual(['Maze Runner', 'Firefly Catch', 'Firefly Trails', "Noel's Roll", 'Gentle Garden']);
  expect(await list()).toEqual(first);
  // back from Kailia's Trail (another land's game) and from a Forest game
  await page.goto('/play/trail-walk');
  await page.goto('/play');
  expect(await list()).toEqual(first);
  await page.goto('/play/firefly-trails');
  await page.goto('/play');
  expect(await list()).toEqual(first);
});

// ── Still untested by Muse: phone 390 px ──
test('Phone 390 px: map, Firefly Trails and the placement fit with no sideways scroll, and the rest sign stays clear', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await seedFamily(page, { motion: true });
  const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  await page.goto('/play');
  await expect(page.locator('[data-star-total]')).toBeVisible({ timeout: 30_000 });
  expect(await noSideScroll(), 'map fits').toBe(true);
  // the rest-soon sign must not cover the header or the bottom bar's buttons
  await setBreakMin(page, 18.5);
  await page.reload();
  await page.tap('body', { position: { x: 200, y: 400 } }).catch(() => {});
  const sign = page.getByTestId('break-soon');
  await expect(sign).toBeVisible({ timeout: 15_000 });
  const covered = await signCovers(page);
  expect(covered, 'the rest-soon sign covers no button').toEqual([]);
  await page.screenshot({ path: test.info().outputPath('phone-map.png') });

  await setBreakMin(page, 0);
  await page.goto('/play/firefly-trails');
  await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
  await page.locator('[data-testid="game-intro"] .gf-cta').first().tap({ force: true });
  await expect(page.locator('[data-trace]')).toBeVisible();
  expect(await noSideScroll(), 'Firefly Trails fits').toBe(true);
  const tb = (await page.locator('[data-trace]').boundingBox())!;
  expect(tb.x).toBeGreaterThanOrEqual(0);
  expect(tb.x + tb.width).toBeLessThanOrEqual(391);
  await page.screenshot({ path: test.info().outputPath('phone-trails.png') });

  await page.goto('/assessment/games');
  await expect(page.getByText("Kailia's Treasure Hunt")).toBeVisible({ timeout: 30_000 });
  expect(await noSideScroll(), 'placement fits').toBe(true);
  await page.screenshot({ path: test.info().outputPath('phone-placement.png') });
  expect(errors).toEqual([]);
  await ctx.close();
});
