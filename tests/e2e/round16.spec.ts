import { test, expect, type Page, type Locator } from '@playwright/test';
import { seedFamily, startGame, hook, clearHook, watchErrors } from './helpers';
import { openJump } from '../look/helpers';
import { LANDS, BONUS_LANDS } from '../../lib/adventure';
import { teaPlan } from '../../lib/teaParty';

// ── Round 16 QA (2026-12-09): Tea Party level 6 "The Sunny Picnic" ──
// Muse-style review on the live build. Each check here plays the way the
// reviewer and a child do: real touch taps on a phone, or slow clicks on a
// 1919×950 computer screen, motion on.

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

async function press(l: Locator, touch: boolean) {
  if (touch) await l.tap(); else await l.click();
}

/** the box of an element, which must be inside the play field */
async function inField(page: Page, sel: string) {
  const field = (await page.locator('[data-play-field]').boundingBox())!;
  const b = (await page.locator(sel).first().boundingBox())!;
  return b.x >= field.x - 1 && b.y >= field.y - 1 && b.x + b.width <= field.x + field.width + 1 && b.y + b.height <= field.y + field.height + 1;
}

// 1 (P0) · after kind words there is always a clear Continue, and the whole
//          feedback area (Noel's bubble, Noel himself) continues too.
// 3, 7  · the picture shows what the words say before the child chooses.
// 8     · the friend's hint button is there on question AND feedback screens.
test('round 16: Tea Party level 6 on a phone, finger taps: Continue on every feedback screen, scene matches the words', async ({ browser }) => {
  test.setTimeout(180_000);
  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await seedFamily(page, { levels: { 'tea-party': 6 }, ageMonths: 96, motion: true });
  await startGame(page, '/play/tea-party');
  const plan = teaPlan(6);
  expect(plan.moments.map(m => m.id)).toEqual(['please-koala', 'please-hedgehog', 'share-bunny', 'thanks-swan']);
  const hint = page.getByRole('button', { name: 'Ask Flick for a hint' });
  for (let r = 0; r < plan.moments.length; r++) {
    const m = plan.moments[r];
    const h = await hook<{ moment: string; at: number }>(page, 'teaParty');
    expect(h.moment).toBe(m.id);
    await clearHook(page, 'teaParty');
    // the guest stands fully in the scene right away (no waiting on timers)
    await page.waitForTimeout(1300);
    expect(await inField(page, `[data-story-friend="${m.who}"]`), `${m.id}: the guest is cut off`).toBe(true);
    // what the words talk about is drawn
    for (const id of m.hold ?? []) await expect(page.locator(`[data-held="${id}"][data-held-by="guest"]`).first()).toBeVisible();
    await expect(page.locator('[data-held][data-held-by="guest"]')).toHaveCount((m.hold ?? []).length);
    await expect(page.locator('[data-held][data-held-by="kailia"]')).toHaveCount((m.mine ?? []).length);
    for (const sel of ['[data-held]']) if (await page.locator(sel).count()) expect(await inField(page, sel)).toBe(true);
    await expect(hint).toHaveCount(1);
    // the kind words
    await page.waitForTimeout(700); // a child reads (or hears) the choices
    await press(page.locator('[data-kind="kind"]'), true);
    const cont = page.locator('[data-continue]');
    await expect(cont).toBeVisible({ timeout: 1500 });
    await expect(cont).toContainText('Continue');
    await expect(cont).toBeInViewport();
    // (it bounces in, so measure once it has settled)
    await expect.poll(async () => (await cont.boundingBox())!.height, { timeout: 2000 }).toBeGreaterThanOrEqual(56);
    await expect(hint, 'the hint button is gone on the feedback screen').toHaveCount(1);
    // nothing moves on by itself: the child decides when (6 s later, still here)
    await page.waitForTimeout(r === 0 ? 6000 : 1200);
    await expect(cont).toBeVisible();
    // round 2: Noel's bubble continues; round 3: tapping Noel himself; else the button
    if (r === 1) await press(page.locator('[data-guide]'), true);
    else if (r === 2) await press(page.locator('[data-noel-box] > :first-child'), true);
    else await press(cont, true);
    const talk = page.getByRole('dialog', { name: 'Say it out loud' });
    if (r === 0 && await talk.isVisible().catch(() => false)) await talk.getByText('Keep going').tap().catch(() => {});
  }
  // the party: the same Continue goes to the party screen
  await expect(page.locator('[data-continue]')).toBeVisible();
  await press(page.locator('[data-continue]'), true);
  await expect(page.getByTestId('game-finish')).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

// 3, 7 · the honey jar and Kailia's two cookies, by name
test('round 16: "Hedgehog has the honey jar" shows the jar in his paws; "Kailia has two" shows two cookies', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1919, height: 950 });
  await seedFamily(page, { levels: { 'tea-party': 6 }, ageMonths: 96, motion: true });
  await startGame(page, '/play/tea-party');
  for (let r = 0; r < 3; r++) {
    const h = await hook<{ moment: string }>(page, 'teaParty');
    await clearHook(page, 'teaParty');
    await page.waitForTimeout(1300);
    if (h.moment === 'please-hedgehog') {
      await expect(page.locator('[data-held="honey"][data-held-by="guest"]')).toBeVisible();
      expect(await inField(page, '[data-story-friend="hedgehog"]')).toBe(true);
    }
    if (h.moment === 'share-bunny') await expect(page.locator('[data-held="cookie"][data-held-by="kailia"]')).toHaveCount(2);
    await page.locator('[data-kind="kind"]').click();
    if (h.moment === 'share-bunny') {
      // one cookie goes to Bunny
      await expect(page.locator('[data-held="cookie"][data-held-by="guest"]')).toHaveCount(1, { timeout: 3000 });
    }
    await page.locator('[data-continue]').click();
    const talk = page.getByRole('dialog', { name: 'Say it out loud' });
    if (r === 0 && await talk.isVisible().catch(() => false)) await talk.getByText('Keep going').click().catch(() => {});
  }
});

