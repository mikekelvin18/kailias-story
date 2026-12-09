import { test, expect } from '@playwright/test';

// Kelvin 2026-12-09: "fix it not to be too wordy but still has all our points".
// The grown-up notes before and during the skills check stay short, and still say:
// it's not the game yet, the games come right after, sit together / let them tap,
// and some questions are hard on purpose.
const words = (s: string) => s.trim().split(/\s+/).length;

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('setup note is short and keeps every point (school age)', async ({ page }) => {
  await page.goto('/go/setup?age=8');
  const box = page.locator('[data-check-first]');
  await expect(box).toBeVisible({ timeout: 30_000 });
  const t = await box.innerText();
  expect(words(t), t).toBeLessThanOrEqual(45);
  expect(t).toMatch(/isn.t the game yet/);
  expect(t).toMatch(/games come right after/);
  expect(t).toMatch(/hard on purpose/);
  expect(t).toMatch(/let them tap/);
});

test('setup note is short for a grown-up-answered check (age 3)', async ({ page }) => {
  await page.goto('/go/setup?age=3');
  const box = page.locator('[data-check-first]');
  await expect(box).toBeVisible({ timeout: 30_000 });
  const t = await box.innerText();
  expect(words(t), t).toBeLessThanOrEqual(40);
  expect(t).toMatch(/You answer/);
});

test('grown-up check explains itself in one short line', async ({ page }) => {
  await page.goto('/go/upgrade');
  // a jump link counts as a passed check, so the gate can close by itself a moment
  // later: read its text the instant it shows
  const t = String(await (await page.waitForFunction(
    () => document.querySelector('[data-gate-why]')?.textContent || '', undefined, { timeout: 30_000 })).jsonValue());
  expect(words(t), t).toBeLessThanOrEqual(25);
  expect(t).toMatch(/grown-up pages/);
});
