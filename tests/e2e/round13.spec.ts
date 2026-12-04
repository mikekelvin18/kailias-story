import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, until, finished } from './helpers';

// ── Round 13 (2026-12-04): the animation review of build e641b4b ──
// Played like the reviewer: a 1919×950 desktop with motion on. Each check
// here guards one thing the review found.

const MUSE = { width: 1919, height: 950 };

async function pressStart(page: Page) {
  const intro = page.getByTestId('game-intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  // a tap that lands before the page is ready does nothing, so tap again,
  // like a child would
  await expect(async () => {
    if (await intro.count()) await intro.locator('[data-intro-start] .gf-cta, .gf-cta').first().click({ force: true, timeout: 2000 });
    await expect(intro).toHaveCount(0, { timeout: 2500 });
  }).toPass({ timeout: 30_000 });
}

test('Potion Sort: a drag that moves and lets go in the same beat never crashes', async ({ page }) => {
  // The review's "drag crash": the move's update read the drag after the
  // drop had already cleared it, and the page fell over ("This page couldn't load").
  const errors = watchErrors(page);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/potion-sort');
  await pressStart(page);
  let drops = 0;
  for (let i = 0; i < 80 && drops < 10; i++) {
    const ok = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('[data-bottle]');
      const area = document.querySelector<HTMLElement>('[data-play-field]');
      if (!el || !area) return false;
      const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const o = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 };
      el.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: x, clientY: y }));
      area.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: x + 20, clientY: y + 20 }));
      area.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0, clientX: x + 30, clientY: y + 30 }));
      return true;
    });
    if (ok) drops++;
    await page.waitForTimeout(350);
  }
  expect(drops, 'potions to drag').toBeGreaterThanOrEqual(5);
  await expect(page.getByText(/This page couldn.t load/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Potion Sort: a new potion wobbles at the top before it falls', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/potion-sort');
  await pressStart(page);
  await until(async () => (await page.locator('.potion-teeter').count()) > 0, 'a potion to teeter before falling', 10_000);
});

test('Trail: Kailia really steps through her walk while she walks', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/trail-walk');
  await pressStart(page);
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /walk/i }).first().click({ force: true });
  const seen = new Set<string>();
  for (let i = 0; i < 16; i++) {
    const on = await page.evaluate(() => {
      const frames = document.querySelector('[data-walk-frames]');
      if (!frames) return null;
      return [...frames.children].findIndex(c => c.hasAttribute('data-frame-on')).toString();
    });
    if (on != null) seen.add(on);
    await page.waitForTimeout(70);
  }
  expect(seen.size, 'different walk poses shown while walking').toBeGreaterThanOrEqual(3);
  // the three painted bands slide at different speeds (parallax)
  await expect(page.locator('[data-parallax]')).toHaveCount(3);
});

test('Map: tapping Noel makes him hop and talk', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  // the daily pet may pop up over the map by itself: close it like a child would
  const petPopup = page.getByRole('dialog', { name: 'Your pet friend' });
  await page.addLocatorHandler(petPopup, async () => {
    await petPopup.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(petPopup).toHaveCount(0);
  });
  await page.goto('/play');
  const noel = page.locator('[data-noel-tap]').first();
  await expect(noel).toBeVisible({ timeout: 30_000 });
  const line = await page.locator('[data-noel-bubble]').innerText();
  await noel.click();
  await expect(noel).toHaveAttribute('data-noel-tap', '1');
  await expect(noel.locator('.kp-hop')).toHaveCount(1);
  await until(async () => (await page.locator('[data-noel-bubble]').innerText()) !== line || null, 'Noel to say something new');
});

test('Party: Kailia and Noel cheer in their party poses and the stars fly in to the real number', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.addInitScript(() => {
    const w = window as unknown as { __stars: number[] };
    w.__stars = [];
    new MutationObserver(() => {
      const el = document.querySelector('[data-star-count]');
      const n = el ? Number(el.getAttribute('data-star-count')) : NaN;
      if (!Number.isNaN(n) && w.__stars[w.__stars.length - 1] !== n) w.__stars.push(n);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-star-count'] });
  });
  await page.goto('/play/moonlight-match');
  await pressStart(page);
  for (let guard = 0; guard < 40 && !(await finished(page)); guard++) {
    const key = await page.evaluate(() => {
      const keys = [...document.querySelectorAll('[data-mkey][data-state="down"]')].map(e => e.getAttribute('data-mkey')!);
      return keys.find((k, i) => keys.indexOf(k) !== i) ?? null;
    });
    if (!key) { await page.waitForTimeout(200); continue; }
    await page.locator(`[data-mkey="${key}"][data-state="down"]`).first().click({ force: true });
    await page.locator(`[data-mkey="${key}"][data-state="down"]`).first().click({ force: true });
    await page.waitForTimeout(900);
  }
  await expect(page.locator('[data-party-pose="kailia"]')).toBeVisible();
  await expect(page.locator('[data-party-pose="noel"]')).toBeVisible();
  // the poses are real pictures, not broken boxes
  for (const who of ['kailia', 'noel']) {
    const w = await page.locator(`[data-party-pose="${who}"]`).evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth).catch(() => 0));
    expect(w, `${who} party picture`).toBeGreaterThan(0);
  }
  // every number the starlight badge showed, written down as it changed.
  // Round 15 QA: it used to count up, so a look mid-count read a different
  // number from the page text and the header. The stars still fly in and
  // the counter pops, but it shows the one real award from the first frame.
  const shown = await page.evaluate(() => (window as unknown as { __stars: number[] }).__stars);
  expect(new Set(shown).size, `the badge shows one number, never one on the way (${shown.join(',')})`).toBe(1);
  expect(shown[0]).toBeGreaterThan(0);
});

test('Cargo Count: a picture that will not load never shows a broken box', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  // every scene picture fails, the worst case of the review's broken image
  await page.route(/\/art\/.*\.(webp|png)$/, r => r.fulfill({ status: 404, body: '' }));
  await page.goto('/play/cargo-count');
  await pressStart(page);
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(700);
    const broken = await page.evaluate(() => [...document.images].filter(img => {
      const r = img.getBoundingClientRect();
      const cs = getComputedStyle(img);
      return img.complete && img.naturalWidth === 0 && r.width > 4 && r.height > 4
        && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
    }).map(i => i.src));
    expect(broken, 'broken pictures on screen').toEqual([]);
  }
});