// 2 (P0) · every "Hear it" plays exactly its own line, and a new tap stops
//          what was playing (and the choices being read out in a row)
test('round 16: "Hear it" plays only its own words, never another choice, never two at once', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1919, height: 950 });
  await page.addInitScript(() => {
    const w = window as unknown as { __clips: { t: number; src: string }[] };
    w.__clips = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.__clips.push({ t: performance.now(), src: this.src || this.currentSrc });
      // the voice player is not in the page, so tell the page when a clip ends
      if (!(this as unknown as { __ends?: boolean }).__ends) {
        (this as unknown as { __ends?: boolean }).__ends = true;
        this.addEventListener('ended', () => window.dispatchEvent(new Event('clip-ended')));
      }
      return play.call(this);
    };
  });
  // age 4: a pre-reader, so Noel reads every choice out after the question
  await seedFamily(page, { levels: { 'tea-party': 6 }, ageMonths: 48 });
  await startGame(page, '/play/tea-party');
  await hook(page, 'teaParty');
  const manifest = await page.evaluate(() => fetch('/voice/manifest.json').then(r => r.json())) as Record<string, string>;
  const key = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9']+/g, ' ').trim();
  const filesFor = (text: string) => (text.match(/[^.!?]+[.!?]*/g) ?? [text]).map(s => manifest[key(s)]).filter(Boolean);
  const texts = await page.locator('[data-opt]').allTextContents();
  const clean = texts.map(t => t.replace(/[“”]/g, '').trim());
  const clipsSince = (t0: number) => page.evaluate(t => (window as unknown as { __clips: { t: number; src: string }[] }).__clips.filter(c => c.t >= t).map(c => c.src.split('/').pop()!), t0);
  const noelOnly = (srcs: string[]) => srcs.filter(s => !/^pets|sounds/.test(s));
  // wait until Noel is reading the choices out (the question is done)
  await expect.poll(async () => (await page.locator('.tp-reading').count()), { timeout: 20_000 }).toBeGreaterThan(0);
  for (const pick of [2, 0, 1]) {
    const mine = filesFor(clean[pick]);
    expect(mine.length, `"${clean[pick]}" has a recording`).toBeGreaterThan(0);
    const t0 = await page.evaluate(() => performance.now());
    await page.locator(`[data-hear="${pick}"]`).click();
    await page.waitForTimeout(4500);
    const played = noelOnly(await clipsSince(t0)).filter(f => /\.(mp3|wav|ogg|m4a)$/.test(f));
    expect(played.length, `tapping Hear it on "${clean[pick]}" played nothing`).toBeGreaterThan(0);
    for (const f of played) expect(mine, `Hear it on "${clean[pick]}" also played ${f}`).toContain(f);
    // only that choice lights up as "being read"
    await expect(page.locator('.tp-reading')).toHaveCount(0);
  }
  // The reviewer's case: Noel had just finished reading a choice out and the
  // child tapped that choice's Hear it in the short breath before the next
  // one. The chain then read the NEXT choice over it ("Here, Bunny…" played
  // "You can watch me eat them."). Tap in exactly that breath, every time.
  await page.locator('[data-guide]').click(); // Noel reads the question and the choices again
  for (let round = 0; round < 2; round++) {
    const tapped = await page.evaluate(() => new Promise<{ i: string; t: number }>(resolve => {
      const w = window as unknown as { __clips: { t: number }[] };
      const onEnd = () => {
        const endedAt = performance.now();
        // 220 ms after a clip ended: if no next sentence of the same line has
        // started, this is the breath between two choices; tap that choice's
        // Hear it there
        setTimeout(() => {
          const el = document.querySelector('.tp-reading');
          if (!el || w.__clips.some(c => c.t > endedAt)) return;
          window.removeEventListener('clip-ended', onEnd);
          const i = el.getAttribute('data-opt')!;
          const t = performance.now();
          document.querySelector<HTMLButtonElement>(`[data-hear="${i}"]`)!.click();
          resolve({ i, t });
        }, 220);
      };
      window.addEventListener('clip-ended', onEnd);
    }));
    await page.waitForTimeout(4500);
    const after = noelOnly(await clipsSince(tapped.t)).filter(f => /\.(mp3|wav|ogg|m4a)$/.test(f));
    expect(after.length).toBeGreaterThan(0);
    for (const f of after) expect(filesFor(clean[Number(tapped.i)]), `Hear it on "${clean[Number(tapped.i)]}" (tapped right after it was read) played ${f}`).toContain(f);
    await page.locator('[data-guide]').click();
  }
  // two taps in a row: the second stops the first, and only the second plays after it
  await page.locator('[data-hear="0"]').click();
  await page.waitForTimeout(150);
  const t1 = await page.evaluate(() => performance.now());
  await page.locator('[data-hear="1"]').click();
  await page.waitForTimeout(4500);
  const after = noelOnly(await clipsSince(t1)).filter(f => /\.(mp3|wav|ogg|m4a)$/.test(f));
  for (const f of after) expect(filesFor(clean[1])).toContain(f);
  const playing = await page.evaluate(() => [...document.querySelectorAll('audio')].filter(a => !a.paused).length);
  expect(playing).toBeLessThanOrEqual(1);
});

