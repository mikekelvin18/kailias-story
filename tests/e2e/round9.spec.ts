import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, startGame, expectFinish, centers, finished, peek, until } from './helpers';

// ── Round 9 QA (2026-12-02) ──
// Each check here is one problem the outside reviewer found, so it can't
// come back.

// 1 · Firefly Catch with a slow hand: the reviewer saw a firefly, then the
// tap landed a moment later where it USED to be. Catch assist (near misses
// snap to the nearest firefly, a speed cap, and the ringed firefly holding
// still) must let a slow tapper finish a high level.
test('Firefly Catch Lv 16: a slow tapper (taps where a firefly was half a second ago) still finishes', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await seedFamily(page, { levels: { 'firefly-catch': 16 } });
  await startGame(page, '/play/firefly-catch');
  let taps = 0;
  for (let guard = 0; guard < 400 && !(await finished(page)); guard++) {
    if (await page.locator('[data-round-done]').count()) { await page.waitForTimeout(200); continue; }
    const mode = await page.evaluate(() => document.querySelector('[data-mode]')?.getAttribute('data-mode'));
    const flies = await centers(page, '[data-firefly]');
    if (!flies.length) { await page.waitForTimeout(100); continue; }
    if (mode === 'drag') {
      const [lamp] = await centers(page, '[data-lantern]');
      await page.mouse.move(flies[0].x, flies[0].y); await page.mouse.down();
      await page.mouse.move(lamp.x, lamp.y, { steps: 10 }); await page.mouse.up();
      await page.waitForTimeout(120);
      continue;
    }
    // where the eye saw it ... then the finger lands half a second later
    const seen = flies[0];
    await page.waitForTimeout(500);
    await page.mouse.click(seen.x, seen.y);
    taps++;
    await page.waitForTimeout(150);
  }
  await expectFinish(page, 60_000);
  expect(taps, 'taps needed to finish').toBeLessThan(120);
  expect(errors).toEqual([]);
});

test('Firefly Catch: after two misses the ringed firefly holds still until it is caught', async ({ page }) => {
  await seedFamily(page, { levels: { 'firefly-catch': 1 } });
  await startGame(page, '/play/firefly-catch');
  await expect.poll(async () => (await centers(page, '[data-firefly]')).length).toBeGreaterThan(0);
  const field = (await page.locator('[data-play-field]').boundingBox())!;
  // two taps in a spot far from every firefly (the bottom corner by the grass)
  for (let i = 0; i < 2; i++) {
    const spot = await page.evaluate(({ fx, fy, fw, fh }) => {
      const flies = [...document.querySelectorAll('[data-firefly]')].map(e => e.getBoundingClientRect());
      let best: { x: number; y: number; d: number } | null = null;
      for (let y = fy + 20; y < fy + fh * 0.7; y += 16) for (let x = fx + 20; x < fx + fw - 20; x += 16) {
        const d = Math.min(...flies.map(r => Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y)));
        if (!best || d > best.d) best = { x, y, d };
      }
      return best && best.d > 100 ? best : null;
    }, { fx: field.x, fy: field.y, fw: field.width, fh: field.height });
    if (!spot) test.skip(true, 'no empty spot this time');
    await page.mouse.click(spot!.x, spot!.y);
    await page.waitForTimeout(60);
  }
  const ring = page.locator('[data-firefly]:has(.hint-glow)');
  await expect(ring).toHaveCount(1);
  const a = await ring.boundingBox();
  await page.waitForTimeout(1200);
  const b = await ring.boundingBox();
  expect(Math.hypot(a!.x - b!.x, a!.y - b!.y), 'the ringed firefly moved').toBeLessThan(2);
});

// 2 · The counter is per part, and says which part
test('Firefly Catch: the counter names the part and counts that part\'s fireflies', async ({ page }) => {
  await seedFamily(page, { levels: { 'firefly-catch': 5 } });
  await startGame(page, '/play/firefly-catch');
  await expect(page.locator('[data-part-label]')).toContainText(/Part 1 of 4/);
  await expect.poll(async () => (await centers(page, '[data-firefly]')).length).toBeGreaterThan(0);
  const count = await page.locator('[data-part-count]').getAttribute('data-part-count');
  const flies = (await centers(page, '[data-firefly]')).length;
  expect(count).toBe(`0/${flies}`);
});

