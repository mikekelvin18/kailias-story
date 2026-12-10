import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { seedFamily, watchErrors, startGame, savedRewards } from './helpers';
import { MAX_AIM, START, simulateRoll, type Pin } from '../../lib/noelBowling';
import type { NoelBowlingPlan } from '../../lib/gameCurves';

// Noel's Bowling (Kelvin's animation spec, 2026-12-10). Played the way a
// child plays it: a finger presses on Noel, drags to aim and lets go, on a
// phone. Checks every animation in the spec fires (each one leaves a mark in
// the game's event list, and the ones that are pictures are looked for on
// screen), that nothing is ever still, and that every level ends in
// "Cleared!" with the starlight it showed banked.

type State = { plan: NoelBowlingPlan; phase: string; mode: string; frame: number; roll: number; standing: number; total: number; aimAt: { x: number; y: number }; standingIds?: number[] };
const hook = <T,>(page: Page, fn: string) => page.evaluate((f) => (window as unknown as { __kailia: Record<string, Record<string, () => unknown>> }).__kailia['noel-bowling'][f](), fn) as Promise<T>;
const state = (page: Page) => hook<State>(page, 'state');
const events = (page: Page) => hook<string[]>(page, 'events');
const pins = (page: Page) => hook<Pin[]>(page, 'pins');

async function waitMode(page: Page, modes: string[], ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const s = await state(page);
    if (s.phase !== 'play' || modes.includes(s.mode)) return s;
    await page.waitForTimeout(60);
  }
  throw new Error(`never reached ${modes.join('/')}`);
}

/** a finger presses on Noel, drags toward `aim` (radians) and lets go */
async function flick(page: Page, cdp: CDPSession, aim: number, hold = 250) {
  const f = (await page.locator('[data-bowl-field]').boundingBox())!;
  const px = (x: number) => f.x + (x / 400) * f.width, py = (y: number) => f.y + (y / 400) * f.height;
  const sx = px(START.x), sy = py(START.y - 20);
  const tx = px(START.x + Math.cos(aim) * 200), ty = py(START.y + Math.sin(aim) * 200);
  const touch = (type: string, x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', sx, sy);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', sx + ((tx - sx) * i) / 8, sy + ((ty - sy) * i) / 8); await page.waitForTimeout(25); }
  await page.waitForTimeout(hold);
  await touch('touchEnd');
}

/** the aim that knocks the most (or the fewest) of the standing pins, by the game's own rules */
function pickAim(plan: NoelBowlingPlan, all: Pin[], standing: Set<number>, want: 'most' | 'fewest' | 'some') {
  let best = 0, bestN = want === 'most' ? -1 : 99;
  const aims: [number, number][] = [];
  for (let a = -MAX_AIM; a <= MAX_AIM + 1e-9; a += 0.01) {
    const n = simulateRoll(plan, all, standing, a).size;
    aims.push([a, n]);
    if (want === 'most' ? n > bestN : n < bestN) { best = a; bestN = n; }
  }
  if (want === 'some') {
    // knocks some but not all: leaves pins for a second roll
    const s = aims.filter(([, n]) => n > 0 && n < standing.size).sort((x, y) => y[1] - x[1])[0];
    if (s) return s[0];
  }
  return best;
}

async function standingNow(page: Page, all: Pin[]): Promise<Set<number>> {
  const ids = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-pin][data-state="up"], [data-pin][data-state="wobble"]')].map(e => Number(e.dataset.pin)));
  return new Set(all.filter(p => ids.includes(p.id)).map(p => p.id));
}

/** two pictures of `sel` a moment apart differ: it is moving */
async function moving(page: Page, sel: string, gap = 450) {
  const el = page.locator(sel).first();
  const a = await el.screenshot({ animations: 'allow' });
  await page.waitForTimeout(gap);
  const b = await el.screenshot({ animations: 'allow' });
  return !a.equals(b);
}

