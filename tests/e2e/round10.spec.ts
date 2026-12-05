import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, expectFinish, centers, finished, guideLine, until } from './helpers';

// ── Round 10 QA (2026-12-03) ──
// Round 9's checks passed while the reviewer (Muse) still found the same
// bugs, because the checks did not play the way Muse plays. Each check here
// copies what Muse actually did: a desktop browser about 1919 wide and
// ~950 tall (a 1080 screen minus the browser's own bars), motion ON, a
// mouse click that lands a while after the screen was looked at, quitting
// part-way through a part, and reading every message against the animal on
// screen.

const MUSE = { width: 1919, height: 950 };

/** Open Firefly Catch at a level and press its start button like a person. */
async function openFirefly(page: Page, level: number) {
  await seedFamily(page, { motion: true, levels: { 'firefly-catch': level } });
  await page.goto('/play/firefly-catch');
  const intro = page.getByTestId('game-intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  return intro;
}
async function pressStart(page: Page) {
  const intro = page.getByTestId('game-intro');
  // a tap that lands before the page is ready does nothing, so tap again,
  // like a child would (same as round 13's checks)
  await expect(async () => {
    if (await intro.count()) await intro.locator('[data-intro-start] .gf-cta, .gf-cta').first().click({ force: true, timeout: 2000 });
    await expect(intro).toHaveCount(0, { timeout: 2500 });
  }).toPass({ timeout: 30_000 });
}
const partLabel = (page: Page) => page.locator('[data-part-label]').innerText();
const partCount = async (page: Page) => (await page.locator('[data-part-count]').getAttribute('data-part-count'))!.split('/').map(Number);
const totalCount = async (page: Page) => (await page.locator('[data-total-count]').getAttribute('data-total-count'))!.split('/').map(Number);

/** Catch one firefly in the current part (drag round: carry it to the lamp). */
async function catchOne(page: Page) {
  const mode = await page.evaluate(() => document.querySelector('[data-mode]')?.getAttribute('data-mode'));
  const flies = await centers(page, '[data-firefly]');
  if (!flies.length) { await page.waitForTimeout(120); return; }
  if (mode === 'drag') {
    const [lamp] = await centers(page, '[data-lantern]');
    await page.mouse.move(flies[0].x, flies[0].y); await page.mouse.down();
    await page.mouse.move(lamp.x, lamp.y, { steps: 10 }); await page.mouse.up();
  } else {
    await page.mouse.click(flies[0].x, flies[0].y);
  }
  await page.waitForTimeout(160);
}

// 1 · The number in the intro is the number the level really asks for, and
// the counter during play counts toward that same number.
test('Firefly Catch Lv 13: the intro says the real total, and the counter reaches it', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(MUSE);
  const intro = await openFirefly(page, 13);
  const goal = Number(await intro.locator('[data-total-goal]').getAttribute('data-total-goal'));
  await expect(intro.locator('[data-total-goal]')).toContainText(`Catch ${goal} fireflies`);
  const parts = await intro.locator('[data-part-goal]').evaluateAll(els => els.map(e => Number(e.getAttribute('data-part-goal'))));
  expect(parts.reduce((a, b) => a + b, 0), 'the parts add up to the total').toBe(goal);
  await pressStart(page);
  // play the whole level, noting how many fireflies each part really has
  const seen: number[] = [];
  for (let guard = 0; guard < 500 && !(await finished(page)); guard++) {
    if (await page.locator('[data-round-done]').count()) { await page.waitForTimeout(200); continue; }
    const label = await partLabel(page).catch(() => '');
    const m = /Part (\d+) of/.exec(label);
    const [, n] = await partCount(page).catch(() => [0, 0]);
    if (m && n) seen[Number(m[1]) - 1] = n;
    const [got, of] = await totalCount(page).catch(() => [0, 0]);
    if (of) expect(of, 'the counter counts toward the intro\'s number').toBe(goal);
    expect(got).toBeLessThanOrEqual(goal);
    await catchOne(page);
  }
  await expectFinish(page, 60_000);
  expect(seen, 'each part has the number the intro promised').toEqual(parts);
});

