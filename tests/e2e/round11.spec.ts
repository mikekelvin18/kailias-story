import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, expectFinish, centers, finished, until, passGrownUpCheck } from './helpers';

// ── Round 11 QA (2026-12-03) ──
// Each check plays the way Muse did: a 1919×950 desktop (or a phone with
// real touch), motion on, coming in through the reviewers' link, waiting
// like a person between looking and tapping. Every check here failed on the
// round 10 build (0c40b87) and passes on the fix.

const MUSE = { width: 1919, height: 950 };

async function pressStart(page: Page) {
  const intro = page.getByTestId('game-intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await intro.locator('[data-intro-start] .gf-cta, .gf-cta').first().click({ force: true });
  await expect(intro).toHaveCount(0);
}

// ── 1 · Quest Library: the grown-up check is still there ──
// Round 11 found the shelf switching on one tap: Muse came in through the
// review link, which counts as a passed grown-up check for 10 minutes, and
// the shelf trusted that remembered pass. A younger sibling can be handed
// the phone right after a grown-up passed a check somewhere else, so the
// shelf must ask every single time, however the visit started.
const ENTRIES: { name: string; open: (page: Page) => Promise<void> }[] = [
  { name: 'a family on its own device', open: async page => { await seedFamily(page); await page.goto('/activities'); } },
  { name: 'the reviewers\' link (/review → /go/review)', open: async page => {
    await page.goto('/go/review');
    await page.waitForURL(/\/play/, { timeout: 30_000 });
    await page.goto('/activities');
  } },
  { name: 'right after a grown-up passed a check elsewhere', open: async page => {
    await seedFamily(page);
    await page.goto('/activities');
    await page.evaluate(() => sessionStorage.setItem('kailia_grownup_pass_v1', String(Date.now())));
  } },
];
for (const entry of ENTRIES) {
  test(`Quest Library parent gate: another age's shelf never opens on a tap (${entry.name})`, async ({ page }) => {
    await page.setViewportSize(MUSE);
    await entry.open(page);
    await page.getByText('Peek at the whole library').click();
    const own = await page.locator('[data-band-button]').evaluateAll(els =>
      els.filter(e => /shelf/i.test(e.textContent ?? '')).map(e => e.getAttribute('data-band-button')));
    for (const b of ['1', '2', '3', '4'].filter(x => !own.includes(x))) {
      await page.locator(`[data-band-button="${b}"]`).click();
      const gate = page.getByTestId('grown-up-check');
      await expect(gate, `tapping shelf ${b} shows the grown-ups check`).toBeVisible();
      await expect(gate).toContainText(/Grown-ups only/);
      await expect(page.locator('[data-other-band]'), 'the shelf has NOT switched').toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(gate).toHaveCount(0);
      await expect(page.locator('[data-other-band]'), 'closing the check keeps the child\'s shelf').toHaveCount(0);
    }
  });
}

test('Quest Library parent gate: a grown-up who passes the check does see the other shelf', async ({ page }) => {
  await seedFamily(page);
  await page.goto('/activities');
  await page.getByText('Peek at the whole library').click();
  await page.locator('[data-band-button="1"]').click();
  await passGrownUpCheck(page);
  await expect(page.locator('[data-other-band]')).toContainText('6–18 months');
});

// ── 2 · Potion Sort: no crash from drawing contexts piling up ──
// Muse's tab crashed right after a drag. Each potion sorted made Kailia hop,
// which re-created her moving picture: a new WebGL drawing context on every
// hop, run and stand (5+ per potion, 500+ in four levels). Browsers crash or
// drop drawings when a page churns through that many. Now each picture keeps
// its contexts for the whole game.
async function countWebGL(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __webgl: number };
    w.__webgl = 0;
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, opts?: unknown) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') w.__webgl++;
      return (orig as (t: string, o?: unknown) => RenderingContext | null).call(this, type, opts);
    } as typeof orig;
  });
  return () => page.evaluate(() => (window as unknown as { __webgl: number }).__webgl);
}
async function sortOne(page: Page, steps = 14) {
  const b = await page.evaluate(() => {
    const el = document.querySelector('[data-bottle]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { c: el.getAttribute('data-bottle')!, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (!b) { await page.waitForTimeout(120); return false; }
  const [pot] = await centers(page, `[data-pot="${b.c}"]`);
  await page.mouse.move(b.x, b.y); await page.mouse.down();
  await page.mouse.move(pot.x, pot.y - pot.h * 0.3, { steps }); await page.mouse.up();
  return true;
}

test('Potion Sort at 1919×950: a whole level of drags does not pile up drawing contexts or crash', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(MUSE);
  const errors = watchErrors(page);
  let crashed = false;
  page.on('crash', () => { crashed = true; });
  const webgl = await countWebGL(page);
  await seedFamily(page, { motion: true });
  await page.goto('/play/potion-sort');
  await pressStart(page);
  await page.waitForTimeout(1500);
  const atStart = await webgl();
  let sorted = 0, during = 0;
  for (let g = 0; g < 500 && !(await finished(page)) && !crashed; g++) {
    if (await sortOne(page)) sorted++;
    if (!(await finished(page))) during = (await webgl()) - atStart;
  }
  expect(crashed, 'the tab crashed').toBe(false);
  await expectFinish(page, 30_000);
  console.log(`[potion webgl] ${sorted} potions sorted, ${during} new drawing contexts during play (${atStart} at start)`);
  expect(sorted).toBeGreaterThan(8);
  // Kailia's run and jump the first time, and each round's story friend
  // walking in: a handful per level, never one or more per potion (the
  // round 10 build made 74 for 15 potions)
  expect(during, 'new WebGL drawing contexts made while playing one level').toBeLessThanOrEqual(10);
  expect(during, 'drawing contexts must not grow with every potion').toBeLessThan(sorted);
  expect(errors).toEqual([]);
});

// ── 3 · Potion Sort: a reload mid-level comes back to the same spot ──
test('Potion Sort: reloading mid-level (like after a crash) comes back to the same round with the same potions done', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/potion-sort');
  await pressStart(page);
  const field = page.locator('[data-play-field]');
  // play into round 2 and sort a few potions there
  for (let g = 0; g < 400; g++) {
    const r = Number(await field.getAttribute('data-potion-round').catch(() => '0'));
    const d = Number(await field.getAttribute('data-potion-done').catch(() => '0'));
    if (r === 1 && d >= 2) break;
    await sortOne(page);
  }
  const doneBefore = Number(await field.getAttribute('data-potion-done'));
  expect(Number(await field.getAttribute('data-potion-round'))).toBe(1);
  // the tab goes away (crash or reload) and comes back
  await page.reload();
  const intro = page.getByTestId('game-intro');
  await expect(intro).toBeVisible({ timeout: 30_000 });
  await expect(intro.locator('.gf-cta').first()).toContainText('Keep going: Round 2');
  await pressStart(page);
  await expect(field).toHaveAttribute('data-potion-round', '1');
  expect(Number(await field.getAttribute('data-potion-done')), 'potions already done in this round').toBeGreaterThanOrEqual(doneBefore);
  // and the level still finishes
  for (let g = 0; g < 500 && !(await finished(page)); g++) await sortOne(page);
  await expectFinish(page, 30_000);
});

// ── 4 · Potion Sort uses a computer's width ──
test('Potion Sort at 1919×950: the potion room uses the screen, not a phone column', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/potion-sort');
  await pressStart(page);
  const f = (await page.locator('[data-play-field]').boundingBox())!;
  console.log(`[potion width] ${Math.round(f.width)}×${Math.round(f.height)} at ${Math.round(f.x)}`);
  expect(f.width, 'potion room width on a 1919px screen').toBeGreaterThan(MUSE.width * 0.6);
  expect(f.y + f.height, 'the room fits on the screen').toBeLessThanOrEqual(MUSE.height);
  // the cauldrons stand on the hearth, inside the room, and a potion can be sorted
  for (const pot of await centers(page, '[data-pot]')) {
    expect(pot.x).toBeGreaterThan(f.x); expect(pot.x).toBeLessThan(f.x + f.width);
    expect(pot.y).toBeLessThan(f.y + f.height);
  }
  const before = await page.locator('[data-play-field]').getAttribute('data-potion-done');
  for (let g = 0; g < 40; g++) {
    await sortOne(page);
    if ((await page.locator('[data-play-field]').getAttribute('data-potion-done')) !== before) break;
  }
  expect(await page.locator('[data-play-field]').getAttribute('data-potion-done')).not.toBe(before);
});

