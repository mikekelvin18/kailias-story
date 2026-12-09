import { test, expect } from '@playwright/test';
import { GAMES, prepare, openJump } from './helpers';

// ── Sound never uses up a game's random numbers ──
// The picture checks give every page the same random numbers each run, so a
// level lays out the same way every time. The background music used to build
// its echo and shaker noise from Math.random: ~290,000 numbers each time its
// engine was (re)built inside a tap. Whether that happened just before or just
// after a level was laid out depended on timing, so Hidden Friends put Noel
// and the stars in one of two places and its sideways picture failed now and
// then (2026-12-09, exactly 10199 pixels). Sound has its own noise maker now
// (lib/music.ts `hiss`). This check counts the random numbers the page draws
// while "Tap to start!" (which wakes the sound) and the game's start button
// are tapped, in every game, so heavy random use in sound can't creep back.
//
// A level's own layout needs at most a few thousand numbers; sound noise
// needed hundreds of thousands, so the line between them is clear.
const MOST = 20_000;

for (const game of GAMES) {
  test(`${game}: tapping to start draws only the level's own random numbers`, async ({ page }) => {
    await prepare(page, { steadyRandom: true });
    await page.addInitScript(() => {
      const w = window as unknown as { __draws: number };
      w.__draws = 0;
      const r = Math.random;
      Math.random = () => { w.__draws++; return r(); };
    });
    await openJump(page, `/go/game/${game}?level=3`);
    const draws = () => page.evaluate(() => (window as unknown as { __draws: number }).__draws);
    const intro = page.getByTestId('game-intro');
    await expect(intro).toBeVisible({ timeout: 30_000 });
    const opened = await draws();
    await intro.locator('.gf-cta, .gf-choice').first().click({ force: true });
    await expect(intro).toHaveCount(0);
    await page.waitForTimeout(1500);
    const playing = await draws();
    console.log(`[steady-random] ${game}: ${opened} numbers to open, ${playing - opened} more to start playing`);
    expect(opened, `${game}: random numbers used by the time the game opened`).toBeLessThan(MOST);
    expect(playing - opened, `${game}: random numbers used starting the game`).toBeLessThan(MOST);
  });
}