// 2 · Zippy fireflies with a slow hand: Muse looks, then clicks a second and
// a half later (a 6-year-old is not much quicker). Most taps must catch.
for (const lag of [700, 1500]) {
  test(`Firefly Catch Lv 13 Part 3 (Zippy): clicks that land ${lag} ms after looking still catch`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(MUSE);
    await openFirefly(page, 13);
    await pressStart(page);
    let taps = 0, missed = 0;
    for (let guard = 0; guard < 600 && !(await finished(page)); guard++) {
      if (await page.locator('[data-round-done]').count()) { await page.waitForTimeout(200); continue; }
      const zippy = /Zippy/.test(await partLabel(page).catch(() => ''));
      if (!zippy) { await catchOne(page); continue; }
      const flies = await centers(page, '[data-firefly]');
      if (!flies.length) { await page.waitForTimeout(100); continue; }
      // pick one like a person would (any of them, not the easiest)
      const seen = flies[taps % flies.length];
      const before = (await totalCount(page))[0];
      await page.waitForTimeout(lag);
      await page.mouse.click(seen.x, seen.y);
      taps++;
      const got = await page.waitForFunction(b => {
        const t = document.querySelector('[data-total-count]')?.getAttribute('data-total-count');
        return !t || Number(t.split('/')[0]) > b;
      }, before, { timeout: 1200 }).then(() => true, () => false);
      if (!got) missed++;
    }
    await expectFinish(page, 60_000);
    console.log(`[zippy ${lag}ms] taps ${taps}, missed ${missed}`);
    expect(taps).toBeGreaterThan(5);
    expect(missed / taps, `share of aimed Zippy taps that missed (${missed} of ${taps})`).toBeLessThanOrEqual(0.15);
  });
}

// 3 · Quit inside a part and come back: the fireflies already caught in
// that part are still caught (Muse: Part 3 at 1 of 11 came back at 0 of 11).
test('Firefly Catch Lv 13: quit in Part 3 at 2 caught, come back at Part 3 with 2 caught', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(MUSE);
  await openFirefly(page, 13);
  await pressStart(page);
  for (let guard = 0; guard < 400; guard++) {
    if (/Part 3 of/.test(await partLabel(page).catch(() => '')) && !(await page.locator('[data-round-done]').count())) break;
    if (await page.locator('[data-round-done]').count()) { await page.waitForTimeout(200); continue; }
    await catchOne(page);
  }
  await expect(page.locator('[data-part-label]')).toContainText('Part 3 of');
  for (let guard = 0; guard < 60 && (await partCount(page))[0] < 2; guard++) await catchOne(page);
  const [inPart, partOf] = await partCount(page);
  const [total, goal] = await totalCount(page);
  expect(inPart).toBe(2);
  // leave for the map, then come back
  await page.goto('/play');
  await page.goto('/play/firefly-catch');
  const intro = page.getByTestId('game-intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await expect(intro.locator('.gf-cta').first()).toContainText('Keep going: Part 3');
  await pressStart(page);
  await expect(page.locator('[data-part-label]')).toContainText('Part 3 of');
  await expect.poll(() => partCount(page)).toEqual([2, partOf]);
  expect(await totalCount(page)).toEqual([total, goal]);
  await expect(page.locator('[data-firefly]')).toHaveCount(partOf - 2);
});

