import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, startGame, nextLevel, savedRewards, guideLine, until, hook, clearHook } from './helpers';

// Picture Talk (Story Keepers, communication): find friends with a tap, talk
// out loud about the rest while a grown-up taps how it went. No microphone.

interface TalkHook { level: number; at: number; of: number; kind: string; actors: number[] }

const finished = (page: Page) => page.getByTestId('game-finish').isVisible().catch(() => false);

async function playLevel(page: Page, rating = 'sentence', tap?: (sel: string) => Promise<void>) {
  const press = tap ?? (sel => page.locator(sel).first().click());
  for (let guard = 0; guard < 12; guard++) {
    const h = await until(async () => (await finished(page)) ? 'done' as const
      : await page.evaluate(() => (window as unknown as { __kailia?: Record<string, TalkHook> }).__kailia?.pictureTalk), 'the next ask', 20_000);
    if (h === 'done') break;
    await clearHook(page, 'pictureTalk');
    if (h.kind === 'find') await press(`[data-friend="${h.actors[0]}"]`);
    else await press(`[data-rating="${rating}"]`);
  }
  await expect(page.getByTestId('game-finish')).toBeVisible({ timeout: 15_000 });
}

test('Picture Talk: four pictures play to the end, finding and talking', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await seedFamily(page);
  await startGame(page, '/play/picture-talk');
  for (let level = 1; level <= 4; level++) {
    const first = await hook<TalkHook>(page, 'pictureTalk');
    expect(first.level).toBe(level);
    await playLevel(page);
    expect((await savedRewards(page)).gameLevels['picture-talk']).toBe(level);
    await clearHook(page, 'pictureTalk');
    await nextLevel(page);
  }
  expect(errors).toEqual([]);
});

test('Picture Talk: a talking level shows the grown-up buttons; "Not yet" is met kindly and the level still ends', async ({ page }) => {
  test.setTimeout(120_000);
  await seedFamily(page, { levels: { 'picture-talk': 12 } });
  await startGame(page, '/play/picture-talk');
  const h = await hook<TalkHook>(page, 'pictureTalk');
  expect(h.kind).not.toBe('find');
  await expect(page.locator('[data-rating]')).toHaveCount(4);
  // the friends the ask is about glow
  for (const i of h.actors) await expect(page.locator(`[data-friend="${i}"].pt-focus`)).toHaveCount(1);
  await clearHook(page, 'pictureTalk');
  await page.locator('[data-rating="notyet"]').click();
  await until(async () => /okay|together/i.test(await guideLine(page)), 'the kind "not yet" line', 6000);
  expect(await guideLine(page)).not.toMatch(/wrong|no\b/i);
  await playLevel(page, 'words');
  expect(await page.locator('input, textarea').count()).toBe(0); // children never type
});

test('Picture Talk: a wrong friend gets "look again", then the friend shows the way', async ({ page }) => {
  await seedFamily(page);
  await startGame(page, '/play/picture-talk');
  const h = await hook<TalkHook>(page, 'pictureTalk');
  expect(h.kind).toBe('find');
  const other = [0, 1, 2, 3, 4].find(i => i !== h.actors[0])!;
  await page.locator(`[data-friend="${other}"]`).click();
  await until(async () => /look again/i.test(await guideLine(page)), 'the "look again" line', 6000);
  await page.locator(`[data-friend="${other}"]`).click();
  await until(async () => /flew over to help/.test(await guideLine(page)), 'the friend pointing the way');
  await expect(page.locator(`[data-friend="${h.actors[0]}"].pt-focus`)).toHaveCount(1);
  await page.locator(`[data-friend="${h.actors[0]}"]`).click();
  await until(async () => /found it|there it is|great looking/i.test(await guideLine(page)), 'the found line', 6000);
});

test('Picture Talk: a phone player taps friends and a grown-up taps a rating with fingers', async ({ browser }) => {
  test.setTimeout(150_000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await seedFamily(page, { levels: { 'picture-talk': 8 } });
  await startGame(page, '/play/picture-talk');
  await hook(page, 'pictureTalk');
  await page.waitForTimeout(800);
  for (const b of await page.locator('[data-friend], [data-rating]').all()) {
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  await playLevel(page, 'sentence', sel => page.locator(sel).first().tap());
  await ctx.close();
});
