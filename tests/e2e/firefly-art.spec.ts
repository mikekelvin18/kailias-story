import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, expectFinish, centers, finished, nextLevel } from './helpers';

// ── Firefly Catch's new art and talking friends (Neon's art pack, 2026-12-10) ──
// Played with a finger on a phone held upright, the way a child plays it:
//  • the painted pine glade is really drawn behind the play (not the old
//    code trees), and its warm lantern light grows as fireflies come home;
//  • every firefly has its big tail light, turning rays and wings;
//  • a caught firefly swoops home in a curve and the lantern gulps, with more
//    and more little fireflies bobbing inside it;
//  • the carry round's ring is exactly the drop zone for the child's age
//    (TIER_TUNING zone × 2: 240 px under 4, 192 px at 4–6, 168 px from 6),
//    light beads flow into it, and the label turns to "Drop in light!" over it;
//  • a talking friend (rabbit, peacock, frog, butterfly) opens its mouth and
//    hops on every catch, and rests with its mouth closed;
//  • the per-part "Part N of 4 done!" cards and the party still come.
// Set SHOTS=<folder> to save a picture of every step for a person to look at.

const SHOTS = process.env.SHOTS;
let shot = 0;
async function snap(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++shot).padStart(2, '0')}-${name}.png` });
}

type Seen = { talkers: Set<string>; mouthOpened: Set<string>; hops: number; homing: number; maxBugs: number; rings: number[]; dropLabel: boolean; parts: number };

async function tapStart(page: Page) {
  await page.evaluate(() => document.querySelector('[data-intro-start] .gf-cta')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const start = await page.locator('[data-intro-start] .gf-cta').boundingBox();
  await page.touchscreen.tap(start!.x + start!.width / 2, start!.y + start!.height / 2);
  await expect(page.getByTestId('game-intro')).toHaveCount(0);
}

/** a finger drag (touch-like pointer) that pauses over the lamp before letting go */
async function carry(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.waitForTimeout(120);
}

async function playLevel(page: Page, seen: Seen, label: string) {
  let lastPart = -1;
  for (let guard = 0; guard < 300; guard++) {
    if (await finished(page)) return;
    if (await page.locator('[data-round-done]').count()) {
      if (seen.parts !== lastPart) { lastPart = seen.parts; await snap(page, `${label}-part-done`); }
      seen.parts++;
      await page.waitForFunction(() => !document.querySelector('[data-round-done]'), null, { timeout: 8000 }).catch(() => {});
      continue;
    }
    const mode = await page.evaluate(() => document.querySelector('[data-mode]')?.getAttribute('data-mode'));
    const flies = await centers(page, '[data-firefly]');
    if (!flies.length) { await page.waitForTimeout(100); continue; }
    const guest = await page.evaluate(() => {
      const g = document.querySelector('[data-story-friend]');
      const talk = g?.querySelector('[data-talk]');
      return g ? { who: g.getAttribute('data-story-friend')!, talk: talk?.getAttribute('data-talk') ?? null,
        hop: Number(g.querySelector('[data-guest-hop]')?.getAttribute('data-guest-hop') ?? 0) } : null;
    });
    if (guest?.talk) {
      seen.talkers.add(guest.who);
      // resting: the mouth is closed between catches
      if (guest.hop === 0) expect(guest.talk, `${guest.who} rests with its mouth closed`).toBe('closed');
    }
    if (mode === 'drag') {
      const ring = await page.locator('[data-lamp-ring]').getAttribute('data-lamp-ring');
      seen.rings.push(Number(ring));
      // (measured unturned: the ring slowly turns)
      const ringW = await page.locator('[data-lamp-ring] .lamp-ring').evaluate(e => (e as HTMLElement).offsetWidth);
      expect(ringW, 'the drawn ring is the drop zone').toBe(Number(ring));
      await expect(page.locator('[data-light-beads] circle').first()).toBeVisible();
      const [lamp] = await centers(page, '[data-lantern]');
      await carry(page, flies[0], lamp);
      if (await page.locator('[data-lamp-label="drop"]').count()) seen.dropLabel = true;
      if (seen.rings.length === 1) await snap(page, `${label}-carry-over-lamp`);
      await page.mouse.up();
    } else {
      if (guard === 0) await snap(page, `${label}-playing`);
      await page.touchscreen.tap(flies[0].x, flies[0].y);
    }
    // the caught firefly swoops home (a curved flight, not a jump)
    const flew = await page.waitForSelector('[data-homing]', { timeout: 1200 }).then(() => true, () => false);
    if (flew) seen.homing++;
    if (guest?.talk) {
      const opened = await page.waitForFunction(() => document.querySelector('[data-story-friend] [data-talk="open"]'), null, { timeout: 1000 }).then(() => true, () => false);
      if (opened) seen.mouthOpened.add(guest.who);
      if (opened && seen.mouthOpened.size === 1 && seen.hops < 2) await snap(page, `${label}-friend-talks`);
    }
    const hop = await page.evaluate(() => Number(document.querySelector('[data-guest-hop]')?.getAttribute('data-guest-hop') ?? 0));
    seen.hops = Math.max(seen.hops, hop);
    if (mode === 'drag') {
      // Kailia runs to the catch and the friend follows, but neither stays
      // standing on the lantern (2026-12-10: both landed on it in the carry
      // round). Walking past it is fine, so wait for them to settle.
      await expect.poll(() => page.evaluate(() => {
        const l = document.querySelector('[data-lantern] svg')!.getBoundingClientRect();
        return [...document.querySelectorAll('[data-play-field] [data-actor]')].filter(a => {
          const r = a.getBoundingClientRect();
          const w = Math.min(r.right, l.right) - Math.max(r.left, l.left);
          return w > l.width * 0.4;
        }).map(a => a.getAttribute('data-actor'));
      }), { message: 'a character standing on the lantern', timeout: 3500, intervals: [1300, 300] }).toEqual([]);
    }
    seen.maxBugs = Math.max(seen.maxBugs, Number(await page.locator('[data-lantern-bugs]').first().getAttribute('data-lantern-bugs')));
    await page.waitForTimeout(150);
  }
  throw new Error('Firefly Catch never reached its party screen');
}

test.describe('Firefly Catch art pack on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('painted glade, glowing fireflies, gulping lantern, talking friends, through to the party', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = watchErrors(page);
    await seedFamily(page, { motion: true, levels: { 'firefly-catch': 1 } });
    await page.goto('/play/firefly-catch');
    await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
    await tapStart(page);

    // the painting is really there and loaded, the old code trees are not
    const art = page.locator('[data-backdrop="/art/bg/firefly-pine-glade.webp"] img');
    await expect(art).toHaveCount(1);
    await expect.poll(() => art.evaluate(i => (i as HTMLImageElement).naturalWidth)).toBe(896);
    expect(await page.locator('[data-play-field] svg[viewBox="0 0 100 133"]').count(), 'old code-drawn forest').toBe(0);
    // each firefly has its turning tail-light rays
    await expect.poll(async () => (await centers(page, '[data-firefly]')).length).toBeGreaterThan(0);
    expect(await page.locator('[data-firefly] [data-gb-rays]').count()).toBe(await page.locator('[data-firefly]').count());
    await expect(page.locator('[data-lantern-bugs]').first()).toHaveAttribute('data-lantern-bugs', '0');

    const seen: Seen = { talkers: new Set(), mouthOpened: new Set(), hops: 0, homing: 0, maxBugs: 0, rings: [], dropLabel: false, parts: 0 };
    const warmth0 = Number(await page.locator('[data-glade-warmth]').getAttribute('data-glade-warmth'));
    for (let level = 1; level <= 3; level++) {
      await playLevel(page, seen, `lv${level}`);
      await expectFinish(page);
      if (level === 1) await snap(page, 'party');
      if (seen.talkers.size && level >= 2) break;
      await nextLevel(page, level + 1);
    }
    expect(warmth0).toBeLessThan(0.2);
    expect(seen.homing, 'caught fireflies fly home').toBeGreaterThan(10);
    expect(seen.maxBugs, 'the lantern fills with little fireflies').toBe(9);
    expect(new Set(seen.rings), 'a 6-year-old\'s ring: 84 px drop zone → 168 px').toEqual(new Set([168]));
    expect(seen.dropLabel, '"Drop in light!" over the lamp').toBe(true);
    expect(seen.talkers.size, 'a talking friend starred in a round').toBeGreaterThan(0);
    expect([...seen.mouthOpened].sort(), 'every talking friend opened its mouth on a catch').toEqual([...seen.talkers].sort());
    expect(seen.hops, 'the friend hopped on catches').toBeGreaterThan(3);
    expect(errors).toEqual([]);
  });

  test('little ones (under 2½) get the big ring: 120 px drop zone → 240 px', async ({ page }) => {
    test.setTimeout(120_000);
    await seedFamily(page, { motion: true, ageMonths: 26, levels: { 'firefly-catch': 1 } });
    await page.goto('/play/firefly-catch');
    await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
    await tapStart(page);
    for (let guard = 0; guard < 200; guard++) {
      if (await page.locator('[data-mode="drag"]').count() && await page.locator('[data-lamp-ring]').count()) break;
      const flies = await centers(page, '[data-firefly]');
      if (flies.length && !(await page.locator('[data-round-done]').count())) await page.touchscreen.tap(flies[0].x, flies[0].y);
      await page.waitForTimeout(150);
    }
    await expect(page.locator('[data-lamp-ring]')).toHaveAttribute('data-lamp-ring', '240');
    await snap(page, 'little-ones-ring');
  });

  test('4–6 year olds get the middle ring: 96 px drop zone → 192 px', async ({ page }) => {
    test.setTimeout(120_000);
    await seedFamily(page, { motion: true, ageMonths: 48, levels: { 'firefly-catch': 1 } });
    await page.goto('/play/firefly-catch');
    await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
    await tapStart(page);
    for (let guard = 0; guard < 200; guard++) {
      if (await page.locator('[data-mode="drag"]').count() && await page.locator('[data-lamp-ring]').count()) break;
      const flies = await centers(page, '[data-firefly]');
      if (flies.length && !(await page.locator('[data-round-done]').count())) await page.touchscreen.tap(flies[0].x, flies[0].y);
      await page.waitForTimeout(150);
    }
    await expect(page.locator('[data-lamp-ring]')).toHaveAttribute('data-lamp-ring', '192');
  });

  test('the four talking friends rest closed and talk when tapped, also without WebGL', async ({ page }) => {
    await seedFamily(page, { motion: true });
    // no WebGL: the stacked pictures do the talking
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind === 'webgl' || kind === 'webgl2' ? null : (get as (...a: unknown[]) => RenderingContext | null).call(this, kind, ...rest);
      } as typeof get;
    });
    await page.goto('/lab/talking-critters');
    for (const who of ['rabbit', 'peacock', 'frog', 'butterfly']) {
      const card = page.locator(`[data-critter="${who}"] [data-talk]`);
      await expect(card).toHaveAttribute('data-talk', 'closed');
      const open = card.locator('img').nth(1);
      await expect(open).toHaveCSS('opacity', '0');
      await card.click();
      await expect(card).toHaveAttribute('data-talk', 'open');
      await expect(open).toHaveCSS('opacity', '1');
      await expect(card).toHaveAttribute('data-talk', 'closed', { timeout: 3000 });
    }
    await snap(page, 'talking-critters');
  });
});