// ── 5 · Journey: no hidden, broken extra Kailia picture ──
// Muse's checker found two Kailia pictures on the page during a wild friend,
// the owl's riddle and the finish: the one you see, and the map's Kailia
// hidden under the full-screen scene. Now there is never more than one,
// and every picture on the page has really loaded.
interface Pt { x: number; y: number }
interface Journey { phase: string; player: Pt; path?: Pt[] }
async function kailiaPictures(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('img')].filter(i => /kailia/i.test(i.alt) || /\/kailia\//.test(i.src))
    .map(i => ({ src: i.src.split('/').slice(-2).join('/'), loaded: i.complete && i.naturalWidth > 0, w: Math.round(i.getBoundingClientRect().width) })));
}
async function brokenPictures(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('img')]
    .filter(i => i.getBoundingClientRect().width > 0 && i.complete && i.naturalWidth === 0).map(i => i.src));
}

test('Journey at 1919×950: one Kailia picture, loaded, in every wild-friend, owl and finish view', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true, holdMemory: true });
  await page.goto('/play/journey');
  await pressStart(page);
  const state = () => page.evaluate(() => (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey ?? null);
  const views: string[] = [];
  let k = 0;
  for (let g = 0; g < 600; g++) {
    if (await finished(page)) break;
    const s = await state();
    if (!s) { await page.waitForTimeout(150); continue; }
    if (s.phase === 'starter') { await page.locator('.grid-cols-3 button').first().click({ force: true }); continue; }
    if (s.phase === 'memoryShow' || s.phase === 'battle') {
      await expect.poll(async () => (await kailiaPictures(page)).filter(p => !p.loaded), { timeout: 8000, message: `unloaded Kailia picture during ${s.phase}` }).toEqual([]);
      const pics = await kailiaPictures(page);
      expect(pics.length, `Kailia pictures on the page during ${s.phase}: ${JSON.stringify(pics)}`).toBeLessThanOrEqual(1);
      expect(await brokenPictures(page)).toEqual([]);
      views.push(s.phase);
      if (s.phase === 'memoryShow') {
        const ready = page.locator('[data-remember-ready]');
        if (await ready.count()) await ready.click({ timeout: 20_000 });
        else await until(async () => (await state())?.phase !== 'memoryShow', 'the riddle');
        continue;
      }
      await page.locator('[data-correct="true"]').first().click({ force: true });
      await until(async () => (await state())?.phase === 'walking' || await finished(page), 'walking again');
      continue;
    }
    if (s.phase !== 'walking') { await page.waitForTimeout(120); continue; }
    const path = s.path!;
    while (k < path.length - 1 && !(path[k].x === s.player.x && path[k].y === s.player.y)) k++;
    if (k >= path.length - 1) { await page.waitForTimeout(200); continue; }
    const next = path[k + 1];
    await page.keyboard.press(next.x > s.player.x ? 'ArrowRight' : next.x < s.player.x ? 'ArrowLeft' : next.y < s.player.y ? 'ArrowUp' : 'ArrowDown');
    await page.waitForTimeout(260);
  }
  await expectFinish(page, 30_000);
  // every Kailia picture on the party screen loads (a few seconds at most)
  await expect.poll(async () => (await kailiaPictures(page)).filter(p => !p.loaded), { timeout: 8000 }).toEqual([]);
  const pics = await kailiaPictures(page);
  expect(pics.filter(p => p.w > 40).length, `big Kailia pictures on the finish screen: ${JSON.stringify(pics)}`).toBeLessThanOrEqual(1);
  expect(await brokenPictures(page)).toEqual([]);
  expect(views).toContain('memoryShow');
  expect(views).toContain('battle');
});

