import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, expectFinish, finished, until, hook } from './helpers';

// ── Round 12 QA (2026-12-04) ──
// Played the way Muse plays: a 1919×950 desktop, motion on, waiting like a
// person between looking and tapping. Each check here failed on the round 11
// build (0b21cde) and passes on the fix.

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

// An image checker like Muse's, running all the time: every 120 ms it looks
// at every picture on the page and asks the browser to decode the ones on
// screen. A picture that failed to load, or whose decode fails ("loading or
// decoding failed", e.g. because its file was swapped mid-decode), is
// written down with where it was.
interface Flag { src: string; why: string; x: number; y: number; w: number; h: number; t: number }
async function watchPictures(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __picFlags: Flag[]; __picSamples: number };
    w.__picFlags = []; w.__picSamples = 0;
    const note = (img: HTMLImageElement, why: string) => {
      const r = img.getBoundingClientRect();
      w.__picFlags.push({ src: img.currentSrc || img.src, why, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), t: Math.round(performance.now()) });
    };
    window.addEventListener('error', e => { if (e.target instanceof HTMLImageElement) note(e.target, 'error event'); }, true);
    setInterval(() => {
      w.__picSamples++;
      for (const img of Array.from(document.images)) {
        if (!img.getAttribute('src')) continue;
        const r = img.getBoundingClientRect();
        if (img.complete && img.naturalWidth === 0) note(img, 'complete but empty');
        else if (r.width > 0 && r.height > 0) img.decode().catch(err => { if (img.isConnected) note(img, `decode: ${err?.message ?? err}`); });
      }
    }, 120);
  });
  return {
    flags: () => page.evaluate(() => (window as unknown as { __picFlags: Flag[] }).__picFlags),
    samples: () => page.evaluate(() => (window as unknown as { __picSamples: number }).__picSamples),
  };
}

