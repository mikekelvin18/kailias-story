import { test, expect, type Page, type Locator } from '@playwright/test';

// ── The Lantern & Paper look, on the link Kelvin opens ──
// A phone held upright with real finger taps: the front page, the story,
// the adventure check, results, the plan page's grown-up check, the map's
// land box and Today's Quests, and one game played from its intro.
// With SHOTS=<folder> it saves a picture of each screen for a person to
// look at. Runs in normal CI too, so it stays a working check.

const SHOTS = process.env.SHOTS;
const LANTERN = 'rgb(244, 174, 63)';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
test.setTimeout(120_000);

async function shot(page: Page, what: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-${what}.png` });
}
async function tap(page: Page, target: Locator) {
  await target.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(250);
  const b = (await target.boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}
async function open(page: Page, path: string) {
  await page.goto(path);
  if (path.startsWith('/go')) await page.waitForURL(u => !u.pathname.startsWith('/go'), { timeout: 30_000 });
  const start = page.getByRole('dialog', { name: 'Tap to start' });
  if (await start.isVisible({ timeout: 4000 }).catch(() => false)) { await tap(page, start); await expect(start).toHaveCount(0); }
  await page.waitForTimeout(800);
}
const bg = (l: Locator) => l.evaluate(e => getComputedStyle(e).backgroundColor);
const font = (l: Locator) => l.evaluate(e => getComputedStyle(e).fontFamily);

test('front page: one-line bubbly title in the kids font, lantern Start', async ({ page }) => {
  await open(page, '/');
  const h1 = page.locator('h1.ks-bubbly');
  await expect(h1).toBeVisible();
  expect((await h1.boundingBox())!.height).toBeLessThan(110); // one line
  expect(await font(h1)).toMatch(/Grandstander/i);
  await shot(page, 'front');
  const startLink = page.locator('a.ks-stamp').first();
  expect(await bg(startLink)).toBe(LANTERN);
});

test('story: lantern dots, paper card, Next and Let\'s go work', async ({ page }) => {
  await open(page, '/story');
  await shot(page, 'story');
  await tap(page, page.getByRole('button', { name: 'Next →' }));
  await tap(page, page.getByRole('button', { name: 'Skip the story' }));
  await tap(page, page.getByRole('button', { name: "Let's go! →" }));
  await page.waitForURL(u => !u.pathname.startsWith('/story'), { timeout: 15_000 });
});

test('adventure check: parent-help box ticks, lantern Start opens the check-up', async ({ page }) => {
  await open(page, '/go/setup');
  await tap(page, page.getByText('My child prefers parent help'));
  await expect(page.getByText(/Parent Questionnaire/)).toBeVisible();
  await shot(page, 'setup');
  const startBtn = page.getByRole('button', { name: /Start the skills check/ });
  expect(await bg(startBtn)).toBe(LANTERN);
  await tap(page, startBtn);
  await page.waitForURL('**/assessment/**', { timeout: 15_000 });
});

test('results: paper stage card, lantern way back to the map', async ({ page }) => {
  await open(page, '/go/results');
  await shot(page, 'results');
  const go = page.getByRole('button', { name: /Kailia.s World/ }).last();
  expect(await bg(go)).toBe(LANTERN);
  await tap(page, go);
  await page.waitForURL('**/play', { timeout: 15_000 });
});

test('plan page: the grown-up check lets a grown-up in', async ({ page }) => {
  await page.goto('/upgrade');
  const hold = page.getByRole('button', { name: /Press and hold/ });
  await expect(hold).toBeVisible({ timeout: 30_000 });
  await shot(page, 'gate');
  await hold.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', isPrimary: true });
  await page.waitForTimeout(3400);
  const q = (await page.getByText(/what is \d+ × \d+/).textContent())!.match(/(\d+) × (\d+)/)!;
  await page.locator('input[inputmode=numeric]').fill(String(Number(q[1]) * Number(q[2])));
  await tap(page, page.getByRole('button', { name: 'Continue' }));
  await expect(page.getByRole('heading', { name: /Plans for Kailia/ })).toBeVisible();
  await shot(page, 'plans');
});

test('map: the land box stays on screen and Play opens the game', async ({ page }) => {
  await open(page, '/go/land/dragons-cave');
  const box = page.getByRole('dialog', { name: /Dragon/ }).locator('> div').first();
  await expect(box).toBeVisible();
  expect((await box.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await shot(page, 'land');
  await tap(page, page.locator('[data-quest-title="Snack Quest"]'));
  await page.waitForURL('**/snack-quest**', { timeout: 15_000 });
});

test("map: Today's Quests pop-up leads to Quests", async ({ page }) => {
  await open(page, '/go/daily-quests');
  const go = page.getByRole('link', { name: /Let.s play together/ });
  await expect(go).toBeVisible({ timeout: 15_000 });
  await shot(page, 'daily');
  expect(await bg(go)).toBe(LANTERN);
  await tap(page, go);
  await page.waitForURL('**/activities', { timeout: 15_000 });
});

test('a game: Firefly Catch opens and starts with a tap', async ({ page }) => {
  await open(page, '/go/game/firefly-catch');
  const intro = page.getByTestId('game-intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await shot(page, 'game-intro');
  await tap(page, intro.locator('[data-intro-start] .gf-cta, .gf-cta').first());
  await expect(intro).toHaveCount(0);
  await page.waitForTimeout(1200);
  await shot(page, 'game-play');
});
