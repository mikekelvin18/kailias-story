import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, expectFinish, centers, finished } from './helpers';

// ── A real finger on Firefly Catch ──
// Kelvin 2026-12-02 (Lv 11, "Sleepy fireflies"): tapping right on a firefly
// did nothing, again and again, and two fireflies sat on top of each other
// like one doubled bug. The other robots click with a mouse after waiting;
// this one taps with a finger (touch events) on a phone and a tablet held
// upright, starting the very moment the game opens, and every tap that lands
// on a drawn firefly must catch it.

async function play(page: Page) {
  let taps = 0, caught = 0, missed = 0;
  for (let guard = 0; guard < 300; guard++) {
    if (await finished(page)) break;
    if (await page.locator('[data-round-done]').count()) { await page.waitForTimeout(200); continue; }
    const mode = await page.evaluate(() => document.querySelector('[data-mode]')?.getAttribute('data-mode'));
    const flies = await centers(page, '[data-firefly]');
    if (!flies.length) { await page.waitForTimeout(100); continue; }
    if (mode === 'drag') {
      // the carry round: drag with a finger-like pointer (not what this check is about)
      const [lamp] = await centers(page, '[data-lantern]');
      await page.mouse.move(flies[0].x, flies[0].y); await page.mouse.down();
      await page.mouse.move(lamp.x, lamp.y, { steps: 10 }); await page.mouse.up();
      await page.waitForTimeout(120);
      continue;
    }
    const before = flies.length;
    await page.touchscreen.tap(flies[0].x, flies[0].y);
    taps++;
    const got = await page.waitForFunction(n => document.querySelectorAll('[data-firefly]').length < n
      || !!document.querySelector('[data-round-done], [data-testid="game-finish"]'), before, { timeout: 1500 }).then(() => true, () => false);
    if (got) caught++; else missed++;
  }
  return { taps, caught, missed };
}

for (const [name, size] of [['phone', { width: 390, height: 844 }], ['tablet', { width: 820, height: 1180 }]] as const) {
  test.describe(`Firefly Catch with a finger on a ${name}`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    test(`${name}: Lv 11, every finger tap on a firefly catches it, through to the party`, async ({ page }) => {
      test.setTimeout(180_000);
      const errors = watchErrors(page);
      await seedFamily(page, { motion: true, levels: { 'firefly-catch': 11 } });
      await page.goto('/play/firefly-catch');
      await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('game-intro')).toContainText('Firefly Catch');
      // a child scrolls down to the button, then taps it with a finger
      await page.evaluate(() => document.querySelector('[data-intro-start] .gf-cta')?.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(300);
      const start = await page.locator('[data-intro-start] .gf-cta').boundingBox();
      await page.touchscreen.tap(start!.x + start!.width / 2, start!.y + start!.height / 2);
      await expect(page.getByTestId('game-intro')).toHaveCount(0);
      // no two fireflies start on top of each other (the "doubled firefly")
      await expect.poll(async () => (await centers(page, '[data-firefly]')).length).toBeGreaterThan(0);
      const flies = await centers(page, '[data-firefly]');
      for (let i = 0; i < flies.length; i++) for (let j = i + 1; j < flies.length; j++) {
        expect(Math.hypot(flies[i].x - flies[j].x, flies[i].y - flies[j].y), 'two fireflies drawn on top of each other').toBeGreaterThan(flies[i].w * 0.6);
      }
      const r = await play(page);
      await expectFinish(page);
      expect(r.missed, `taps right on a firefly that did not catch it (of ${r.taps})`).toBe(0);
      expect(errors).toEqual([]);
    });
  });
}