// 3 · Quitting mid-level and coming back carries on from the same part
test('Firefly Catch: quit in Part 2, come back, and it carries on from Part 2', async ({ page }) => {
  test.setTimeout(120_000);
  await seedFamily(page, { levels: { 'firefly-catch': 2 } });
  await startGame(page, '/play/firefly-catch');
  // catch every firefly in Part 1
  for (let guard = 0; guard < 120; guard++) {
    if (await page.locator('[data-part-label]', { hasText: 'Part 2 of' }).count()) break;
    const flies = await centers(page, '[data-firefly]');
    if (flies.length) await page.mouse.click(flies[0].x, flies[0].y);
    await page.waitForTimeout(150);
  }
  await expect(page.locator('[data-part-label]')).toContainText('Part 2 of 4');
  // leave, and come back later
  await page.goto('/play');
  await page.goto('/play/firefly-catch');
  const intro = page.getByTestId('game-intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await expect(intro.locator('.gf-cta').first()).toContainText('Keep going: Part 2');
  await intro.locator('.gf-cta').first().click({ force: true });
  await expect(page.locator('[data-part-label]')).toContainText('Part 2 of 4');
});

// 1b · Reef Explorer: a tap just beside a swimming fish counts, the ringed
// fish holds still, and the party shows every friend found (it showed 3 of 5)
test('Reef Explorer: near-miss taps count, the ringed fish holds still, the party shows all 5 friends', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await seedFamily(page, { levels: { 'reef-explorer': 8 } });
  await startGame(page, '/play/reef-explorer');
  // ask the friend for a hint: the ringed fish must not swim away
  await page.locator('[data-pet] [role="button"]').first().click({ force: true });
  await expect(page.locator('[data-hint]')).toHaveCount(1);
  const a = await page.locator('[data-fish][data-target="1"]').boundingBox();
  await page.waitForTimeout(1500);
  const b = await page.locator('[data-fish][data-target="1"]').boundingBox();
  expect(Math.abs(a!.x - b!.x), 'the ringed fish swam away').toBeLessThan(2);
  for (let guard = 0; guard < 60 && !(await finished(page)); guard++) {
    const t = await page.locator('[data-fish][data-target="1"]').boundingBox().catch(() => null);
    if (!t) { await page.waitForTimeout(200); continue; }
    // tap in the water just beside the fish (above it), not on it
    const x = t.x + t.width / 2, y = t.y - 14;
    await page.mouse.click(x, y);          // shines the light there
    await page.waitForTimeout(100);
    const t2 = await page.locator('[data-fish][data-target="1"]').boundingBox().catch(() => null);
    if (t2) await page.mouse.click(t2.x + t2.width / 2, t2.y - 14);
    await page.waitForTimeout(1800);
  }
  const finish = await expectFinish(page, 60_000);
  await expect(finish.locator('[data-found-friends]')).toHaveAttribute('data-found-friends', '5');
  await expect(finish.locator('[data-found-friends] > *')).toHaveCount(5);
  expect(errors).toEqual([]);
});

// 6 · Kailia's Journey: tapping the flag's picture walks all the way onto it
interface Pt { x: number; y: number }
interface Journey { phase: string; player: Pt; path?: Pt[]; required?: number; met: number; cols: number }
test('Journey: tapping the top of the flag walks onto the flag tile and finishes', async ({ page }) => {
  test.setTimeout(240_000);
  await seedFamily(page);
  await startGame(page, '/play/journey');
  const state = () => peek<Journey>(page, 'journey');
  let k = 0;
  for (let guard = 0; guard < 600; guard++) {
    const s = await state();
    if (!s) { await page.waitForTimeout(150); continue; }
    if (s.phase === 'starter') { await page.locator('.grid-cols-3 button').first().click({ force: true }); continue; }
    if (s.phase === 'battle') { await page.locator('[data-correct="true"]').first().click({ force: true }); await page.waitForTimeout(300); continue; }
    if (s.phase !== 'walking') { await page.waitForTimeout(120); continue; }
    const path = s.path!;
    while (k < path.length - 1 && !(path[k].x === s.player.x && path[k].y === s.player.y)) k++;
    if (k >= path.length - 4 && s.met >= s.required!) break; // a few tiles short of the flag
    const next = path[k + 1];
    await page.keyboard.press(next.x > s.player.x ? 'ArrowRight' : next.x < s.player.x ? 'ArrowLeft' : next.y < s.player.y ? 'ArrowUp' : 'ArrowDown');
    await until(async () => { const v = await state(); return v && (v.phase !== 'walking' || (v.player.x === next.x && v.player.y === next.y)); }, 'a step');
    await page.waitForTimeout(170);
  }
  const s = (await state())!;
  const flag = s.path![s.path!.length - 1];
  const map = (await page.locator('[data-journey-map]').boundingBox())!;
  const T = map.width / s.cols;
  // the flag cloth is drawn up in the tile above the flag's own tile
  await page.mouse.click(map.x + (flag.x + 0.55) * T, map.y + (flag.y - 0.35) * T);
  await expectFinish(page, 20_000);
  const v = (await state())!;
  expect(v.player).toEqual(flag);
});

