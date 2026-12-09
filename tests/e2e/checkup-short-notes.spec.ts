import { test, expect } from '@playwright/test';
import { seedFamily } from './helpers';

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
  // the Quest Library asks the grown-up check on every shelf switch (round 11), so
  // the check always shows there, whatever passes are remembered
  await seedFamily(page);
  await page.goto('/activities');
  await page.getByText('Peek at the whole library').click();
  const own = await page.locator('[data-band-button]').evaluateAll(els =>
    els.filter(e => /shelf/i.test(e.textContent ?? '')).map(e => e.getAttribute('data-band-button')));
  const other = ['1', '2', '3', '4'].find(x => !own.includes(x))!;
  await page.locator(`[data-band-button="${other}"]`).tap();
  const why = page.getByTestId('grown-up-check').locator('[data-gate-why]');
  await expect(why).toBeVisible({ timeout: 30_000 });
  const t = await why.innerText();
  expect(words(t), t).toBeLessThanOrEqual(25);
  expect(t).toMatch(/grown-up pages/);
});