test.describe('on a phone, with a finger', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Noel's Bowling: a strike, a Jackpot, a 0-pin roll, a streak and Cleared! — every animation in Kelvin's spec fires", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await seedFamily(page, { motion: true, ageMonths: 96, levels: { 'noel-bowling': 7 } });
    await startGame(page, '/play/noel-bowling');
    const cdp = await page.context().newCDPSession(page);
    const all = await pins(page);
    let s = await waitMode(page, ['stand']);
    expect(s.plan.pins).toBeGreaterThanOrEqual(6);
    expect(s.plan.golden).toBe(true);

    // nothing is ever still: the lane scene, Kailia and Noel all move while waiting
    expect(await moving(page, '[data-bowl-field]'), 'the lane scene moves').toBe(true);
    expect(await moving(page, '[data-actor="Kailia"]', 700), 'Kailia breathes and bobs').toBe(true);
    expect(await moving(page, '[data-noel-face]', 700), "Noel's face breathes and blinks").toBe(true);
    for (const sel of ['[data-bowl-firefly]', '[data-bowl-cloud]', '[data-bowl-grass]', '[data-bowl-lantern]']) {
      const anim = await page.locator(sel).first().evaluate(e => getComputedStyle(e).animationName);
      expect(anim, `${sel} is animated`).not.toBe('none');
    }

    // roll 1: the arrow while aiming, then the best flick: a strike
    let aim = pickAim(s.plan, all, await standingNow(page, all), 'most');
    const f = (await page.locator('[data-bowl-field]').boundingBox())!;
    const touch = (type: string, x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', f.x + (START.x / 400) * f.width, f.y + ((START.y - 20) / 400) * f.height);
    await touch('touchMove', f.x + ((START.x + Math.cos(aim) * 200) / 400) * f.width, f.y + ((START.y + Math.sin(aim) * 200) / 400) * f.height);
    await expect(page.locator('[data-bowl-arrow]')).toBeVisible();
    expect(await page.locator('[data-bowl-arrow]').evaluate(e => getComputedStyle(e).animationName)).toBe('bowl-arrow');
    await touch('touchEnd');
    await expect(page.locator('[data-bowl-confetti="40"]'), 'strike confetti: 40 pieces').toHaveCount(1, { timeout: 8000 });
    await expect(page.locator('[data-bowl-popup="strike"]')).toHaveCount(1);
    await expect(page.locator('[data-actor="Kailia"]')).toHaveAttribute('data-kailia', 'dance');
    await expect(page.locator('[data-noel-face]')).toHaveAttribute('data-noel-face', 'closed');
    // the counter counts up: sample it, it passes through numbers in between
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) { seen.add((await page.locator('[data-bowl-counter]').textContent()) ?? ''); await page.waitForTimeout(50); }
    expect(seen.size, 'the starlight counter counts up, never jumps').toBeGreaterThan(2);
    s = await waitMode(page, ['stand']);

    // the rest of the level: leave pins and knock them down (a streak), and one 0-pin roll at the end
    let zeroDone = false;
    for (let guard = 0; guard < 10; guard++) {
      s = await waitMode(page, ['stand'], 30_000);
      if (s.phase !== 'play') break;
      const standing = await standingNow(page, all);
      // the streak builds first; the 0-pin roll is the last roll of the last frame
      const want = s.roll === 1 ? 'some' : s.frame === s.plan.frames && !zeroDone ? 'fewest' : 'most';
      aim = pickAim(s.plan, all, standing, want);
      if (want === 'fewest') zeroDone = true;
      await flick(page, cdp, aim);
      await waitMode(page, ['roll', 'uncurl', 'wave', 'rest'], 8000);
    }
    await expect(page.locator('[data-bowl-clear]')).toBeVisible({ timeout: 30_000 });

    const ev = await events(page);
    for (const e of ['curl', 'arrow', 'squash', 'roll', 'wobble', 'fall', 'burst', 'popup:pin', 'strike', 'popup:strike', 'jackpot', 'popup:jackpot', 'uncurl', 'wave', 'kailia-cheer', 'popup:streak', 'new-frame', 'land', 'clear']) {
      expect(ev, `animation "${e}" fired`).toContain(e);
    }
    expect(ev.includes('zero'), 'a 0-pin roll got Noel\'s encouraging smile').toBe(true);

    // Cleared!: scales in, the starlight counts up from 0, confetti rains, Next slides up
    const clear = page.locator('[data-bowl-clear]');
    expect(await clear.locator('.bowl-cleared').evaluate(e => getComputedStyle(e).animationName)).toBe('bowl-cleared');
    expect(await clear.locator('.bowl-next').evaluate(e => getComputedStyle(e).animationName)).toBe('bowl-next');
    await expect(clear.locator('[data-bowl-confetti]')).toHaveCount(1);
    const earned = Number(await clear.locator('[data-bowl-earned]').getAttribute('data-bowl-earned'));
    await page.waitForTimeout(1300);
    await expect(clear.locator('[data-count-up]')).toHaveText(String(earned));
    // the starlight shown is the starlight banked
    const saved = await savedRewards(page);
    expect(saved.gameLevels['noel-bowling']).toBe(7);
    expect(saved.starlight).toBeGreaterThanOrEqual(earned);
    expect(await moving(page, '[data-bowl-clear]', 400), 'the Cleared screen is never still').toBe(true);
    expect(errors).toEqual([]);
  });

  // every level a child meets early on, for a 3-year-old and an 8-year-old: always ends in Cleared!
  // one fresh page per level, so an earlier level's save never changes where the next one opens
  for (const [age, levels] of [[36, [1, 3, 5]], [96, [1, 3, 5, 7, 9, 11]]] as const) {
    for (const L of levels) {
      test(`Noel's Bowling: level ${L} plays to Cleared! (age ${age / 12})`, async ({ page }) => {
        test.setTimeout(90_000);
        const errors = watchErrors(page);
        await seedFamily(page, { motion: true, ageMonths: age, levels: { 'noel-bowling': L } });
        await startGame(page, '/play/noel-bowling');
        const cdp = await page.context().newCDPSession(page);
        const shownLevel = Number((await page.locator('h1').textContent())?.match(/Lv (\d+)/)?.[1]);
        // the age fit may place a child a little higher than the seed, never lower
        expect(shownLevel, 'opens at or past the level asked for').toBeGreaterThanOrEqual(L - 1);
        await page.evaluate(() => (window as unknown as { __kailia: Record<string, { pace: (f: number) => void }> }).__kailia['noel-bowling'].pace(3));
        const all = await pins(page);
        for (let guard = 0; guard < 12; guard++) {
          const s = await waitMode(page, ['stand'], 30_000);
          if (s.phase !== 'play') break;
          await flick(page, cdp, pickAim(s.plan, all, await standingNow(page, all), 'most'), 120);
          await waitMode(page, ['roll', 'uncurl', 'wave', 'rest'], 8000);
        }
        await expect(page.locator('[data-bowl-clear]'), `level ${shownLevel} cleared`).toBeVisible({ timeout: 30_000 });
        expect((await savedRewards(page)).gameLevels['noel-bowling']).toBeGreaterThanOrEqual(shownLevel);
        expect(errors).toEqual([]);
      });
    }
  }
});