// Every "kailia" picture in the page's DOM (by name or file), shown or not.
async function kailiaPictures(page: Page) {
  return page.evaluate(() => Array.from(document.images)
    .filter(i => /kailia/i.test(i.alt) || /\/kailia\//.test(i.src))
    .map(i => ({ src: i.src.split('/').slice(-2).join('/'), w: Math.round(i.getBoundingClientRect().width), loaded: i.complete && i.naturalWidth > 0 })));
}

// ── 1 · Journey: Kailia's one picture never reports a load/decode failure ──
// Muse: "1 unavailable, at (421,150): loading or decoding failed" right after
// the deer, at Kailia's spot. Her map picture swapped its file every time she
// turned (four separate pictures), and was re-created on every hop; a file
// swapped while decoding fails the decode. Now one picture holds all four
// facings and turning slides it.
interface Pt { x: number; y: number }
interface Journey { phase: string; player: Pt; path?: Pt[] }
test('Journey at 1919×950: no picture ever reports loading or decoding failed, through every friend (deer too) to the flag', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize(MUSE);
  const pics = await watchPictures(page);
  await seedFamily(page, { motion: true });
  await page.goto('/play/journey');
  await pressStart(page);
  const state = () => page.evaluate(() => (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey ?? null);
  let k = 0, walkingViews = 0, afterFriend = 0, lastPhase = '';
  for (let g = 0; g < 700; g++) {
    if (await finished(page)) break;
    const s = await state();
    if (!s) { await page.waitForTimeout(150); continue; }
    // right after each wild friend, she turns and walks on: look closely then
    if (s.phase === 'walking' && lastPhase && lastPhase !== 'walking') {
      afterFriend++;
      for (let i = 0; i < 6; i++) {
        const kp = await kailiaPictures(page);
        expect(kp.length, `Kailia pictures on the map after a friend: ${JSON.stringify(kp)}`).toBe(1);
        await page.waitForTimeout(100);
      }
    }
    lastPhase = s.phase;
    if (s.phase === 'starter') { await page.locator('.grid-cols-3 button').first().click({ force: true }); continue; }
    if (s.phase === 'battle') {
      await page.locator('[data-correct="true"]').first().click({ force: true });
      await until(async () => (await state())?.phase === 'walking' || await finished(page), 'walking again');
      continue;
    }
    if (s.phase !== 'walking') { await page.waitForTimeout(120); continue; }
    walkingViews++;
    const path = s.path!;
    while (k < path.length - 1 && !(path[k].x === s.player.x && path[k].y === s.player.y)) k++;
    if (k >= path.length - 1) { await page.waitForTimeout(200); continue; }
    const next = path[k + 1];
    await page.keyboard.press(next.x > s.player.x ? 'ArrowRight' : next.x < s.player.x ? 'ArrowLeft' : next.y < s.player.y ? 'ArrowUp' : 'ArrowDown');
    await page.waitForTimeout(220);
  }
  await expectFinish(page, 30_000);
  await page.waitForTimeout(1500);
  const samples = await pics.samples();
  const flags = await pics.flags();
  console.log(`[journey pictures] ${samples} samples, ${walkingViews} walking views, ${afterFriend} walk-ons after a friend, ${flags.length} flags`);
  expect(afterFriend, 'met friends and walked on').toBeGreaterThanOrEqual(3);
  expect(samples).toBeGreaterThan(200);
  expect(flags, 'pictures that reported loading or decoding failed').toEqual([]);
});

test('Journey: Kailia stays ONE picture that never changes file while she turns and hops', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/journey');
  await pressStart(page);
  const phase = () => page.evaluate(() => (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey?.phase);
  await until(async () => {
    if (await phase() === 'starter') await page.locator('.grid-cols-3 button').first().click({ force: true }).catch(() => {});
    return (await phase()) === 'walking';
  }, 'walking');
  // remember the picture element itself, then turn every way
  await page.evaluate(() => {
    const img = Array.from(document.images).find(i => /kailia/i.test(i.alt))!;
    (window as unknown as { __kImg: HTMLImageElement; __kSrcs: Set<string> }).__kImg = img;
    const srcs = new Set<string>([img.src]);
    (window as unknown as { __kSrcs: Set<string> }).__kSrcs = srcs;
    new MutationObserver(() => srcs.add(img.src)).observe(img, { attributes: true, attributeFilter: ['src'] });
  });
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(260);
  }
  const r = await page.evaluate(() => {
    const w = window as unknown as { __kImg: HTMLImageElement; __kSrcs: Set<string> };
    return { same: w.__kImg.isConnected, srcs: [...w.__kSrcs].map(s => s.split('/').slice(-1)[0]) };
  });
  expect(r.srcs, 'files her picture showed while turning').toHaveLength(1);
  expect(r.same, 'the same picture element (not re-created)').toBe(true);
  expect(await kailiaPictures(page)).toHaveLength(1);
});

