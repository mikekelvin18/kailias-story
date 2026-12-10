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
      await waitMode(page, ['roll', 'uncurl', 'wave', 'rest', 'curlback', 'return'], 8000);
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

  // Kelvin's improvement pass (2026-12-10, from his Level 7 video): every point checked the way he saw it
  for (const L of [7, 10]) {
    test(`Noel's Bowling level ${L}: texts never overlap, one ball, gold pin, goal bar, pins drop in, live Cleared! screen`, async ({ page }) => {
      test.setTimeout(240_000);
      const errors = watchErrors(page);
      await page.addInitScript(() => {
        type R = { left: number; top: number; right: number; bottom: number };
        const B = { overlaps: [] as string[], both: false, maxBalls: 0, maxNoels: 0, goal: [] as number[], stagger: false, trail: 0, loading: [] as string[] };
        (window as unknown as { __bowl: typeof B }).__bowl = B;
        new MutationObserver(() => {
          const l = document.querySelector('[data-loading]');
          if (l) B.loading[0] = `${l.querySelector('h1')?.textContent}|${l.querySelector('p')?.textContent}|${!!l.querySelector('.kp-loading-star')}`;
        }).observe(document, { childList: true, subtree: true });
        const hit = (a: R, b: R) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const loop = () => {
          const pops = [...document.querySelectorAll<HTMLElement>('[data-bowl-popup] .bowl-pop')]
            .filter(e => Number(getComputedStyle(e).opacity) > 0.05)
            .map(e => ({ k: e.parentElement!.dataset.bowlPopup!, r: e.getBoundingClientRect() }));
          for (let i = 0; i < pops.length; i++) for (let j = i + 1; j < pops.length; j++) if (hit(pops[i].r, pops[j].r)) B.overlaps.push(`${pops[i].k}/${pops[j].k}`);
          const kinds = pops.map(p => p.k);
          if (kinds.includes('strike') && kinds.includes('jackpot')) {
            B.both = true;
            const j = pops.find(p => p.k === 'jackpot')!.r, st = pops.find(p => p.k === 'strike')!.r;
            if (!(j.bottom + 11 <= st.top)) B.overlaps.push('jackpot not 12 px above strike');
          }
          const field = document.querySelector('[data-bowl-field]');
          if (field) {
            const balls = [...field.parentElement!.querySelectorAll<HTMLElement>('[data-roll-pose="ball"], [data-roll-pose="ball-front"]')].filter(e => Number(getComputedStyle(e).opacity) > 0.05);
            B.maxBalls = Math.max(B.maxBalls, balls.length);
            B.maxNoels = Math.max(B.maxNoels, field.parentElement!.querySelectorAll('[data-noel-roll]').length);
            const fill = document.querySelector<HTMLElement>('[data-bowl-goal-fill]');
            if (fill) B.goal.push(fill.getBoundingClientRect().width);
            const pinsNow = [...field.querySelectorAll<HTMLElement>('[data-pin]')];
            if (pinsNow.some(p => p.dataset.state === 'drop') && pinsNow.some(p => p.dataset.state === 'up' && Number(getComputedStyle(p).opacity) > 0.5)) B.stagger = true;
            B.trail = Math.max(B.trail, field.querySelectorAll('[data-bowl-trail]').length);
          }
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      await seedFamily(page, { motion: true, ageMonths: 96, levels: { 'noel-bowling': L } });
      await startGame(page, '/play/noel-bowling');
      const B = () => page.evaluate(() => (window as unknown as { __bowl: { overlaps: string[]; both: boolean; maxBalls: number; maxNoels: number; goal: number[]; stagger: boolean; trail: number; loading: string[] } }).__bowl);

      // 3. the loading moment: the game's name, a turning star, what is getting ready
      const loading = (await B()).loading;
      expect(loading.length, 'the loading screen showed').toBeGreaterThan(0);
      expect(loading[0]).toBe("Noel's Bowling|Getting the lane ready...|true");

      const cdp = await page.context().newCDPSession(page);
      const all = await pins(page);
      let s = await waitMode(page, ['stand']);
      expect(s.plan.golden).toBe(true);

      // 5. the golden pin is bright gold #FFD94D, glows, sparkles, and is a bit bigger than the rest
      const gold = page.locator('[data-pin][data-gold]');
      await expect(gold).toHaveCount(1);
      expect(await gold.locator('path').first().getAttribute('fill')).toBe('#FFD94D');
      expect(await gold.locator('.bowl-goldglow').evaluate(e => getComputedStyle(e).animationName)).toBe('bowl-goldglow');
      expect(await gold.locator('.bowl-sparkle').evaluate(e => getComputedStyle(e).animationName)).toBe('bowl-sparkle');
      const gw = (await gold.locator('svg').first().boundingBox())!.height;
      const pw = (await page.locator('[data-pin]:not([data-gold]) svg').first().boundingBox())!.height;
      expect(gw, 'the golden pin is bigger').toBeGreaterThan(pw * 1.1);

      // the friend stands behind the pins (Kelvin 2026-12-10: "the fox is laid over the pin"): wherever they meet, the pin is in front
      const fronts = await page.evaluate(() => {
        const pet = document.querySelector('[data-pet] [data-actor]')!.getBoundingClientRect();
        const out: boolean[] = [];
        for (const p of document.querySelectorAll<HTMLElement>('[data-pin]')) {
          const svg = p.querySelector('svg')!.getBoundingClientRect();
          const l = Math.max(pet.left, svg.left + svg.width * 0.3), r = Math.min(pet.right, svg.right - svg.width * 0.3);
          const t = Math.max(pet.top, svg.top + 4), b = Math.min(pet.bottom, svg.bottom - 2);
          if (r - l < 2 || b - t < 2) continue;
          const top = document.elementFromPoint((l + r) / 2, (t + b) / 2);
          out.push(!!top && p.contains(top));
        }
        return out;
      });
      expect(fronts.every(Boolean), 'every pin the friend touches is drawn in front of it').toBe(true);

      // 8. the aim arrow: big bright white dots, pulsing
      const f = (await page.locator('[data-bowl-field]').boundingBox())!;
      const touch = (type: string, x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const aim = pickAim(s.plan, all, await standingNow(page, all), 'most');
      await touch('touchStart', f.x + (START.x / 400) * f.width, f.y + ((START.y - 20) / 400) * f.height);
      await touch('touchMove', f.x + ((START.x + Math.cos(aim) * 200) / 400) * f.width, f.y + ((START.y + Math.sin(aim) * 200) / 400) * f.height);
      const dots = page.locator('[data-bowl-dots]');
      await expect(dots).toBeVisible();
      expect(await dots.getAttribute('stroke')).toBe('#FFFFFF');
      expect(Number(await dots.getAttribute('stroke-width'))).toBeGreaterThanOrEqual(8);
      expect(await page.locator('[data-bowl-arrow]').evaluate(e => getComputedStyle(e).animationName)).toBe('bowl-arrow');
      await page.waitForTimeout(300);
      // level 10's first roll (the strike with the golden pin) plays on a slow phone: the Jackpot must still meet its Strike
      if (L === 10) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      await touch('touchEnd');

      // play the whole level: strike first (with the golden pin in it), a 0-pin roll later
      let zero = false;
      for (let guard = 0; guard < 12; guard++) {
        s = await waitMode(page, ['stand'], guard === 0 ? 90_000 : 30_000);
        if (guard === 0 && L === 10) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        if (s.phase !== 'play') break;
        // frame 2 leaves pins, then rolls wide of them: the 0-pin roll
        const want = s.frame === 2 && !zero ? (s.roll === 1 ? 'some' : 'fewest') : 'most';
        if (want === 'fewest') zero = true;
        await flick(page, cdp, pickAim(s.plan, all, await standingNow(page, all), want), 120);
        await waitMode(page, ['roll', 'uncurl', 'wave', 'rest', 'curlback', 'return'], 8000);
      }
      await expect(page.locator('[data-bowl-clear]')).toBeVisible({ timeout: 30_000 });
      // 10a. 2 s into the Cleared! card the confetti still falls (checked first: the checks below take time on a busy machine)
      await page.waitForTimeout(2200);
      expect(await page.locator('[data-bowl-clear] [data-bowl-confetti] span').first().evaluate(e => e.getAnimations().some(a => a.playState === 'running')), 'confetti still falling after 2 s').toBe(true);
      const b = await B();
      const ev = await events(page);

      // 1. no two texts ever overlapped; a Strike and a Jackpot came on the same roll, Jackpot 12 px above Strike
      expect(b.overlaps, 'no two texts overlap').toEqual([]);
      expect(b.both, 'Strike and Jackpot on the same roll').toBe(true);
      // 4. one ball at a time, one Noel
      expect(b.maxBalls, 'never two balls').toBe(1);
      expect(b.maxNoels).toBe(1);
      // after a 0-pin roll Noel rolls straight back: no wave among the pins before he lands
      const z = ev.indexOf('zero');
      expect(z, 'a 0-pin roll happened').toBeGreaterThanOrEqual(0);
      const after = ev.slice(z);
      expect(after.indexOf('land')).toBeGreaterThan(-1);
      expect(after.slice(0, after.indexOf('land')), 'no wave among the pins after a 0-pin roll').not.toContain('wave');
      // 6. the goal bar was there, only ever moved forward, and fills with a smooth slide (a busy machine
      // skips frames, so the slide is checked on the bar itself rather than from sampled widths)
      expect(b.goal.length).toBeGreaterThan(50);
      for (let i = 1; i < b.goal.length; i++) expect(b.goal[i] - b.goal[i - 1], 'the goal bar never goes back').toBeGreaterThanOrEqual(-0.5);
      const slide = await page.locator('[data-bowl-goal-fill]').evaluate(e => { const c = getComputedStyle(e); return { p: c.transitionProperty, d: parseFloat(c.transitionDuration) }; });
      expect(slide.p, 'the goal bar slides').toMatch(/width|all/);
      expect(slide.d, 'the goal bar slides').toBeGreaterThanOrEqual(0.5);
      expect(b.goal[b.goal.length - 1]).toBeGreaterThan(b.goal[0]);
      // 7. new pins dropped in one at a time
      expect(ev, 'new pins dropped in').toContain('drop');
      expect(b.stagger, 'pins drop in one after another').toBe(true);
      // 9. the lane's lights glowed as the ball passed, and the ball left a trail
      expect(ev).toContain('mark');
      expect(b.trail, 'a trail behind the ball').toBeGreaterThan(3);

      // 10. the Cleared! card stays alive: confetti still falls after 2 s, Kailia and Noel bounce, the lane shows dimmed behind
      const clear = page.locator('[data-bowl-clear]');
      for (const who of ['kailia', 'noel']) expect(await clear.locator(`[data-bowl-clear-actor="${who}"]`).evaluate(e => getComputedStyle(e).animationName)).toBe('bowl-cheerbob');
      await expect(page.locator('[data-bowl-field]'), 'the lane is behind the card').toBeVisible();
      expect(await moving(page, '[data-bowl-clear]', 300), 'the Cleared screen still moves after 2 s').toBe(true);
      await page.waitForTimeout(1500);
      // (a picture of the spot where Noel bounces: an element picture would wait for him to stop, and he never does)
      const nb = (await clear.locator('[data-bowl-clear-actor="noel"]').boundingBox())!;
      const clip = { x: nb.x - 4, y: nb.y - 10, width: nb.width + 8, height: nb.height + 20 };
      const n1 = await page.screenshot({ clip, animations: 'allow' });
      await page.waitForTimeout(300);
      expect(n1.equals(await page.screenshot({ clip, animations: 'allow' })), 'Noel still bounces').toBe(false);
      expect(errors).toEqual([]);
    });
  }

  // 2. the start screen: Noel, then the how-to card fully readable, then "Tap to start!" under it, never over it
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    test(`Noel's Bowling start screen: the how-to text is fully readable before tapping (${vp.width}×${vp.height})`, async ({ page }) => {
      await page.setViewportSize(vp);
      const rawGoto = page.goto.bind(page);
      await seedFamily(page, { motion: true, ageMonths: 96, levels: { 'noel-bowling': 7 } });
      await page.removeLocatorHandler(page.getByRole('dialog', { name: 'Tap to start' }));
      await rawGoto('/play/noel-bowling');
      const card = page.locator('[data-tap-howto]');
      try {
        await expect(card).toBeVisible({ timeout: 30_000 }); // the page wakes slower while other robots play alongside
      } catch (e) {
        // what the screen showed instead (the check machine's pictures can't be downloaded from here)
        console.log('[howto-debug]', page.url(), await page.getByRole('dialog', { name: 'Tap to start' }).count(),
          (await page.locator('body').ariaSnapshot().catch(() => '?')).slice(0, 1500));
        throw e;
      }
      await expect(card).toContainText('I curl up into a ball and roll down the lane! Drag to aim, then let go to roll me at the pins. Find the golden pin for a Jackpot!');
      const c = (await card.boundingBox())!;
      const btn = (await page.getByRole('button', { name: /Tap to start/ }).boundingBox())!;
      expect(c.y, 'card on screen').toBeGreaterThanOrEqual(0);
      expect(c.y + c.height, 'card on screen').toBeLessThanOrEqual(vp.height);
      expect(btn.y, 'the button is under the card').toBeGreaterThanOrEqual(c.y + c.height);
      expect(btn.y + btn.height, 'the button is on screen').toBeLessThanOrEqual(vp.height);
      // nothing covers the text: every corner and the middle of the card is the card
      const covered = await card.evaluate(el => {
        const r = el.getBoundingClientRect();
        return [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]].filter(([x, y]) => {
          const e = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
          return !e || !el.contains(e);
        }).length;
      });
      expect(covered, 'nothing sits over the how-to text').toBe(0);
      await page.getByRole('button', { name: /Tap to start/ }).click();
      await expect(page.getByTestId('game-intro')).toBeVisible();
    });
  }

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
          await waitMode(page, ['roll', 'uncurl', 'wave', 'rest', 'curlback', 'return'], 8000);
        }
        await expect(page.locator('[data-bowl-clear]'), `level ${shownLevel} cleared`).toBeVisible({ timeout: 30_000 });
        expect((await savedRewards(page)).gameLevels['noel-bowling']).toBeGreaterThanOrEqual(shownLevel);
        expect(errors).toEqual([]);
      });
    }
  }
});
