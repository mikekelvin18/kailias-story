import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, startGame, savedRewards } from './helpers';

// Noel's Roll (Firefly Forest, Kelvin 2026-12-08): Noel curls into a panda
// ball and rolls down the hill; a tap makes him bounce over logs and up to
// the fireflies. A bump is never a fail. At the bottom he rocks to a stop by
// a friend's picnic, sits up dizzy and pops up with a ta-da.
// Played with real touch taps on a phone, by a child who never taps, and on
// the 1919×950 desktop the outside reviewers use.

type Next = { phase: string; airborne: boolean; kind: string | null; y: number; ttc: number | null; hop: number };
const next = (page: Page) => page.evaluate(() => (window as unknown as { __kailia?: Record<string, { next: () => Next }> }).__kailia?.['noel-roll']?.next() ?? null);
const result = (page: Page) => page.evaluate(() => (window as unknown as { __kailia: Record<string, { result: () => { cleared: number; bumps: number; caught: number; bugs: number; status: string[] } }> }).__kailia['noel-roll'].result());

/** Plays to the picnic. `tapper` taps at the best moment for every log and firefly (or never). */
async function rollDown(page: Page, tapper: ((x: number, y: number) => Promise<void>) | null) {
  const field = page.locator('[data-noel-roll-field]');
  await expect(field).toBeVisible();
  // a robot's tap lags (a finger's doesn't): play the timing runs at half speed
  if (tapper) await page.evaluate(() => (window as unknown as { __kailia: Record<string, { pace: (f: number) => void }> }).__kailia['noel-roll'].pace(0.5));
  const end = Date.now() + 120_000;
  let lastTapFor = -1;
  // A robot's tap takes time to arrive (up to 0.4 s on a busy check machine,
  // a finger's is instant): aim that much earlier, measured as it plays.
  let tapLag = 0.12;
  while (Date.now() < end) {
    const asked = Date.now();
    const st = await next(page);
    const readLag = (Date.now() - asked) / 1000;
    if (!st) { await page.waitForTimeout(40); continue; }
    if (st.phase === 'party') break;
    if (tapper && st.phase === 'rolling' && st.kind && st.ttc !== null && !st.airborne) {
      // logs: bounce so the top of the bounce is right over it; fireflies: early in the bounce
      const best = st.kind === 'bug' ? st.hop * (st.y > 100 ? 0.5 : 0.25) : st.hop / 2;
      const lands = st.ttc - (readLag / 2 + tapLag) * 0.5; // where the tap will really land
      if (lands - best < 0.05 && st.ttc > 0 && lastTapFor !== Math.round(st.ttc * 1000 + Date.now())) {
        const sent = Date.now();
        const box = (await field.boundingBox())!;
        await tapper(box.x + box.width * (0.3 + Math.random() * 0.5), box.y + box.height * (0.3 + Math.random() * 0.5));
        tapLag = Math.min(0.4, tapLag * 0.5 + ((Date.now() - sent) / 1000) * 0.6 * 0.5);
        lastTapFor = Math.round(st.ttc * 1000 + Date.now());
        await page.waitForTimeout(st.hop * 1000 * 0.6 / 0.5);
      }
    }
    await page.waitForTimeout(12);
  }
  await expect(field).toHaveAttribute('data-phase', 'party');
}

/** Only one Noel in the field, standing on the path, clear of his friends. */
async function checkParty(page: Page) {
  const field = page.locator('[data-noel-roll-field]');
  await expect(field.locator('[data-actor="noel"]')).toHaveCount(1);
  const f = (await field.boundingBox())!;
  const shown = field.locator('[data-actor="noel"] [data-roll-pose]').filter({ has: page.locator(':scope') });
  const noel = await page.evaluate(() => {
    const el = [...document.querySelectorAll<HTMLElement>('[data-noel-roll-field] [data-roll-pose]')].find(e => getComputedStyle(e).opacity !== '0')!;
    return el.getBoundingClientRect().toJSON() as DOMRect;
  });
  expect(shown).toBeTruthy();
  expect(noel.left).toBeGreaterThanOrEqual(f.x);
  expect(noel.right).toBeLessThanOrEqual(f.x + f.width);
  expect(noel.top).toBeGreaterThanOrEqual(f.y);
  const pet = await page.locator('[data-noel-roll-field] [data-pet] img, [data-noel-roll-field] [data-pet] [data-actor]').first().boundingBox();
  if (pet) expect(pet.x, 'the friend stands beside Noel, not on him').toBeGreaterThan(noel.left + noel.width * 0.6);
}

test.describe('on a phone, with a finger', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Noel's Roll: tapping on time clears every log, catches fireflies, and the level is saved", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await seedFamily(page, { motion: true });
    await startGame(page, '/play/noel-roll');
    await rollDown(page, (x, y) => page.touchscreen.tap(x, y));
    await checkParty(page);
    const r = await result(page);
    expect(r.bumps, 'every log cleared with a well-timed tap').toBe(0);
    expect(r.cleared).toBeGreaterThan(3);
    expect(r.caught).toBe(r.bugs);
    await expect(page.getByTestId('game-finish')).toBeVisible({ timeout: 15_000 });
    expect((await savedRewards(page)).gameLevels['noel-roll']).toBe(1);
    expect(errors).toEqual([]);
  });

  test("Noel's Roll: a child who never taps still rolls to the picnic, gently (a bump is never a fail)", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await seedFamily(page, { motion: true });
    await startGame(page, '/play/noel-roll');
    await rollDown(page, null);
    const r = await result(page);
    expect(r.bumps).toBeGreaterThan(0);
    expect(r.cleared).toBe(0);
    await checkParty(page);
    await expect(page.getByTestId('game-finish')).toBeVisible({ timeout: 15_000 });
    expect((await savedRewards(page)).gameLevels['noel-roll']).toBe(1);
    expect(errors).toEqual([]);
  });
});

test.describe('on the reviewers\' computer screen', () => {
  test.use({ viewport: { width: 1919, height: 950 } });

  test("Noel's Roll: the hill is big on a computer, fits the screen, and Space bounces too", async ({ page }) => {
    test.setTimeout(180_000);
    await seedFamily(page, { motion: true });
    await startGame(page, '/play/noel-roll');
    const f = (await page.locator('[data-noel-roll-field]').boundingBox())!;
    expect(f.width, 'not a narrow phone column').toBeGreaterThan(560);
    expect(f.y + f.height).toBeLessThanOrEqual(950);
    await rollDown(page, async () => { await page.keyboard.press('Space'); });
    const r = await result(page);
    expect(r.bumps).toBe(0);
    await checkParty(page);
  });
});
