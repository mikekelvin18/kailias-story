import { test, expect, type Page } from '@playwright/test';
import { seedFamily, hook, expectFinish } from './helpers';

// ── Kailia walks the world map (thread "Make animation and design livelier") ──
// Kelvin's rule: characters really move with their own drawn parts, never a
// still picture that only bobs. On the map, tapping a land sends Kailia
// walking along the golden trail with his four walk pictures, then the
// land's card opens. Back from a won game she cheers on that land.
// Played like a child: a phone held upright, real touch taps, motion on.

const PHONE = { width: 390, height: 844 };

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForURL(u => !u.pathname.startsWith('/go'), { timeout: 30_000 });
  const tap = page.getByRole('dialog', { name: 'Tap to start' });
  await tap.waitFor({ timeout: 5_000 }).catch(() => {});
  for (let i = 0; i < 20 && (await tap.count()); i++) {
    await tap.click({ force: true, timeout: 2_000 }).catch(() => {});
    await page.waitForTimeout(400);
  }
  await expect(tap).toHaveCount(0);
  await expect(page.locator('[data-map-kailia]').locator('visible=true')).toHaveCount(1, { timeout: 15_000 });
}

/** the Kailia on the map that is showing (the map is drawn twice: upright and sideways) */
const kailia = (page: Page) => page.locator('[data-map-kailia]').locator('visible=true').first();
const island = (page: Page, name: RegExp) => page.locator('[data-island]').filter({ hasText: name }).locator('visible=true').first();
const centre = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** a child closes whatever popped up by itself (pet visit, today's quests) */
async function clearPopups(page: Page) {
  for (let i = 0; i < 4 && (await page.getByRole('dialog').count()); i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
}

test.describe('phone, touch, motion on', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test('tapping a land: Kailia walks the trail with her walk pictures, then the land opens', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, '/go/map?all=1');
    await page.waitForTimeout(800);
    await clearPopups(page);
    const imgsBefore = await page.evaluate(() => document.images.length);
    const start = centre((await kailia(page).boundingBox())!);
    const target = island(page, /Firefly Forest/);
    const goal = centre((await target.boundingBox())!);

    // watch her from inside the page, every drawn frame (polling from the test
    // is too coarse on a slow check machine), timed from the finger's touch
    await page.evaluate(() => {
      const w = window as unknown as { __walkSeen: { x: number; y: number; show: string | null; t: number }[]; __walkOpen: number };
      w.__walkSeen = []; w.__walkOpen = 0;
      let t0 = performance.now();
      addEventListener('touchstart', () => { t0 = performance.now(); }, { capture: true, once: true });
      const tick = () => {
        const k = [...document.querySelectorAll<HTMLElement>('[data-map-kailia]')].find(e => e.offsetParent);
        if (k) { const b = k.getBoundingClientRect(); w.__walkSeen.push({ x: b.x + b.width / 2, y: b.y + b.height / 2, show: k.getAttribute('data-map-kailia'), t: performance.now() - t0 }); }
        if ([...document.querySelectorAll('[role=dialog]')].some(d => d.getAttribute('aria-label') === 'Firefly Forest' || d.textContent?.includes('Back to the map'))) { w.__walkOpen = performance.now() - t0; return; }
        if (performance.now() - t0 < 8000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await target.tap({ force: true });
    // she walks: the walk pictures show and she moves step by step
    const dlg = page.getByRole('dialog', { name: 'Firefly Forest' });
    await expect(dlg).toBeVisible({ timeout: 6000 });
    const { seen, openedAt } = await page.evaluate(() => {
      const w = window as unknown as { __walkSeen: { x: number; y: number; show: string | null; t: number }[]; __walkOpen: number };
      return { seen: w.__walkSeen, openedAt: w.__walkOpen };
    });
    const walking = seen.filter(s => s.show === 'walk');
    expect(walking.length, `walk frames seen: ${walking.length}`).toBeGreaterThanOrEqual(4);
    const spots = new Set(walking.map(s => `${Math.round(s.x / 6)},${Math.round(s.y / 6)}`));
    expect(spots.size, 'she moves along the trail, not a jump').toBeGreaterThanOrEqual(4);
    // the walk pictures are loaded and one shows at a time
    const frames = await kailia(page).locator('[data-walk-frames] > span').evaluateAll(els => els.map(e => getComputedStyle(e).backgroundImage));
    expect(frames).toHaveLength(4);
    frames.forEach(f => expect(f).toMatch(/walk-\d\.png/));

    // then the land's card opens (a walk never keeps a child waiting long:
    // at most 1.8 s of walking, timed in the page itself)
    expect(openedAt, 'card opens within 2.6 s of the tap').toBeGreaterThan(0);
    expect(openedAt).toBeLessThan(2600);
    // she ended on Firefly Forest, standing (breathing portrait again)
    await expect(kailia(page)).toHaveAttribute('data-map-kailia', 'stand');
    await dlg.getByRole('button', { name: /Back to the map/ }).click();
    const end = centre((await kailia(page).boundingBox())!);
    expect(Math.hypot(end.x - goal.x, end.y - goal.y), 'she stands on Firefly Forest').toBeLessThan(60);
    expect(Math.hypot(end.x - start.x, end.y - start.y), 'she left where she started').toBeGreaterThan(100);
    // walking added no Kailia <img> (round 12: one Kailia picture in the page)
    expect(await page.evaluate(() => document.images.length)).toBe(imgsBefore);
    expect(errors).toEqual([]);
  });

  test('a second tap on the land she is walking to opens it at once', async ({ page }) => {
    await open(page, '/go/map?all=1');
    await page.waitForTimeout(800);
    await clearPopups(page);
    const target = island(page, /Firefly Forest/);
    await target.tap({ force: true });
    await expect(kailia(page)).toHaveAttribute('data-map-kailia', 'walk', { timeout: 1000 });
    // time the second tap and the card in the page itself (the test's own
    // clock adds the slow check machine's tap round trip)
    await page.evaluate(() => {
      const w = window as unknown as { __tapAt: number; __openAt: number };
      w.__tapAt = 0; w.__openAt = 0;
      addEventListener('touchstart', () => { if (!w.__tapAt) w.__tapAt = performance.now(); }, { capture: true });
      const tick = () => {
        if (w.__tapAt && [...document.querySelectorAll('[role=dialog]')].some(d => d.textContent?.includes('Back to the map'))) { w.__openAt = performance.now(); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const stillWalking = await kailia(page).getAttribute('data-map-kailia');
    await target.tap({ force: true });
    await expect(page.getByRole('dialog', { name: 'Firefly Forest' })).toBeVisible({ timeout: 1500 });
    const ms = await page.evaluate(() => { const w = window as unknown as { __tapAt: number; __openAt: number }; return w.__openAt - w.__tapAt; });
    if (stillWalking === 'walk') expect(ms, 'the card opens at once on the second tap').toBeLessThan(500);
  });

  test('back from a won game: Kailia cheers on that land with stars, then the map is quiet again', async ({ page }) => {
    await open(page, '/go/map-cheer?land=dragons-cave');
    await expect(kailia(page)).toHaveAttribute('data-map-kailia', 'cheer', { timeout: 4000 });
    await expect(kailia(page).locator('.map-cheer-star')).toHaveCount(10);
    // she cheers on Dragon's Cave, not wherever she was before
    const k = centre((await kailia(page).boundingBox())!);
    const land = centre((await island(page, /Dragon's Cave/).boundingBox())!);
    expect(Math.hypot(k.x - land.x, k.y - land.y)).toBeLessThan(60);
    await expect(kailia(page)).toHaveAttribute('data-map-kailia', 'stand', { timeout: 4000 });
    // one cheer per win: opening the map again doesn't repeat it
    await page.goto('/play');
    await page.waitForTimeout(2500);
    expect(await page.evaluate(() => sessionStorage.getItem('kailia_map_cheer'))).toBeNull();
  });
});

test('Reduce motion: no walk, the land opens straight away', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/go/map?all=1');
  await page.waitForTimeout(800);
  await clearPopups(page);
  await island(page, /Firefly Forest/).click({ force: true });
  await expect(page.getByRole('dialog', { name: 'Firefly Forest' })).toBeVisible({ timeout: 800 });
  await expect(kailia(page)).toHaveAttribute('data-map-kailia', 'stand');
});

// The whole thing like a child: map → Firefly Forest → Firefly Trails →
// trace the picture to the party → back to the map → Kailia cheers on
// Firefly Forest (not on whatever land she stood on before).
test('a real win: finish Firefly Trails from the map, and Kailia cheers on Firefly Forest when the map opens', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 860 });
  await seedFamily(page, { motion: true });
  await page.goto('/play');
  await expect(kailia(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await clearPopups(page);
  const dlg = page.getByRole('dialog', { name: 'Firefly Forest' });
  await expect(async () => {
    if (!(await dlg.count())) await island(page, /Firefly Forest/).click({ force: true, timeout: 2000 });
    await expect(dlg).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  // each game in the land's card is one big link
  await dlg.getByRole('link').filter({ has: page.locator('[data-quest-title="Firefly Trails"]') }).click();
  await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
  await page.locator('[data-testid="game-intro"] .gf-cta').first().click({ force: true });
  const { pts } = await hook<{ pts: { x: number; y: number }[] }>(page, 'trail');
  await expect(page.getByText(/^Trace /).first()).toBeVisible({ timeout: 15_000 });
  const box = (await page.locator('[data-trace]').boundingBox())!;
  const at = (p: { x: number; y: number }) => ({ x: box.x + p.x * box.width, y: box.y + p.y * box.height });
  await page.mouse.move(at(pts[0]).x, at(pts[0]).y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(at(p).x, at(p).y, { steps: 1 });
  await page.mouse.up();
  await expectFinish(page);
  await page.goto('/play');
  await expect(kailia(page)).toHaveAttribute('data-map-kailia', 'cheer', { timeout: 8000 });
  const k = centre((await kailia(page).boundingBox())!);
  const land = centre((await island(page, /Firefly Forest/).boundingBox())!);
  expect(Math.hypot(k.x - land.x, k.y - land.y), 'she cheers on Firefly Forest').toBeLessThan(80);
});

// Space Outpost and Coral Reef are Kelvin's painted islands (2026-12-05), and
// on every screen shape no land's name sits on another land's picture (the
// first sideways try put the Coral Reef island over "Space Outpost").
for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1919, height: 950 }]) {
  test(`painted bonus islands, and no land name under another land's picture (${size.width}×${size.height})`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, '/go/map?all=1');
    await page.waitForTimeout(800);
    await clearPopups(page);
    const islands = await page.locator('[data-island]').evaluateAll(els => els.filter(e => (e as HTMLElement).offsetParent).map(e => {
      const pic = e.querySelector(':scope > span.inline-block, :scope > span.inline-flex')!.getBoundingClientRect();
      const labelEl = [...e.querySelectorAll(':scope > span.block')].find(s => (s as HTMLElement).innerText.trim().length > 2)!;
      const label = labelEl.getBoundingClientRect();
      const img = e.querySelector('img');
      return { name: (labelEl as HTMLElement).innerText.trim(), z: parseInt(getComputedStyle(e).zIndex) || 0, bonus: e.hasAttribute('data-bonus'), art: img?.getAttribute('src') ?? '',
        pic: { x: pic.x, y: pic.y, w: pic.width, h: pic.height }, label: { x: label.x, y: label.y, w: label.width, h: label.height } };
    }));
    const bonus = islands.filter(i => i.bonus);
    expect(bonus.map(b => b.name)).toEqual(['Space Outpost', 'Coral Reef']);
    for (const b of bonus) expect(b.art, `${b.name} shows its painted island`).toMatch(/\/art\/lands\/(space-outpost|coral-reef)\.webp/);
    // the picture's middle (the island itself, not its see-through corners):
    // 70% for an island drawn under the name, 88% for one drawn over it, since
    // then even the island's rim would hide letters (Story Keepers' name was cut
    // by Echo Caves' rim on the sideways phone)
    const core = (p: { x: number; y: number; w: number; h: number }, over = false) => {
      const m = over ? 0.06 : 0.15;
      return { x: p.x + p.w * m, y: p.y + p.h * m, w: p.w * (1 - 2 * m), h: p.h * (1 - 2 * m) };
    };
    const hit = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
      Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 4 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 4;
    for (const [ai, a] of islands.entries()) for (const [bi, b] of islands.entries()) {
      if (a === b) continue;
      const over = b.z > a.z || (b.z === a.z && bi > ai);
      expect(hit(a.label, core(b.pic, over)), `"${a.name}" name sits on ${b.name}'s picture`).toBe(false);
    }
  });
}

// While the bonus realms are still forming both are called "A new realm…";
// those two names must not run into each other (they touched on the upright
// map once the islands stepped right).
for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1919, height: 950 }]) {
  test(`no two land names touch, before anything is open (${size.width}×${size.height})`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, '/go/map');
    await page.waitForTimeout(800);
    await clearPopups(page);
    const labels = await page.locator('[data-island]').evaluateAll(els => els.filter(e => (e as HTMLElement).offsetParent).map(e => {
      const l = [...e.querySelectorAll(':scope > span.block')].find(s => (s as HTMLElement).innerText.trim().length > 2)!;
      const r = l.getBoundingClientRect();
      return { name: (l as HTMLElement).innerText.trim(), x: r.x, y: r.y, w: r.width, h: r.height };
    }));
    expect(labels.filter(l => l.name.startsWith('A new realm'))).toHaveLength(2);
    for (const [i, a] of labels.entries()) for (const b of labels.slice(i + 1)) {
      const gapX = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);
      const gapY = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
      expect(gapX >= 4 || gapY >= 2, `"${a.name}" and "${b.name}" names touch`).toBe(true);
    }
  });
}