// ── 2 · Trail: the "Your turn to talk" pop-up adds no second Kailia ──
// Muse: while the talk pop-up was open, the DOM held two kailia pictures:
// the pop-up's and the trail's own Kailia underneath (an invisible fallback
// picture behind her moving drawing). Now the hidden fallback leaves the page
// once she is drawn, and steps away while a talk pop-up shows.
test('Trail at 1919×950: the "Your turn to talk" pop-up has exactly one Kailia picture in the page', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(MUSE);
  const pics = await watchPictures(page);
  await seedFamily(page, { motion: true });
  await page.goto('/play/trail-walk');
  await pressStart(page);
  // the page itself writes down the Kailia pictures every 100 ms while the
  // pop-up is up (a slow test machine can't miss it: it closes by itself
  // after the talking wait)
  await page.evaluate(() => {
    const w = window as unknown as { __talkLooks: { n: number; loaded: boolean[] }[] };
    w.__talkLooks = [];
    setInterval(() => {
      if (!document.querySelector('[data-testid="talk-moment"]')) return;
      const k = Array.from(document.images).filter(i => /kailia/i.test(i.alt) || /\/kailia\//.test(i.src));
      w.__talkLooks.push({ n: k.length, loaded: k.map(i => i.complete && i.naturalWidth > 0) });
    }, 100);
  });
  const looks = () => page.evaluate(() => (window as unknown as { __talkLooks: { n: number; loaded: boolean[] }[] }).__talkLooks);
  const talk = page.getByRole('dialog', { name: 'Your turn to talk' });
  for (let g = 0; g < 300 && (await looks()).length < 3; g++) {
    if (await talk.isVisible()) { await page.waitForTimeout(300); continue; }
    const ready = page.locator('[data-remember-ready]');
    const right = page.locator('[data-challenge-creature] [data-correct="true"]');
    if (await ready.isVisible()) await ready.click({ timeout: 3000 }).catch(() => {});
    else if (await right.first().isVisible()) await right.first().click({ force: true, timeout: 3000 }).catch(() => {});
    else if (await page.locator('[data-walk]').isVisible()) await page.locator('[data-walk]').click({ force: true, timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  const seen = await looks();
  console.log(`[trail talk] ${seen.length} looks while the pop-up was up: ${[...new Set(seen.map(l => l.n))]} Kailia pictures`);
  expect(seen.length, 'the talk pop-up showed').toBeGreaterThanOrEqual(3);
  for (const l of seen) {
    expect(l.n, 'Kailia pictures while the talk pop-up is open').toBe(1);
    expect(l.loaded.every(Boolean), 'the pop-up\'s Kailia has loaded').toBe(true);
  }
  expect(await pics.flags()).toEqual([]);
});

// The same rule on every pop-up and overlay that draws Kailia: never a
// second (hidden) Kailia picture under it.
const OVERLAYS: { name: string; open: (page: Page) => Promise<void>; box: string }[] = [
  { name: 'break reminder over the map', box: '[data-testid="break-screen"]', open: async page => { await page.goto('/go/break'); } },
  ...['trail-walk', 'echo-song', 'story-sparks', 'story'].map(place => ({
    name: `talk pop-up over ${place}`, box: '[data-testid="talk-moment"]', open: async (page: Page) => { await page.goto(`/go/talk?place=${place}`); },
  })),
  { name: 'done-for-today screen', box: '[data-testid="done-today"]', open: async page => { await page.goto('/go/done-today'); } },
];
for (const o of OVERLAYS) {
  test(`No second Kailia picture under the ${o.name}`, async ({ page }) => {
    await page.setViewportSize(MUSE);
    await seedFamily(page, { motion: true });
    await o.open(page);
    const box = page.locator(o.box);
    const shown = await box.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false);
    test.skip(!shown, `${o.name}: no jump link on this build`);
    await page.getByRole('dialog', { name: 'Tap to start' }).click({ force: true, timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const kp = await kailiaPictures(page);
    expect(kp.length, `Kailia pictures with the ${o.name} up: ${JSON.stringify(kp)}`).toBeLessThanOrEqual(1);
  });
}

// ── 3 · Potion Sort: potions hold still while one is dragged ──
// Muse: potions drifted while sorting, so a drag could start where a potion
// was a moment earlier. Now every other potion hovers in place while one is
// held, and a press where a potion just was still picks it up.
async function bottles(page: Page) {
  return page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[data-bottle-id]')).map(el => {
    const r = el.getBoundingClientRect();
    return { id: el.dataset.bottleId!, x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, held: el.hasAttribute('data-bottle-held') };
  }));
}

test('Potion Sort at 1919×950: while a potion is dragged the others hold still, then fall on', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(MUSE);
  const errors = watchErrors(page);
  await seedFamily(page, { motion: true });
  await page.goto('/play/potion-sort');
  await pressStart(page);
  // wait until at least two potions are falling
  await until(async () => (await bottles(page)).length >= 2, 'two potions on the shelf', 40_000);
  await page.waitForTimeout(300);
  const [grab, ...others] = await bottles(page);
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x + 30, grab.y - 20, { steps: 5 });
  await page.waitForTimeout(150);
  // the one in the hand is the one not hovering (an overlapping potion on top may be the one picked up)
  const snap = await bottles(page);
  const inHand = snap.filter(b => !b.held);
  expect(inHand.length, 'exactly one potion is in the hand, the rest hover').toBe(1);
  const before = snap.filter(b => b.id !== inHand[0].id && (b.id === grab.id || others.some(o => o.id === b.id)));
  expect(before.length).toBeGreaterThan(0);
  // a slow child holds the potion for 1.5 s, wiggling it around
  for (let i = 0; i < 6; i++) { await page.mouse.move(grab.x + 30 + i * 12, grab.y - 20 + (i % 2) * 15); await page.waitForTimeout(250); }
  const during = await bottles(page);
  for (const b of before) {
    const now = during.find(d => d.id === b.id);
    if (!now) continue;
    expect(Math.abs(now.y - b.y), `potion ${b.id} moved while another was held`).toBeLessThan(3);
    expect(Math.abs(now.x - b.x)).toBeLessThan(3);
    expect(now.held, `potion ${b.id} is marked as held`).toBe(true);
  }
  // let go up high: everything falls on again
  await page.mouse.up();
  await page.waitForTimeout(900);
  const after = await bottles(page);
  const fell = before.filter(b => { const a = after.find(x => x.id === b.id); return !a || a.y > b.y + 10; });
  expect(fell.length, 'the potions carry on falling after the drag').toBe(before.length);
  expect(after.filter(b => b.held)).toEqual([]);
  expect(errors).toEqual([]);
});

