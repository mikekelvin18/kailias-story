import { test, expect } from '@playwright/test';
import { seedFamily, watchErrors, startGame, until, nextLevel, savedRewards, guideLine } from './helpers';
import { order, beam, playLevel } from './cargo';

// Cargo Count (Space Outpost, math): its own game, not Snack Quest (Muse
// round 5). Beam drifting cargo boxes into the rocket until the hold
// matches the crew's order, then launch. Too much cargo is fixed by
// sending a box back, never a failure.

test('Cargo Count: levels 1–3 load exactly the order, launch and finish', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await seedFamily(page);
  await startGame(page, '/play/cargo-count');
  for (let level = 1; level <= 3; level++) {
    const values = await playLevel(page);
    expect([...values], 'early levels only have boxes of 1').toEqual([1]);
    expect((await savedRewards(page)).gameLevels['cargo-count']).toBe(level);
    await nextLevel(page, level + 1);
  }
  expect(errors).toEqual([]);
});

test('Cargo Count: higher levels bring boxes of 2 and 5 and still finish', async ({ page }) => {
  test.setTimeout(120_000);
  await seedFamily(page, { strong: true, ageMonths: 96, levels: { 'cargo-count': 12 } });
  await startGame(page, '/play/cargo-count');
  await expect(page.locator('h1')).toContainText('Lv 12');
  const values = await playLevel(page);
  expect(values.has(5) || values.has(2), 'boxes bigger than 1 show up').toBe(true);
  expect((await savedRewards(page)).gameLevels['cargo-count']).toBe(12);
});

test('Cargo Count: too much cargo is "too heavy", the rocket stays, and a box can go back', async ({ page }) => {
  await seedFamily(page);
  await startGame(page, '/play/cargo-count');
  const o = await until(() => order(page), 'the crew order');
  // load one more than ordered
  for (let i = 0; i <= o.target; i++) { await beam(page, 1); await page.waitForTimeout(650); }
  await until(async () => (await order(page))!.loaded > o.target, 'an overloaded hold');
  await page.locator('[data-launch]').click({ force: true });
  await until(async () => /too heavy/i.test(await guideLine(page)), 'the too-heavy line');
  expect(await guideLine(page)).not.toMatch(/lift off|perfect|wrong/i);
  await page.locator('[data-hold-chip]').first().click({ force: true });
  await until(async () => (await order(page))!.loaded === o.target, 'a box sent back');
});
