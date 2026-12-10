import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { seedFamily, watchErrors, startGame, savedRewards } from './helpers';

// Gentle Garden (Firefly Forest, Kelvin 2026-12-09): trim the little tree to
// its glowing outline. Played with REAL finger swipes (touch events) on an
// upright phone, every level to "Cleared.": a clean cut, a close cut, a cut
// inside the line, a Critical (one sweep along a row), a Streak, a plain
// fruit, the golden Jackpot fruit, then the level clear with its bloom.
// Every animation Kelvin listed must fire, the Shape % must never jump and
// Kailia and Noel must never stand frozen.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });

type P = { x: number; y: number };
type Sprig = { id: number; b: P; n: P; len: number; row: number | null };
type State = {
  phase: string; level: number; target: number; tally: number; shown: number; shape: number; maxStep: number; timeScale: number;
  sprigs: Sprig[]; fruits: { id: number; golden: boolean; x: number; y: number; vx: number }[];
  plan: { cleanTol: number; insideTol: number }; events: { kind: string; t: number }[];
};
const state = (page: Page) => page.evaluate(() => (window as unknown as { __kailia: Record<string, { state: () => unknown }> }).__kailia['gentle-garden'].state()) as Promise<State>;
const SHOTS = process.env.GG_SHOTS; // a folder: save pictures of each moment to look at

/** a real finger: touchStart → touchMoves → touchEnd, through the given field points */
async function swipe(page: Page, cdp: CDPSession, pts: P[], steps = 4) {
  const box = (await page.locator('[data-gg-field]').boundingBox())!;
  const k = box.width / 400;
  // the field shows 90 units of open sky above the garden (drawn only)
  const at = (p: P) => ({ x: box.x + p.x * k, y: box.y + (p.y + 90) * k });
  const first = at(pts[0]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...first, id: 1 }] });
  for (let i = 1; i < pts.length; i++) {
    const a = at(pts[i - 1]), b = at(pts[i]);
    for (let s = 1; s <= steps; s++) {
      const q = { x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...q, id: 1 }] });
    }
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** a short cut straight across a sprig, `d` units outside the glowing line (− = inside) */
function across(s: Sprig, d: number, half = 26): P[] {
  const side = { x: -s.n.y, y: s.n.x };
  const c = { x: s.b.x + s.n.x * d, y: s.b.y + s.n.y * d };
  return [{ x: c.x - side.x * half, y: c.y - side.y * half }, { x: c.x + side.x * half, y: c.y + side.y * half }];
}

const has = (st: State, kind: string, after = 0) => st.events.filter(e => e.kind === kind && e.t >= after).length;

async function cutUntil(page: Page, cdp: CDPSession, kind: string, d: (s: Sprig, st: State) => number, half = 26) {
  for (let i = 0; i < 12; i++) {
    const before = await state(page);
    // a sprig with no other sprig near it, so the short cut can only touch this one
    const alone = (x: Sprig) => before.sprigs.every(o => o === x || Math.hypot(o.b.x - x.b.x, o.b.y - x.b.y) > 64);
    const s = before.sprigs.find(x => x.len > 18 && x.row == null && alone(x)) ?? before.sprigs.find(x => x.len > 18 && x.row == null) ?? before.sprigs.find(x => x.row == null) ?? before.sprigs[0];
    if (!s) { await page.waitForTimeout(400); continue; }
    const n0 = has(before, kind);
    await swipe(page, cdp, across(s, d(s, before), half));
    await page.waitForTimeout(120);
    const aft = await state(page);
    if (process.env.GG_DEBUG) console.log('cut', kind, s.id, JSON.stringify(aft.events.slice(-5)));
    if (has(aft, kind) > n0) return;
    await page.waitForTimeout(300);
  }
  throw new Error(`could not make a ${kind} cut`);
}

