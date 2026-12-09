import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, startGame, nextLevel, savedRewards, guideLine, until, hook, clearHook } from './helpers';

// Tidy-Up Helper (Owl's Tower, processing): Noel gives a tidy-up order,
// the child taps each thing and then the place it lives, in order.

interface TidyHook { level: number; order: number; of: number; steps: string[]; places: string[]; hidden: boolean; at: number }

const finished = (page: Page) => page.getByTestId('game-finish').isVisible().catch(() => false);

/** Plays the level the way a child does: listen, (remember), tap the thing, tap its home. */
async function playLevel(page: Page, tap: (sel: string) => Promise<void>) {
  for (let guard = 0; guard < 80; guard++) {
    if (await finished(page)) return;
    const remember = page.locator('[data-remember]');
    if (await remember.isVisible().catch(() => false)) { await tap('[data-remember]'); await page.waitForTimeout(200); continue; }
    const h = await page.evaluate(() => (window as unknown as { __kailia?: Record<string, TidyHook> }).__kailia?.tidyUp);
    const thing = h ? page.locator(`[data-thing="${h.steps[h.at]}"]:not([disabled])`) : null;
    if (!h || !thing || !(await thing.isVisible().catch(() => false))) { await page.waitForTimeout(250); continue; }
    await tap(`[data-thing="${h.steps[h.at]}"]`);
    await tap(`[data-place="${h.places[h.at]}"]`);
    // wait for the next step (or order) to be handed over
    await until(async () => {
      if (await finished(page)) return true;
      const n = await page.evaluate(() => (window as unknown as { __kailia?: Record<string, TidyHook> }).__kailia?.tidyUp);
      return n && (n.at !== h.at || n.order !== h.order) ? true : null;
    }, 'the next tidy-up step', 15_000).catch(() => null);
  }
  await expect(page.getByTestId('game-finish')).toBeVisible({ timeout: 15_000 });
}

test('Tidy-Up Helper: five levels play to the end, the visitor arrives', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await seedFamily(page);
  await startGame(page, '/play/tidy-up');
  for (let level = 1; level <= 5; level++) {
    const first = await hook<TidyHook>(page, 'tidyUp');
    expect(first.level).toBe(level);
    await playLevel(page, sel => page.locator(sel).first().click());
    expect((await savedRewards(page)).gameLevels['tidy-up']).toBe(level);
    await clearHook(page, 'tidyUp');
    await nextLevel(page);
  }
  expect(errors).toEqual([]);
});

test('Tidy-Up Helper: out of order or the wrong place gets a gentle line and then a hint, never praise', async ({ page }) => {
  await seedFamily(page, { levels: { 'tidy-up': 6 } });
  await startGame(page, '/play/tidy-up');
  const h = await hook<TidyHook>(page, 'tidyUp');
  expect(h.steps.length).toBe(2);
  // tap the second thing first
  await page.locator(`[data-thing="${h.steps[1]}"]`).click();
  await until(async () => /first|color|stay/i.test(await guideLine(page)), 'the gentle "what was first?" line', 6000);
  expect(await guideLine(page)).not.toMatch(/yes|great|wrong/i);
  // the right thing, then the wrong place
  await page.locator(`[data-thing="${h.steps[0]}"]`).click();
  const wrong = ['toybox', 'shelf', 'sink', 'bowl', 'hook'].find(p => p !== h.places[0])!;
  await page.locator(`[data-place="${wrong}"]`).click();
  await until(async () => /flew over to help/.test(await guideLine(page)), 'the friend pointing the way');
  await expect(page.locator(`[data-place="${h.places[0]}"].hint-glow`)).toHaveCount(1);
  await page.locator(`[data-place="${h.places[0]}"]`).click();
  await until(async () => (await hook<TidyHook>(page, 'tidyUp')).at === 1, 'the next step');
});

test('Tidy-Up Helper: a big order hides after "I remember!" and Look again brings it back', async ({ page }) => {
  await seedFamily(page, { levels: { 'tidy-up': 12 } });
  await startGame(page, '/play/tidy-up');
  const h = await hook<TidyHook>(page, 'tidyUp');
  expect(h.hidden).toBe(true);
  await expect(page.locator('[data-order] [data-step]')).toHaveCount(h.steps.length);
  await page.locator('[data-remember]').click();
  await expect(page.locator('[data-order]')).toHaveCount(0);
  await page.locator('[data-look-again]').click();
  await expect(page.locator('[data-order] [data-step]')).toHaveCount(h.steps.length);
  await page.locator('[data-remember]').click();
  await playLevel(page, sel => page.locator(sel).first().click());
});

test('Tidy-Up Helper: a phone player taps with a finger; things and places are big enough and on screen', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await seedFamily(page);
  await startGame(page, '/play/tidy-up');
  await hook(page, 'tidyUp');
  await page.waitForTimeout(600);
  for (const b of await page.locator('[data-thing]:not([disabled]), [data-place]').all()) {
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  await playLevel(page, sel => page.locator(sel).first().tap());
  await ctx.close();
});