// 4 · Kailia's Trail on Muse's desktop: the intro and the trail use the
// screen, not a phone-width column, and the riddle answers stay in view.
test('Kailia\'s Trail at 1919×950: intro and trail fill the screen, answers in view', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/trail-walk');
  const intro = page.getByTestId('game-intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  const col = (await intro.locator('[data-intro-col]').boundingBox())!;
  expect(col.width, 'intro column width').toBeGreaterThan(900);
  await pressStart(page);
  const field = (await page.locator('[data-play-field]').boundingBox())!;
  expect(field.width, 'trail width on a 1919px screen').toBeGreaterThan(MUSE.width * 0.55);
  expect(field.height, 'trail drawn bigger, not just stretched').toBeGreaterThan(400);
  await page.locator('[data-walk]').click({ force: true });
  const answer = page.locator('[data-correct="true"]').first();
  await expect(answer).toBeVisible({ timeout: 15_000 });
  const a = (await answer.boundingBox())!;
  expect(a.y + a.height, 'answer buttons fit on the screen without scrolling').toBeLessThanOrEqual(MUSE.height);
});

// 5 · Kailia's Trail: the animal that asks is the animal that joins, for
// every stop of several walks (every kind of riddle, many animals).
test('Kailia\'s Trail: every join message names the animal that asked', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  const talk = page.getByRole('dialog', { name: 'Your turn to talk' });
  await page.goto('/play/trail-walk');
  let checked = 0;
  for (let walk = 0; walk < 5; walk++) {
    const intro = page.getByTestId('game-intro');
    await expect(intro).toBeVisible({ timeout: 30_000 });
    await pressStart(page);
    for (let stop = 0; stop < 4; stop++) {
      if (await talk.isVisible()) { await talk.getByRole('button', { name: /Keep going/ }).click(); await expect(talk).toHaveCount(0); }
      await page.locator('[data-walk]').click({ force: true });
      const card = page.locator('[data-challenge-creature]');
      await expect(card).toBeVisible({ timeout: 20_000 });
      const name = (await card.getAttribute('data-challenge-creature'))!;
      // the banner shows that animal asking, with its name; Noel the panda is not the asker
      await expect(page.locator('[data-asker]')).toHaveAttribute('data-asker', name);
      expect(await guideLine(page)).toContain(`wild ${name} appeared`);
      // a child reads the riddle first; a "your turn to talk" pause may pop up
      await page.waitForTimeout(1200);
      if (await talk.isVisible()) { await talk.getByRole('button', { name: /Keep going/ }).click(); await expect(talk).toHaveCount(0); }
      // answer it (a wrong one first now and then, like a child)
      if (stop % 2) await page.locator('[data-correct="false"]').first().click({ force: true });
      await page.locator('[data-correct="true"]').first().click({ force: true });
      const line = await until(async () => { const l = await guideLine(page); return /joins the journey/.test(l) && l; }, 'the join message');
      expect(line, 'the join message names the animal that asked').toContain(`The ${name} joins the journey`);
      await expect(page.locator('[data-asker]')).toHaveAttribute('data-asker', name);
      checked++;
      // a child watches the friend join; after the first one Kailia may ask
      // "your turn to talk" (it pops up about a second later)
      await page.waitForTimeout(1500);
    }
    await page.locator('[data-walk]').click({ force: true });
    const finish = await expectFinish(page, 30_000);
    await finish.locator('.gf-cta').first().click({ force: true });
  }
  expect(checked).toBe(20);
  expect(errors).toEqual([]);
});

