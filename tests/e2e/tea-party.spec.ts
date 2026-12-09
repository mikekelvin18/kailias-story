import { test, expect } from '@playwright/test';
import { seedFamily, watchErrors, startGame, playUntilFinished, nextLevel, savedRewards, guideLine, until, hook, clearHook } from './helpers';

// Kailia's Tea Party (Village of the Story Keepers, communication): forest
// friends visit, the child picks the kind words, every guest joins the table.

test("Kailia's Tea Party: five parties play to the end, every guest joins", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await seedFamily(page);
  await startGame(page, '/play/tea-party');
  for (let level = 1; level <= 5; level++) {
    const first = await hook<{ level: number; of: number }>(page, 'teaParty');
    expect(first.level).toBe(level);
    await playUntilFinished(page, ['[data-continue]', '[data-kind="kind"]:not([disabled])'], "Kailia's Tea Party");
    expect((await savedRewards(page)).gameLevels['tea-party']).toBe(level);
    await clearHook(page, 'teaParty');
    await nextLevel(page);
  }
  expect(errors).toEqual([]);
});

test("Kailia's Tea Party: an unkind pick gets a gentle retry and a hint, never praise", async ({ page }) => {
  await seedFamily(page);
  await startGame(page, '/play/tea-party');
  await hook(page, 'teaParty');
  const oops = page.locator('[data-kind="oops"]').first();
  await expect(oops).toBeVisible();
  await oops.click();
  await until(async () => /kinder|good friend|feel/i.test(await guideLine(page)), 'the gentle retry line', 6000);
  expect(await guideLine(page)).not.toMatch(/yes|great|wrong/i);
  await expect(page.locator('[data-guest-pose="droop"], [data-guest-pose="wait"]')).toHaveCount(1);
  await oops.click();
  await until(async () => /flew over to help/.test(await guideLine(page)), 'the friend pointing at the kind words');
  await expect(page.locator('[data-kind="kind"].hint-glow')).toHaveCount(1);
  await page.locator('[data-kind="kind"]').click();
  await expect(page.locator('[data-kailia-says]')).toBeVisible();
  // the guest sits down at the table
  await expect(page.locator('[data-guest-pose="seat"], [data-guest-pose="gone"]')).toHaveCount(1, { timeout: 8000 });
});

test("Kailia's Tea Party: a phone player taps with a finger, every choice is big enough", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await seedFamily(page);
  await startGame(page, '/play/tea-party');
  await hook(page, 'teaParty');
  const kind = page.locator('[data-kind="kind"]');
  await expect(kind).toBeVisible();
  await page.waitForTimeout(1200);
  for (const b of await page.locator('[data-kind]').all()) {
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(56);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  // the choices sit below the scene, never over a character
  const field = (await page.locator('[data-play-field]').boundingBox())!;
  const firstChoice = (await page.locator('[data-kind]').first().boundingBox())!;
  expect(firstChoice.y).toBeGreaterThanOrEqual(field.y + field.height);
  await page.waitForTimeout(1200); // the choices float up into place first
  await kind.tap();
  await expect(page.locator('[data-kailia-says]')).toBeVisible();
  await ctx.close();
});