// 8 · Word Wizard: balloons stay inside the play area on a small phone
test('Word Wizard: every balloon stays inside the meadow on a small phone', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 360, height: 740 });
  await seedFamily(page, { levels: { reading: 8 } });
  await startGame(page, '/play/reading');
  for (let q = 0; q < 5 && !(await finished(page)); q++) {
    await page.waitForSelector('[data-balloon]');
    await page.waitForTimeout(1200); // balloons float in, then drift
    for (let t = 0; t < 4; t++) {
      const bad = await page.evaluate(() => {
        const field = document.querySelector('[data-play-field]') ?? document.querySelector('[data-balloon]')!.parentElement!;
        const f = field.getBoundingClientRect();
        return [...document.querySelectorAll('[data-balloon] button > span:first-child')].map(el => {
          const r = el.getBoundingClientRect();
          return r.left < f.left - 1 || r.right > f.right + 1 ? `${(el.closest('button') as HTMLElement).dataset.choice}: ${Math.round(r.left)}–${Math.round(r.right)} in ${Math.round(f.left)}–${Math.round(f.right)}` : null;
        }).filter(Boolean);
      });
      expect(bad, 'a balloon is cut off at the edge').toEqual([]);
      await page.waitForTimeout(500);
    }
    await page.locator('[data-balloon] button[data-choice]').evaluateAll(() => null);
    const answer = await page.evaluate(() => (window as unknown as { __kailia?: { reading?: { answer?: string } } }).__kailia?.reading?.answer ?? null);
    if (answer) await page.locator(`[data-choice="${answer}"]`).click({ force: true });
    else break;
    await page.waitForTimeout(1500);
  }
});

// 9 · Quest Library: another age's shelf needs a grown-up
test('Quest Library: switching to another age\'s shelf asks for a grown-up first', async ({ page }) => {
  await seedFamily(page);
  await page.goto('/activities');
  await page.getByText('Peek at the whole library').click();
  await page.locator('[data-band-button="1"]').click();
  await expect(page.getByRole('dialog')).toContainText(/Grown-ups/i);
  await expect(page.locator('[data-other-band]')).toHaveCount(0);
  // closing it keeps the child's own shelf
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-other-band]')).toHaveCount(0);
});

// 10 · Kailia's Trail uses a computer's width
test('Kailia\'s Trail: on a wide computer screen the trail is wide, not a phone column', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await seedFamily(page);
  await startGame(page, '/play/trail-walk');
  const field = (await page.locator('[data-play-field]').boundingBox())!;
  expect(field.width).toBeGreaterThan(700);
});

// 11 · A map picture that fails to load tries again
test('Map: a picture that fails to load the first time comes back', async ({ page }) => {
  await seedFamily(page);
  const failed = new Set<string>();
  await page.route(/\.(png|webp|jpg|svg)(\?.*)?$/, route => {
    const u = new URL(route.request().url());
    if (!u.searchParams.has('kp-retry') && u.pathname.includes('/') && failed.size < 18 && !failed.has(u.pathname)) {
      failed.add(u.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto('/play');
  await page.waitForTimeout(6000);
  const broken = await page.evaluate(() => [...document.querySelectorAll('img')]
    .filter(i => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().width > 0).map(i => i.src));
  expect(failed.size, 'the check did break some pictures').toBeGreaterThan(0);
  expect(broken, 'pictures still broken after retrying').toEqual([]);
});

// 12 · /go/setup keeps a reviewer's progress
test('Jump links: running the check-up from /go/setup keeps a reviewer\'s starlight and lands', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/go/review');
  await page.waitForURL(/\/play/, { timeout: 30_000 });
  const before = await page.evaluate(() => localStorage.getItem('kailia_rewards_v1::child-jump'));
  expect(before).toBeTruthy();
  await page.goto('/go/setup');
  await page.waitForURL(/\/setup/, { timeout: 30_000 });
  await page.waitForTimeout(3000);
  await page.waitForLoadState('load');
  console.log('[setup] landed on', page.url());
  const after = await page.evaluate(() => localStorage.getItem('kailia_rewards_v1::child-jump'));
  expect(after).toBe(before);
  expect(await page.evaluate(() => localStorage.getItem('kailia_adventure_v1::child-jump'))).toBeTruthy();
});

// a version label so testers can say which build they tested
test('Version label shows on /review and in the Parent Zone', async ({ page }) => {
  await page.goto('/review');
  await expect(page.locator('[data-build-label]')).toContainText(/Build: \S+/);
  await seedFamily(page);
  // the Parent Zone sits behind the grown-up check; pretend it was just passed
  await page.addInitScript(() => sessionStorage.setItem('kailia_grownup_pass_v1', String(Date.now())));
  await page.goto('/family');
  await expect(page.locator('[data-build-label]').first()).toContainText(/Version \S+/);
});

// verify: the feelings check-in still appears after a land, and once a face
// is picked it closes and the map answers taps again
test('Feelings check-in appears after a land and does not block the map', async ({ page }) => {
  const tapToStart = page.getByRole('dialog', { name: 'Tap to start' });
  await page.addLocatorHandler(tapToStart, async o => { await o.click({ force: true }); });
  await page.goto('/go/feelings?land=dragons-cave');
  await page.waitForURL(/\/play/, { timeout: 30_000 });
  const dlg = page.getByRole('dialog', { name: 'How do you feel?' });
  await expect(dlg).toBeVisible({ timeout: 20_000 });
  await dlg.locator('[data-feeling="happy"]').click();
  await dlg.getByRole('button', { name: /Keep exploring/ }).click();
  await expect(dlg).toHaveCount(0);
  // nothing invisible is left covering the map: the middle of the screen is the map
  const covered = await page.evaluate(() => {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    return !!el?.closest('[role="dialog"][aria-modal="true"]');
  });
  expect(covered, 'a pop-up still covers the map').toBe(false);
});