test('Potion Sort: a press where a potion was a second ago still picks it up (Muse looks, then clicks)', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/potion-sort');
  await pressStart(page);
  const field = await page.locator('[data-play-field]').boundingBox();
  let grabbed = 0, tries = 0;
  for (let g = 0; g < 120 && tries < 5 && !(await finished(page)); g++) {
    const bs = await bottles(page);
    // a potion on its own (an overlapping one on top would rightly be the one grabbed)
    const b = bs.find(x => x.y < 400 && x.x > field!.x + 150 && x.x < field!.x + field!.width - 150
      && bs.every(o => o.id === x.id || Math.hypot(o.x - x.x, o.y - x.y) > 260));
    if (!b) { await page.waitForTimeout(200); continue; }
    await page.waitForTimeout(1000); // the time it takes to look, decide and click
    const now = await bottles(page);
    if (now.some(o => o.id !== b.id && Math.hypot(o.x - b.x, o.y - b.y) < 200)) continue; // another one fell into the way
    tries++;
    await page.mouse.move(b.x, b.y);
    await page.mouse.down();
    // one look at the whole shelf (a potion can arrive between two looks)
    await expect.poll(async () => { const now = await bottles(page); return now.length - 1 - now.filter(x => x.held).length; },
      { timeout: 2000, message: 'every other potion holds still while one is held' }).toBe(0);
    const snap = await bottles(page);
    const held = snap.filter(x => x.held).length, all = snap.length;
    // the grabbed potion follows the mouse. Round 13: a press ON the potion
    // keeps its grip point (no jump to the finger), so it moves by exactly
    // as much as the mouse did from where it was picked up
    const at = snap.find(x => x.id === b.id);
    await page.mouse.move(b.x, b.y + 40, { steps: 4 });
    await page.waitForTimeout(150);
    const moved = (await bottles(page)).find(x => x.id === b.id);
    const follows = (from?: { x: number; y: number }) => !!(moved && from && Math.abs(moved.x - from.x) < 6 && Math.abs(moved.y - (from.y + 40)) < 6);
    // a press beside it brings it to the finger; a press on it keeps the grip
    if (follows(b) || follows(at)) grabbed++;
    else console.log(`[potion aim miss] saw ${JSON.stringify(b)} moved ${JSON.stringify(moved)} held ${held}/${all}`);
    expect(held, 'every other potion holds still while one is held').toBe(all - 1);
    await page.mouse.up();
    await page.waitForTimeout(400);
  }
  console.log(`[potion aim] ${grabbed} of ${tries} presses one second late picked up the potion`);
  expect(tries).toBeGreaterThanOrEqual(3);
  expect(grabbed, 'presses where the potion was a second ago').toBe(tries);
});