/** three sprigs side by side on one pad: one sweep through all three, right on the line */
async function sweepRow(page: Page, cdp: CDPSession) {
  for (let i = 0; i < 40; i++) {
    const st = await state(page);
    const ss = st.sprigs;
    const rows = new Map<number, Sprig[]>();
    for (const x of ss) if (x.row != null) rows.set(x.row, [...(rows.get(x.row) ?? []), x]);
    const row = [...rows.values()].find(r => r.length >= 3);
    if (row) {
      // order them along the line
      const a = row[0];
      const dir = { x: -a.n.y, y: a.n.x };
      row.sort((p, q) => (p.b.x * dir.x + p.b.y * dir.y) - (q.b.x * dir.x + q.b.y * dir.y));
      const pts = row.map(s => ({ x: s.b.x + s.n.x * 3, y: s.b.y + s.n.y * 3 }));
      const f = row[0], l = row[row.length - 1];
      const before = has(st, 'critical');
      await swipe(page, cdp, [
        { x: pts[0].x - (-f.n.y) * 22, y: pts[0].y - f.n.x * 22 }, ...pts,
        { x: pts[pts.length - 1].x + (-l.n.y) * 22, y: pts[pts.length - 1].y + l.n.x * 22 },
      ], 5);
      await page.waitForTimeout(150);
      const aft = await state(page);
      if (process.env.GG_DEBUG) console.log('sweep', JSON.stringify(row.map(r => [r.id, Math.round(r.b.x), Math.round(r.b.y)])), JSON.stringify(aft.events.slice(-6)));
      if (has(aft, 'critical') > before) return;
      await page.waitForTimeout(600);
      continue;
    }
    if (process.env.GG_DEBUG) console.log('norow', JSON.stringify(ss.map(x => [x.id, x.row])));
    // no row on the tree right now: trim one cleanly to make room for a new row
    const st2 = await state(page);
    const lone = st2.sprigs.find(x => x.row == null) ?? st2.sprigs[0];
    if (lone) await swipe(page, cdp, across(lone, 3));
    await page.waitForTimeout(900);
  }
  throw new Error('no Critical');
}

async function sliceFruit(page: Page, cdp: CDPSession, golden: boolean) {
  const kind = golden ? 'jackpot' : 'fruit';
  // the robot plays with the garden slowed down, so it calls the next fruit
  // now instead of waiting (fruit come every few seconds for a child)
  if (golden) await page.evaluate(() => (window as unknown as { __kailia: Record<string, { golden: () => void }> }).__kailia['gentle-garden'].golden());
  else await page.evaluate(() => (window as unknown as { __kailia: Record<string, { fruit: () => void }> }).__kailia['gentle-garden'].fruit());
  for (let i = 0; i < 120; i++) {
    const st = await state(page);
    const f = st.fruits.find(x => x.golden === golden && x.x > 40 && x.x < 360);
    if (f) {
      // a slow machine answers late: slice along the fruit's own path, wide
      // enough that it is under the finger wherever it has drifted to
      const ahead = f.x + f.vx * 0.15;
      const n0 = has(st, kind);
      // (the finger must start inside the garden, or the garden never hears it)
      const from = Math.max(6, ahead - 70), to = Math.min(394, ahead + 70);
      await swipe(page, cdp, [{ x: from, y: f.y }, { x: to, y: f.y }], 6);
      await page.waitForTimeout(80);
      const after = await state(page);
      if (has(after, kind) > n0) {
        // Kelvin 2026-12-10: a cut fruit bursts: halves, juice and a splash are drawn
        for (const part of ['half', 'splat']) await expect.poll(() => page.locator(`[data-gg-juice="${part}"]`).count(), { message: `fruit ${part} drawn`, timeout: 1500 }).toBeGreaterThan(0);
        return after;
      }
    }
    await page.waitForTimeout(150);
  }
  throw new Error(`no ${kind}`);
}

/** Kelvin 2026-12-10: popups stack above the canopy, never on each other, never on the tree */
async function popupsClear(page: Page, where: string) {
  const bad = await page.evaluate(() => {
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const pops = [...document.querySelectorAll<HTMLElement>('[data-gg-popup]')]
      .filter(el => Number(getComputedStyle(el).opacity) > 0.05)
      .map(el => ({ kind: el.dataset.ggPopup, r: el.firstElementChild!.getBoundingClientRect(), all: el.getBoundingClientRect() }));
    const tree = [...document.querySelectorAll('[data-gg-target] ellipse, [data-sprig]')].map(el => el.getBoundingClientRect());
    const out: string[] = [];
    pops.forEach((p, i) => {
      pops.slice(i + 1).forEach(q => { if (hit(p.all, q.all)) out.push(`${p.kind} on ${q.kind}`); });
      if (tree.some(t => hit(p.r, t))) out.push(`${p.kind} on the tree`);
    });
    return out;
  });
  expect(bad, `popups at ${where}`).toEqual([]);
}