// 4, 5, 6 · back on the map after a game: the one list of land names, the
//          greeting counts the lands really there, and no pet pop-up
test('round 16: back on the map after a game: one set of land names, the right count, no pop-up by itself', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1919, height: 950 });
  await openJump(page, '/go/review');
  await page.waitForTimeout(2500);
  // a fresh visit: the daily pet may say hello once (Kelvin's daily pop-up); close it
  const pet = page.getByRole('dialog', { name: 'Your pet friend' });
  if (await pet.isVisible().catch(() => false)) await page.keyboard.press('Escape');
  const expected = [...LANDS, ...BONUS_LANDS].map(l => l.mapLabel ?? l.name);
  const labels = async () => (await page.locator('[data-island]:visible > span.whitespace-nowrap').allTextContents()).map(t => t.trim());
  const first = await labels();
  expect(first).toEqual(expected);
  await expect(page.locator('[data-map-sub]')).toContainText('eight magical lands');
  // play Tea Party to its party, then back to the map
  await page.goto('/play/tea-party');
  await page.getByRole('dialog', { name: 'Tap to start' }).click({ force: true, timeout: 15_000 }).catch(() => {});
  await expect(page.getByTestId('game-intro')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.locator('[data-testid="game-intro"] .gf-cta').first().click({ force: true });
  for (let i = 0; i < 80 && !(await page.getByTestId('game-finish').isVisible()); i++) {
    const talk = page.getByRole('dialog', { name: 'Say it out loud' });
    const kg = talk.getByRole('button', { name: /Keep going/ }); // not the "let's keep going" thanks line, which vanishes
    if (await kg.isVisible().catch(() => false)) await kg.click();
    else if (await talk.isVisible().catch(() => false)) { /* Kailia says thanks, then the game goes on */ }
    else if (await page.locator('[data-continue]').isVisible()) await page.locator('[data-continue]').click();
    else if (await page.locator('[data-kind="kind"]:not([disabled])').isVisible()) await page.locator('[data-kind="kind"]').click();
    await page.waitForTimeout(700);
  }
  await page.getByTestId('game-finish').getByText('Back to the map').click();
  await page.waitForURL(u => u.pathname === '/play');
  for (let k = 0; k < 3; k++) {
    await page.waitForTimeout(2000);
    await expect(pet, 'the pet egg popped up by itself after the game').toHaveCount(0);
    expect(await labels()).toEqual(expected);
  }
  await expect(page.locator('[data-map-sub]')).toContainText('eight magical lands');
  // the egg still opens when it is tapped
});

test('round 16: the first map of a visit still gets the daily pet hello (only the return is quiet)', async ({ page }) => {
  await seedFamily(page);
  await page.goto('/play');
  await expect(page.getByRole('dialog', { name: 'Your pet friend' })).toBeVisible({ timeout: 15_000 });
});