// 6 · Kailia's Journey: a wild friend jumping out of the grass in the middle
// of a tapped walk is part of the level, and once it joins Kailia carries on
// to where she was going, with no second tap (Muse: she stopped short).
interface Pt { x: number; y: number }
interface Journey { phase: string; player: Pt; path?: Pt[]; required?: number; met: number; cols: number }
test('Journey: after a wild friend interrupts a tapped walk, Kailia carries on by herself', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/journey');
  await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
  await pressStart(page);
  const state = () => page.evaluate(() => (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey ?? null);
  let resumed = 0;
  for (let tries = 0; tries < 40 && resumed < 2; tries++) {
    const s = await state();
    if (!s) { await page.waitForTimeout(200); continue; }
    if (s.phase === 'starter') { await page.locator('.grid-cols-3 button').first().click({ force: true }); continue; }
    if (s.phase === 'done') break;
    if (s.phase !== 'walking') { await page.waitForTimeout(200); continue; }
    // tap a path tile a few steps ahead, like a child tapping where to go
    const path = s.path!;
    const k = path.findIndex(p => p.x === s.player.x && p.y === s.player.y);
    const goal = path[Math.min(path.length - 1, (k < 0 ? 0 : k) + 6)];
    const map = (await page.locator('[data-journey-map]').boundingBox())!;
    const T = map.width / s.cols;
    await page.mouse.click(map.x + (goal.x + 0.5) * T, map.y + (goal.y + 0.5) * T);
    // walk; a wild friend may jump out on the way
    const met = await page.waitForFunction(() => {
      const j = (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey;
      return j && (j.phase === 'battle' || j.phase === 'memoryShow' ? 'battle' : null);
    }, null, { timeout: 6000 }).then(() => true, () => false);
    if (!met) continue;
    await page.locator('[data-correct="true"]').first().click({ force: true, timeout: 10_000 });
    await page.waitForFunction(() => (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey?.phase === 'walking', null, { timeout: 10_000 });
    const at = (await state())!.player;
    if (at.x === goal.x && at.y === goal.y) continue; // the friend sat right on the goal
    // no tap: she carries on to the tile that was tapped
    await page.waitForFunction(g => {
      const j = (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey;
      return !!j && ((j.player.x === g.x && j.player.y === g.y) || j.phase !== 'walking');
    }, goal, { timeout: 10_000 });
    resumed++;
  }
  expect(resumed, 'walks that carried on by themselves after a wild friend joined').toBeGreaterThan(0);
});

// 7 · Word Wizard on Muse's desktop, motion on: balloons bob in place and
// never leave the play area, every question of Levels 1 and 2.
test('Word Wizard Lv 2 at 1919×950: every balloon stays inside the play area', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true, levels: { reading: 2 } });
  await page.goto('/play/reading');
  await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
  await pressStart(page);
  let looked = 0;
  for (let q = 0; q < 14 && !(await finished(page)); q++) {
    await page.waitForSelector('[data-balloon]', { timeout: 20_000 });
    for (let t = 0; t < 6; t++) {
      const bad = await page.evaluate(() => {
        const field = document.querySelector('[data-play-field]') ?? document.querySelector('[data-balloon]')!.parentElement!;
        const f = field.getBoundingClientRect();
        return [...document.querySelectorAll('[data-balloon] button > span:first-child')].map(el => {
          const r = el.getBoundingClientRect();
          return r.left < f.left - 1 || r.right > f.right + 1 || r.top < f.top - 1 || r.bottom > f.bottom + 1 ? (el.closest('button') as HTMLElement).dataset.choice : null;
        }).filter(Boolean);
      });
      expect(bad, 'a balloon left the play area').toEqual([]);
      looked++;
      await page.waitForTimeout(400);
    }
    const answer = await page.evaluate(() => (window as unknown as { __kailia?: { reading?: { answer?: string } } }).__kailia?.reading?.answer ?? null);
    if (!answer) break;
    await page.locator(`[data-choice="${answer}"]`).click({ force: true });
    await page.waitForTimeout(1600);
  }
  expect(looked).toBeGreaterThan(20);
});

// 8 · Kailia's picture in Journey: never a broken image (Muse saw an
// "unavailable image" flag while it was drawn fine).
test('Journey: every picture on the map, Kailia included, has really loaded', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/journey');
  await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
  await pressStart(page);
  const starter = page.locator('.grid-cols-3 button').first();
  if (await starter.isVisible().catch(() => false)) await starter.click({ force: true });
  await page.waitForTimeout(4000);
  const broken = await page.evaluate(() => [...document.querySelectorAll('img')]
    .filter(i => i.getBoundingClientRect().width > 0 && !(i.complete && i.naturalWidth > 0))
    .map(i => `${i.src} ${i.complete ? 'broken' : 'still loading'} (${i.loading})`));
  expect(broken).toEqual([]);
});
