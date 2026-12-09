import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, startGame, nextLevel, savedRewards, guideLine, until, hook, clearHook } from './helpers';

// Drum Parade (Echo Caves, processing): the friend plays a beat, the child
// copies it on the big drum, and each beat copied brings a friend into the parade.

interface DrumHook { level: number; round: number; of: number; times: number[]; along: boolean; state: string }

const finished = (page: Page) => page.getByTestId('game-finish').isVisible().catch(() => false);

/** Taps the big drum at the given times (ms from the first tap), like a child keeping the beat. */
async function drum(page: Page, times: number[], touch = false) {
  const box = (await page.locator('[data-drum]').boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const start = Date.now();
  for (const t of times) {
    const wait = start + t - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
    if (touch) await page.touchscreen.tap(x, y);
    else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); }
  }
}

async function waitTurn(page: Page, after?: DrumHook) {
  return until(async () => {
    if (await finished(page)) return 'done' as const;
    const h = await page.evaluate(() => (window as unknown as { __kailia?: Record<string, DrumHook> }).__kailia?.drumParade);
    if (!h || h.state !== 'turn') return null;
    if (after && h.round === after.round && h === after) return null;
    return h;
  }, 'the child\'s turn on the drum', 30_000);
}

async function playLevel(page: Page, touch = false) {
  for (let guard = 0; guard < 12; guard++) {
    const h = await waitTurn(page);
    if (h === 'done') break;
    await drum(page, h.times, touch);
    await clearHook(page, 'drumParade');
    // the next beat (or the parade marching off)
    await until(async () => (await finished(page)) || (await page.evaluate(() => !!(window as unknown as { __kailia?: Record<string, unknown> }).__kailia?.drumParade)), 'the next beat', 30_000);
    if (await finished(page)) break;
  }
  await expect(page.getByTestId('game-finish')).toBeVisible({ timeout: 15_000 });
}

test('Drum Parade: steady and long-short beats play to the end, every friend joins the parade', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await seedFamily(page);
  await startGame(page, '/play/drum-parade');
  for (let level = 1; level <= 3; level++) {
    const first = await hook<DrumHook>(page, 'drumParade');
    expect(first.level).toBe(level);
    await playLevel(page);
    expect((await savedRewards(page)).gameLevels['drum-parade']).toBe(level);
    await clearHook(page, 'drumParade');
    await nextLevel(page);
  }
  expect(errors).toEqual([]);
});

test('Drum Parade: a long-and-short level (level 8) is judged by the beat and plays to the end', async ({ page }) => {
  test.setTimeout(180_000);
  await seedFamily(page, { levels: { 'drum-parade': 8 } });
  await startGame(page, '/play/drum-parade');
  const h = await hook<DrumHook>(page, 'drumParade');
  expect(h.level).toBe(8);
  const gaps = h.times.slice(1).map((t, i) => t - h.times[i]);
  expect(new Set(gaps).size).toBeGreaterThan(1);
  // tapping it evenly is not the same beat: a gentle "listen once more"
  const even = h.times.map((_, i) => i * 500);
  await drum(page, even);
  await until(async () => /listen once more/i.test(await guideLine(page)), 'the gentle retry line', 8000);
  expect(await guideLine(page)).not.toMatch(/wrong|great|copied/i);
  await expect(page.locator('[data-marcher]')).toHaveCount(1);
  await clearHook(page, 'drumParade');
  await playLevel(page);
  await expect(page.getByTestId('game-finish')).toBeVisible();
});

test('Drum Parade: two misses and we play it together, the lights glowing', async ({ page }) => {
  test.setTimeout(120_000);
  await seedFamily(page, { levels: { 'drum-parade': 4 } });
  await startGame(page, '/play/drum-parade');
  for (let i = 0; i < 2; i++) {
    const h = await waitTurn(page);
    if (h === 'done') throw new Error('finished early');
    await clearHook(page, 'drumParade');
    await drum(page, [0]); // one tap and stop
    await until(async () => /listen once more/i.test(await guideLine(page)), 'the gentle retry line', 8000);
  }
  const h = await waitTurn(page);
  if (h === 'done') throw new Error('finished early');
  expect(h.along).toBe(true);
  expect(await guideLine(page)).toMatch(/together/i);
  await until(async () => (await page.locator('[data-beat-dot][data-on="yes"]').count()) > 0, 'a glowing light on the beat line', 6000);
  await drum(page, h.times);
  await expect(page.locator('[data-marcher]')).toHaveCount(2, { timeout: 8000 });
});

test('Drum Parade: a phone player drums with a finger; the drum is big and on screen', async ({ browser }) => {
  test.setTimeout(150_000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await seedFamily(page);
  await startGame(page, '/play/drum-parade');
  await hook(page, 'drumParade');
  const box = (await page.locator('[data-drum]').boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(150);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  await playLevel(page, true);
  await ctx.close();
});