// ── 6 · The owl's "remember everyone" lineup is not a flash ──
// Muse: the lineup was up ~3 s and the answer had to be recalled from a
// flash. It now stays until the child taps "I remember!", and the riddle
// has a "Look again" button that shows everyone again.
async function toFirstMemoryTrail(page: Page) {
  await seedFamily(page, { motion: true, holdMemory: true });
  await page.goto('/play/trail-walk');
  await pressStart(page);
  // Trail Level 1: the first wild friend asks the memory riddle
  await page.locator('[data-walk]').click({ force: true });
}
test('Trail: the remember lineup stays until the child is ready, and can be seen again', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(MUSE);
  await toFirstMemoryTrail(page);
  const ready = page.locator('[data-remember-ready]');
  await expect(ready).toBeVisible({ timeout: 20_000 });
  // a slow child: still there after 7 seconds of looking
  await page.waitForTimeout(7000);
  await expect(ready, 'the lineup is still up after 7 s').toBeVisible();
  await ready.click();
  await expect(page.locator('[data-missing-gap]')).toBeVisible();
  // "Look again" shows everyone, then the empty spot comes back
  await page.locator('[data-look-again]').click();
  await expect(page.locator('[data-look-again-showing]')).toBeVisible();
  await expect(page.locator('[data-missing-gap]')).toHaveCount(0);
  await expect(page.locator('[data-missing-gap]')).toBeVisible({ timeout: 8000 });
  await page.locator('[data-correct="true"]').first().click({ force: true });
  await until(async () => /joins the journey/.test(await page.locator('[data-trail-line]').innerText()), 'the friend to join');
});