/** Kelvin 2026-12-10: on a 390-wide phone nothing is cut off at the bottom */
async function onScreen(page: Page, sel: string, what: string) {
  const r = await page.locator(sel).first().evaluate(el => { const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: innerHeight }; });
  expect(r.bottom, `${what} fits on the screen (bottom ${Math.round(r.bottom)} of ${r.h})`).toBeLessThanOrEqual(r.h);
  expect(r.top).toBeGreaterThanOrEqual(0);
}

async function shot(page: Page, name: string) {
  await popupsClear(page, name);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** two pictures of a character 700 ms apart must differ: it never sits frozen */
async function moving(page: Page, sel: string) {
  const el = page.locator(sel).first();
  const a = await el.screenshot();
  await page.waitForTimeout(700);
  const b = await el.screenshot();
  return !a.equals(b);
}

test('Gentle Garden: every level played with finger swipes, every animation fires', async ({ page }) => {
  test.setTimeout(420_000);
  const errors = watchErrors(page);
  await seedFamily(page, { ageMonths: 96, motion: true });
  const cdp = await page.context().newCDPSession(page);
  // GG_SLOW=4 plays it like a busy check machine (CPU 4x slower)
  if (process.env.GG_SLOW) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.GG_SLOW) });
  await startGame(page, '/play/gentle-garden');

  for (const [level, scene] of [[1, 'moon'], [2, 'rain'], [3, 'spring']] as const) {
    const field = page.locator('[data-gg-field]');
    await expect(field).toBeVisible();
    await expect(field).toHaveAttribute('data-scene', scene);
    await page.waitForTimeout(2700); // the level's name shows, then fades
    await shot(page, `L${level}-start`);
    await onScreen(page, '[data-read-aloud]', `L${level} Noel's opening words`);

    // the outline pulses, the tree sways, leaves shimmer, characters move
    const op = await page.locator('[data-gg-target]').evaluate(el => getComputedStyle(el).animationName);
    expect(op).toBe('gg-pulse');
    // the tree sways ±2° once a second: sample it for a second
    const degs: number[] = [];
    for (let i = 0; i < 10; i++) { degs.push((await state(page) as unknown as { deg: number }).deg); await page.waitForTimeout(100); }
    expect(Math.max(...degs) - Math.min(...degs), 'the tree sways').toBeGreaterThan(2.5);
    expect(Math.max(...degs.map(Math.abs)), 'gently: about 2 degrees').toBeLessThan(3.5);
    expect(await moving(page, '[data-actor="Kailia"]'), 'Kailia moves while idle').toBe(true);
    expect(await moving(page, '[data-actor="noel"]'), 'Noel moves while idle').toBe(true);

    const t0 = (await state(page)).events.at(-1)?.t ?? 0;
    // watch every mood Noel shows from here on (his cheer lasts 1.3 s: a slow
    // machine can be busy taking a picture while it plays)
    await page.evaluate(() => {
      const w = window as unknown as { __ggMoods: string[]; __ggObs?: MutationObserver };
      w.__ggMoods = [];
      w.__ggObs?.disconnect();
      const el = document.querySelector('[data-actor="noel"]')!;
      w.__ggObs = new MutationObserver(() => w.__ggMoods.push(el.getAttribute('data-mood') ?? ''));
      w.__ggObs.observe(el, { attributes: true, attributeFilter: ['data-mood'] });
    });
    // a robot's swipe lags (a finger's doesn't): the cutting is played with the sway slowed
    await page.evaluate(() => (window as unknown as { __kailia: Record<string, { pace: (f: number) => void }> }).__kailia['gentle-garden'].pace(0.3));
    // 1. a clean cut: +1 popup, chime, Kailia claps, the piece falls
    await cutUntil(page, cdp, 'clean', () => 3);
    await expect(page.locator('[data-gg-popup="plus"]').first()).toBeAttached();
    await shot(page, `L${level}-clean`);
    // 2. a close cut: "Close cut", the tree wobbles, Noel says so close
    await cutUntil(page, cdp, 'close', (s, st) => Math.min(s.len - 3, st.plan.cleanTol + 10));
    await expect(page.locator('[data-gg-popup="close"]').first()).toBeAttached();
    await expect(page.locator('[data-read-aloud]').first()).toHaveText('So close! Try again!');
    await shot(page, `L${level}-close`);
    // 3. inside the line: it regrows, "Gentle hands", Kailia claps
    await page.waitForTimeout(800);
    await cutUntil(page, cdp, 'inside', (_s, st) => -st.plan.insideTol - 10, 14);
    await expect(page.locator('[data-read-aloud]').first()).toHaveText('Gentle hands, try again!');
    await page.waitForTimeout(250);
    await shot(page, `L${level}-inside-regrow`);
    // 4. a Critical: one long sweep along a row (that's three in a row too: a Streak)
    await page.waitForTimeout(700);
    await sweepRow(page, cdp);
    await expect(page.locator('[data-gg-gold-trail]').first()).toBeAttached();
    await shot(page, `L${level}-critical`);
    await expect.poll(async () => has(await state(page), 'streak', t0)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __ggMoods: string[] }).__ggMoods.includes('thumbs-up')), 'Noel cheered on the streak').toBe(true);
    // 5. a floating fruit and the golden Jackpot fruit (slow-motion moment)
    await sliceFruit(page, cdp, false);
    const jp = await sliceFruit(page, cdp, true);
    expect(has(jp, 'slowmo'), 'Jackpot slow motion').toBeGreaterThan(0);
    await page.waitForTimeout(120);
    await shot(page, `L${level}-jackpot`);

    // keep trimming cleanly until the level clears
    let half = false;
    for (let i = 0; i < 120; i++) {
      const st = await state(page);
      if (st.phase !== 'play') break;
      const s = st.sprigs[0];
      if (s) await swipe(page, cdp, across(s, 3));
      await page.waitForTimeout(260);
      await popupsClear(page, `L${level} trim ${i}`);
      const pct = Number(await page.locator('[data-gg-shape]').getAttribute('data-gg-shape'));
      if (!half && pct >= 50) { half = true; await shot(page, `L${level}-50`); }
    }
    await expect(page.locator('[data-gg-cleared]')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(500);
    await shot(page, `L${level}-cleared-0.5s`);
    await expect(page.locator('[data-gg-flower]').first()).toBeAttached();
    await expect(page.locator('[data-gg-next]')).toBeVisible();
    await page.waitForTimeout(1200);
    await shot(page, `L${level}-cleared-1.7s`);
    await onScreen(page, '[data-gg-cleared]', `L${level} Cleared card with both buttons and Noel's line`);
    const st = await state(page);
    const fired = new Set(st.events.map(e => e.kind));
    for (const k of ['clean', 'snip', 'juice', 'close', 'inside', 'regrow', 'wobble', 'clap', 'critical', 'sparkle-trail', 'streak', 'thumbs', 'fruit', 'jackpot', 'confetti', 'slowmo', 'cleared', 'bloom', 'confetti-rain', 'count-up']) {
      expect(fired.has(k), `${k} fired on level ${level}`).toBe(true);
    }
    // the most one smooth frame moved the Shape % toward its new value, as a share of the way: an
    // easeOut over 600 ms moves at most ~16% in a 34 ms frame; a jump would be 100%
    expect(st.maxStep, 'Shape % never jumps').toBeLessThan(0.25);
    expect(Number(await page.locator('[data-gg-count]').textContent())).toBe(Math.max(10, st.tally));
    expect(await moving(page, '[data-actor="Kailia"]'), 'Kailia still moves at the party').toBe(true);
    if (level < 3) {
      await page.locator('[data-gg-next] button').tap({ force: true });
      await expect(page.getByTestId('game-intro')).toBeVisible();
      await page.locator('[data-testid="game-intro"] .gf-cta').first().click({ force: true });
      await expect(page.getByTestId('game-intro')).toHaveCount(0);
    }
  }
  const saved = await savedRewards(page);
  expect(saved.gameLevels['gentle-garden']).toBe(3);
  expect(errors).toEqual([]);
});