// 9 · Owl's Tower with an earlier land unfinished (the reviewer had one Story
//     Keepers quest left): the games are plainly open, never "isn't finished"
test('round 16: Owl\'s Tower with Story Keepers unfinished says its games are open', async ({ page }) => {
  await page.setViewportSize({ width: 1919, height: 950 });
  await seedFamily(page);
  // every land played, except one Story Keepers quest
  const played: Record<string, string[]> = {};
  for (const l of LANDS) played[l.id] = l.quests.map(q => q.href);
  played['story-keepers'] = played['story-keepers'].slice(0, -1);
  await page.addInitScript(p => {
    if (!sessionStorage.getItem('r16-progress')) {
      sessionStorage.setItem('r16-progress', '1');
      localStorage.setItem('kailia_adventure_v1::child-robot', JSON.stringify({ played: p, celebrated: Object.keys(p) }));
    }
  }, played);
  await page.goto('/play');
  await page.waitForTimeout(2500);
  const pet = page.getByRole('dialog', { name: 'Your pet friend' });
  if (await pet.isVisible().catch(() => false)) { await page.keyboard.press('Escape'); await expect(pet).toHaveCount(0); }
  const island = page.locator('[data-land="owls-tower"]:visible').first();
  const box = page.getByRole('dialog', { name: "Owl's Tower" });
  await island.click({ force: true });
  // Kailia walks there, then the card opens (a second tap opens it at once)
  await page.waitForTimeout(600);
  if (!(await box.isVisible())) await island.click({ force: true });
  await expect(box).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('owls-tower.png') });
  await expect(box).toContainText('All the games here are open!');
  await expect(box).toContainText('Story Keepers also has 1 more quest whenever you like.');
  await expect(box).not.toContainText(/isn.t finished/);
  // the quests here really are open: each one's button plays it (not a lock)
  const quests = box.locator('a[href^="/play/"], a[href="/upgrade"]');
  expect(await quests.count()).toBeGreaterThan(0);
  for (const q of await quests.all()) {
    const href = await q.getAttribute('href');
    const text = (await q.textContent()) ?? '';
    if (href === '/upgrade') expect(text).toContain('Premium'); // a plan lock says so, never "Play!"
    else expect(text).toMatch(/Play!|Again!/);
  }
});

// 10 · the talking moment never suggests the app listens
test('round 16: "Say it out loud!" never implies the app hears the child', async ({ page }) => {
  await openJump(page, '/go/talk?place=tea-party&age=5');
  const talk = page.getByRole('dialog', { name: 'Say it out loud' });
  await expect(talk).toBeVisible({ timeout: 20_000 });
  await expect(talk).toContainText('The app does not listen or record.');
  await expect(talk).not.toContainText(/hearing you|I heard|listening/i);
  for (const w of await talk.locator('.tm-waves').all()) await expect(w).toBeHidden();
  await talk.getByText('Keep going').click();
  await expect(talk).not.toContainText(/hearing you|I heard/i);
});

// 11 · Kailia and Noel blink (and breathe), also with Reduce motion on
for (const still of [false, true]) {
  test(`round 16: Kailia and Noel blink in Tea Party${still ? ' (Reduce motion on: blink only)' : ''}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1919, height: 950 });
    if (still) await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedFamily(page, { levels: { 'tea-party': 6 }, ageMonths: 96, motion: !still });
    await startGame(page, '/play/tea-party');
    await hook(page, 'teaParty');
    await page.waitForTimeout(2500);
    // Noel's picture beside his speech bubble
    const noel = page.locator('div:has(> [data-guide]) > :first-child');
    const kailia = page.locator('[data-actor="Kailia"]');
    // A blink lasts about 0.2 s, every 2½–5½ s (meshRig.ts). Each character is watched on its own, back to
    // back, for up to 20 s, stopping at the first change. Pictures are of the spot each one stands in: an
    // element screenshot waits for a moving character to hold still before scrolling to it, which never
    // happens on a slow check machine with motion on.
    const shot = async (l: typeof noel) => {
      const b = await l.boundingBox();
      if (!b) throw new Error('character not on screen');
      return (await page.screenshot({ animations: 'allow', clip: b })).toString('base64');
    };
    await noel.scrollIntoViewIfNeeded(); await kailia.scrollIntoViewIfNeeded();
    const changes = async (who: typeof noel) => {
      const seen = new Set<string>();
      const until = Date.now() + 20_000;
      while (Date.now() < until && seen.size < 2) seen.add(await shot(who));
      return seen.size;
    };
    expect(await changes(noel), 'Noel never moved or blinked in 20 s').toBeGreaterThan(1);
    expect(await changes(kailia), 'Kailia never moved or blinked in 20 s').toBeGreaterThan(1);
  });
}