// ── 4 · Echo Song: "Again" sings the whole song, and the hint is a button ──
interface Echo { phase: string; seq: number[]; progress: number; shown: number }
test('Echo Song: "Again" after some notes sings every note of the song, and a Hint button shows the next crystal', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true, levels: { 'echo-song': 7 } });
  await page.goto('/play/echo-song');
  await pressStart(page);
  const echo = () => hook<Echo>(page, 'echo');
  await until(async () => (await echo()).phase === 'echo', 'your turn', 40_000);
  const first = await echo();
  expect(first.shown, 'the first playing sang every note').toBe(first.seq.length);
  expect(first.seq.length).toBeGreaterThanOrEqual(3);
  // sing the first two notes right
  for (const c of first.seq.slice(0, 2)) {
    await page.locator(`[data-crystal="${c}"]`).click({ force: true });
    await page.waitForTimeout(400);
  }
  expect((await echo()).progress).toBe(2);
  // a child who forgot the rest taps "Again"
  // the page writes down every note number it shows (a slow machine can't miss one)
  await page.evaluate(() => {
    const w = window as unknown as { __songNumbers: string[] };
    w.__songNumbers = [];
    new MutationObserver(() => {
      document.querySelectorAll('[data-song-number]').forEach(el => {
        const t = (el.textContent ?? '').trim();
        if (t && w.__songNumbers[w.__songNumbers.length - 1] !== t) w.__songNumbers.push(t);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await page.locator('[data-replay-song]').click();
  await expect(page.locator('[data-song-progress]')).toContainText(`of ${first.seq.length}`, { timeout: 5000 });
  await until(async () => (await echo()).phase === 'echo', 'the song to finish again', 30_000);
  const seenNumbers = new Set(await page.evaluate(() => (window as unknown as { __songNumbers: string[] }).__songNumbers));
  const after = await echo();
  expect(after.shown, '"Again" sang the WHOLE song').toBe(first.seq.length);
  expect(after.progress, 'the notes already sung are kept').toBe(2);
  expect(seenNumbers.has(String(first.seq.length)), `the last note's number was shown (${[...seenNumbers]})`).toBe(true);
  // the hint has its own button now
  const hint = page.locator('[data-hint-button]');
  await expect(hint).toBeVisible();
  await hint.click();
  const next = first.seq[2];
  await expect(page.locator(`[data-crystal="${next}"] .hint-glow`)).toHaveCount(1);
});

// ── Verify: the break reminder still comes during uninterrupted play ──
// Muse never saw it in a 23-minute session split over many games and tabs:
// its timer counts play (real time between counts while the child tapped in
// the last 3 minutes; round 14), 20 minutes for a
// 6-year-old, and only shows at a calm moment (the map, a game's opening or
// its party). Here the tab has 19½ minutes counted from playing a game; the
// child keeps tapping and the counter keeps climbing until the break comes.
test('Break reminder: uninterrupted play counts up and brings it at 20 minutes, and "We moved!" closes it', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await page.goto('/play/echo-song');
  await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
  // round 14: the count lives with the day's play time (lib/wellbeing.ts)
  const key = 'kailia_playtime_v1::child-robot';
  const since = () => page.evaluate(k => Number(JSON.parse(localStorage.getItem(k) ?? '{}').breakMs ?? 0), key);
  // real counting: tapping for ~25 s adds play time
  const start = await since();
  for (let i = 0; i < 6; i++) { await page.mouse.click(5, 300); await page.waitForTimeout(4500); }
  expect(await since(), 'play time counts while the child keeps playing').toBeGreaterThanOrEqual(start + 20_000);
  await expect(page.getByTestId('break-screen'), 'no break before 20 minutes').toHaveCount(0);
  // 19½ minutes in, still tapping: it comes up at the next calm moment
  await page.evaluate(k => {
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...v, breakMs: 19.5 * 60_000, last: Date.now() }));
  }, key);
  const box = page.getByTestId('break-screen');
  for (let i = 0; i < 16 && !(await box.isVisible()); i++) { await page.mouse.click(5, 300); await page.waitForTimeout(4000); }
  await expect(box).toBeVisible({ timeout: 15_000 });
  expect(await since()).toBeGreaterThanOrEqual(20 * 60_000);
  await box.getByRole('button', { name: /We moved/ }).click();
  await expect(box).toHaveCount(0);
  expect(await since(), 'the count starts again after the break').toBeLessThan(60_000);
});