test('Journey: the owl\'s remember lineup stays until "I remember!", with "Look again" in the riddle', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true, holdMemory: true });
  await page.goto('/play/journey');
  await pressStart(page);
  const state = () => page.evaluate(() => (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey ?? null);
  let k = 0;
  for (let g = 0; g < 400; g++) {
    const s = await state();
    if (!s) { await page.waitForTimeout(150); continue; }
    if (s.phase === 'starter') { await page.locator('.grid-cols-3 button').first().click({ force: true }); continue; }
    if (s.phase === 'memoryShow') break;
    if (s.phase === 'battle') { await page.locator('[data-correct="true"]').first().click({ force: true }); await page.waitForTimeout(2500); continue; }
    if (s.phase !== 'walking') { await page.waitForTimeout(120); continue; }
    const path = s.path!;
    while (k < path.length - 1 && !(path[k].x === s.player.x && path[k].y === s.player.y)) k++;
    const next = path[Math.min(k + 1, path.length - 1)];
    await page.keyboard.press(next.x > s.player.x ? 'ArrowRight' : next.x < s.player.x ? 'ArrowLeft' : next.y < s.player.y ? 'ArrowUp' : 'ArrowDown');
    await page.waitForTimeout(260);
  }
  expect((await state())?.phase).toBe('memoryShow');
  await page.waitForTimeout(7000);
  expect((await state())?.phase, 'the lineup is still up after 7 s').toBe('memoryShow');
  await page.locator('[data-remember-ready]').click();
  await expect.poll(async () => (await state())?.phase).toBe('battle');
  await page.locator('[data-look-again]').click();
  await expect(page.locator('[data-look-again-showing]')).toBeVisible();
  await expect(page.locator('[data-missing-gap]')).toBeVisible({ timeout: 8000 });
});

