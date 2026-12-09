import { test, expect, type Page } from '@playwright/test';

// ── Kailia & Noel's intro cartoon on the front page (Kelvin 2026-12-08) ──
// It opens by itself the first time a device visits, waits for a tap so the
// sound plays, has Skip, and never opens by itself again. "Watch the story"
// replays it. Played like a child: phone held upright, real touch taps.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function actLikeAPerson(page: Page) {
  // Test robots set navigator.webdriver, which keeps the intro from
  // blocking every other check. Here we want what a real family sees.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
  });
}

async function videoState(page: Page) {
  return page.locator('[data-testid="intro-video"] video').evaluate((v: HTMLVideoElement) => ({
    t: v.currentTime, paused: v.paused, w: v.videoWidth, muted: v.muted,
    box: (() => { const r = v.getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
  }));
}

test('first visit: intro opens, plays with sound after a tap, Skip closes it for good', async ({ page }) => {
  await actLikeAPerson(page);
  await page.goto('/');
  const intro = page.getByTestId('intro-video');
  await expect(intro).toBeVisible({ timeout: 15_000 });

  // Big, on-screen play and Skip buttons (≥48 px tall, inside the screen).
  for (const id of ['intro-play', 'intro-skip']) {
    const b = await page.getByTestId(id).boundingBox();
    expect(b, id).not.toBeNull();
    expect(b!.height).toBeGreaterThanOrEqual(48);
    expect(b!.x).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width).toBeLessThanOrEqual(390);
  }

  // On an upright phone the tall cut fills the screen, and the Watch button
  // sits on the path below Kailia and Noel (their feet are at 76% height).
  const play = (await page.getByTestId('intro-play').boundingBox())!;
  expect(play.y).toBeGreaterThanOrEqual(844 * 0.77);
  expect(play.y + play.height).toBeLessThanOrEqual(844);

  await page.getByTestId('intro-play').tap();
  await expect(page.getByTestId('intro-play')).toHaveCount(0);
  await page.waitForTimeout(2_000);
  const s = await videoState(page);
  expect(s.paused).toBe(false);
  expect(s.muted).toBe(false);
  expect(s.t).toBeGreaterThan(1);
  expect(s.w).toBe(720);   // the tall cut, not the wide one
  expect(s.box.w).toBe(390);
  expect(s.box.h).toBe(844);

  await page.getByTestId('intro-skip').tap();
  await expect(intro).toHaveCount(0);
  // That tap already woke sound, so "Tap to start!" doesn't ask again.
  await expect(page.getByRole('dialog', { name: 'Tap to start' })).toHaveCount(0, { timeout: 3_000 });
  expect(await page.evaluate(() => localStorage.getItem('kailia_intro_seen_v1'))).toBe('1');

  // Never opens by itself again.
  await page.reload();
  await page.waitForTimeout(1_500);
  await expect(intro).toHaveCount(0);
});

test('"Watch the story" replays the intro, and it closes by itself at the end', async ({ page }) => {
  await actLikeAPerson(page);
  await page.addInitScript(() => localStorage.setItem('kailia_intro_seen_v1', '1'));
  await page.goto('/');
  await page.waitForTimeout(1_000);
  await expect(page.getByTestId('intro-video')).toHaveCount(0);
  const tap = page.getByRole('dialog', { name: 'Tap to start' });
  if (await tap.count()) await tap.tap();
  await expect(tap).toHaveCount(0, { timeout: 3_000 });

  await page.getByTestId('watch-story').tap();
  await expect(page.getByTestId('intro-video')).toBeVisible();
  await page.getByTestId('intro-play').tap();
  await page.waitForTimeout(1_000);
  expect((await videoState(page)).paused).toBe(false);

  // Jump to the last moment: the intro closes itself when the cartoon ends.
  await page.locator('[data-testid="intro-video"] video').evaluate((v: HTMLVideoElement) => { v.currentTime = v.duration - 0.3; });
  await expect(page.getByTestId('intro-video')).toHaveCount(0, { timeout: 5_000 });
  await expect(page.getByTestId('watch-story')).toBeVisible();
});

test('test robots are never blocked by the intro', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1_500);
  await expect(page.getByTestId('intro-video')).toHaveCount(0);
});

test.describe('phone held sideways', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test('plays the wide cartoon, Watch button up in the treetops', async ({ page }) => {
    await actLikeAPerson(page);
    await page.goto('/');
    await expect(page.getByTestId('intro-video')).toBeVisible({ timeout: 15_000 });
    const play = (await page.getByTestId('intro-play').boundingBox())!;
    expect(play.y + play.height).toBeLessThanOrEqual(390 * 0.4);
    await page.getByTestId('intro-play').tap();
    await page.waitForTimeout(1_500);
    const s = await videoState(page);
    expect(s.paused).toBe(false);
    expect(s.w).toBe(1280);
  });
});