// ── 7 · The feelings riddle says what is happening ──
test('Trail: the feelings riddle tells a little story and the answers say Happy and Sad', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(MUSE);
  await toFirstMemoryTrail(page);
  const talk = page.getByRole('dialog', { name: 'Your turn to talk' });
  let seen = false;
  for (let stop = 0; stop < 4 && !seen; stop++) {
    if (stop > 0) {
      if (await talk.isVisible()) { await talk.getByRole('button', { name: /Keep going/ }).click(); await expect(talk).toHaveCount(0); }
      await page.locator('[data-walk]').click({ force: true });
    }
    const ready = page.locator('[data-remember-ready]');
    const card = page.locator('[data-challenge-creature]');
    await expect(ready.or(card)).toBeVisible({ timeout: 20_000 });
    if (await ready.isVisible()) await ready.click();
    await expect(card).toBeVisible();
    if (await card.locator('[data-feeling-word]').count()) {
      seen = true;
      const ask = await card.locator('p.text-base').first().innerText();
      expect(ask, 'the question tells what is happening').toMatch(/How would you feel\?/);
      expect(ask.length, `"${ask}" is more than the bare question`).toBeGreaterThan('How would you feel?'.length + 15);
      expect((await card.locator('[data-feeling-word]').allInnerTexts()).sort(), 'each face says its feeling').toEqual(['Happy', 'Sad']);
      expect(await page.locator('[data-trail-line]').innerText(), 'Noel says the story too').toContain(ask);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/trail-feelings-${page.viewportSize()!.width}.png` });
    }
    await page.waitForTimeout(1200);
    if (await talk.isVisible()) { await talk.getByRole('button', { name: /Keep going/ }).click(); await expect(talk).toHaveCount(0); }
    await page.locator('[data-correct="true"]').first().click({ force: true });
    await until(async () => /joins the journey/.test(await page.locator('[data-trail-line]').innerText()), 'the friend to join');
    await page.waitForTimeout(1500);
  }
  expect(seen, 'Trail Level 1 asks a feelings riddle').toBe(true);
});

// ── Verify: Firefly Catch Parts 1–2 with a child's real-time taps ──
// Muse missed ~4 of 13 in Part 1 and ~5 of 16 in Part 2, clicking about a
// second after the screenshot. A child taps what they see, a few hundred
// milliseconds later. This plays Parts 1–2 at Muse's level that way and
// reports the fireflies' drawn size and speed.
test('Firefly Catch Parts 1–2: taps landing 400 ms after looking catch almost every firefly', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true, levels: { 'firefly-catch': 13 } });
  await page.goto('/play/firefly-catch');
  await pressStart(page);
  const partLabel = () => page.locator('[data-part-label]').innerText().catch(() => '');
  const total = async () => Number(((await page.locator('[data-total-count]').getAttribute('data-total-count')) ?? '0/0').split('/')[0]);
  let taps = 0, missed = 0, sizes: number[] = [], speeds: number[] = [];
  for (let g = 0; g < 400; g++) {
    if (await page.locator('[data-round-done]').count()) { await page.waitForTimeout(200); continue; }
    const label = await partLabel();
    if (/Part 3 of/.test(label) || await finished(page)) break;
    const mode = await page.evaluate(() => document.querySelector('[data-mode]')?.getAttribute('data-mode'));
    const a = await centers(page, '[data-firefly]');
    if (!a.length) { await page.waitForTimeout(120); continue; }
    if (mode === 'drag') {
      const [lamp] = await centers(page, '[data-lantern]');
      await page.mouse.move(a[0].x, a[0].y); await page.mouse.down();
      await page.mouse.move(lamp.x, lamp.y, { steps: 10 }); await page.mouse.up();
      await page.waitForTimeout(200);
      continue;
    }
    const pick = a[taps % a.length];
    await page.waitForTimeout(200);
    const b = await centers(page, '[data-firefly]');
    if (b.length === a.length) speeds.push(Math.hypot(b[taps % b.length].x - pick.x, b[taps % b.length].y - pick.y) / 0.2);
    sizes.push(Math.min(pick.w, pick.h));
    const before = await total();
    await page.waitForTimeout(200); // 400 ms after looking
    await page.mouse.click(pick.x, pick.y);
    taps++;
    const got = await page.waitForFunction(n => {
      const t = document.querySelector('[data-total-count]')?.getAttribute('data-total-count');
      return !t || Number(t.split('/')[0]) > n;
    }, before, { timeout: 1200 }).then(() => true, () => false);
    if (!got) missed++;
  }
  sizes = sizes.sort((x, y) => x - y); speeds = speeds.sort((x, y) => x - y);
  const med = (v: number[]) => v.length ? Math.round(v[Math.floor(v.length / 2)]) : 0;
  console.log(`[firefly parts 1-2] taps ${taps}, missed ${missed}; firefly drawn size median ${med(sizes)} px (min ${Math.round(sizes[0] ?? 0)}); speed median ${med(speeds)} px/s (max ${Math.round(speeds.at(-1) ?? 0)})`);
  expect(taps).toBeGreaterThan(8);
  expect(missed / taps, `missed ${missed} of ${taps}`).toBeLessThanOrEqual(0.15);
});
