import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';

// ── Talking mouths on the opening screens (Kelvin 2026-12-17) ──
// "Noel and Kailia's mouths are not moving on the opening and after the
// opening. I want them to move and follow the sentences."
// A tap on "Tap to start" (and later on "Tap to say hi!") makes Kailia say
// "Hi! I'm Kailia." and then Noel his hello. Each one's mouth must open and
// close with their own recording while the other one's stays still, and
// the painted mouth must really change on screen (not only a number).
// Recordings play at a sixth of their speed here, so each mouth shape stays
// long enough to photograph.

const SLOW = 0.15;

async function open(page: Page) {
  await page.addInitScript((slow) => {
    // a robot's page.evaluate counts as a tap for the browser: pretend no one
    // has touched the page yet, like a family opening the app
    Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false, isActive: false }, configurable: true });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (!this.src.startsWith('data:')) { this.playbackRate = slow; this.preservesPitch = false; }
      return play.call(this);
    };
  }, SLOW);
  await page.goto('/?sky=day', { waitUntil: 'load' });
  await page.locator('[data-gate-start]').waitFor();
  await page.waitForTimeout(1500);
}

async function tapCenter(page: Page, selector: string) {
  const box = (await page.locator(selector).first().boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

type Sample = { kailia: number; noel: number };
async function mouths(page: Page): Promise<Sample> {
  return page.evaluate(() => {
    const seen = [...document.querySelectorAll<HTMLElement>('[data-talks]')]
      .filter(e => e.getBoundingClientRect().width > 0 && !e.closest('[data-closing="true"]'));
    const of = (who: string) => Math.max(0, ...seen.filter(e => e.dataset.talks === who).map(e => Number(e.dataset.mouth ?? 0)));
    return { kailia: of('kailia'), noel: of('noel') };
  });
}

/** The mouth area of one character, as a small grey picture. */
async function mouthPicture(page: Page, who: 'kailia' | 'noel') {
  const el = page.locator(`[data-cast-row] [data-talks="${who}"]`);
  const b = (await el.boundingBox())!;
  // the mouth sits about 40% down the portrait, in the middle
  const clip = { x: b.x + b.width * 0.3, y: b.y + b.height * 0.3, width: b.width * 0.4, height: b.height * 0.2 };
  const png = await page.screenshot({ clip });
  return sharp(png).greyscale().resize(40, 20, { fit: 'fill' }).raw().toBuffer();
}
function differs(a: Buffer, b: Buffer) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / a.length;
}

/** Follow the mouths until both have spoken, photographing open and closed mouths. */
async function listen(page: Page, ms: number) {
  const log: Sample[] = [];
  const shots: Record<string, Buffer> = {};
  let prev = '';
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await mouths(page);
    log.push(s);
    const key = `${s.kailia}-${s.noel}`;
    // same reading twice in a row: the shape is held, safe to photograph
    if (key === prev) {
      for (const who of ['kailia', 'noel'] as const) {
        const other = who === 'kailia' ? s.noel : s.kailia;
        if (other !== 0) continue;
        if (s[who] >= 4 && !shots[`${who}-open`]) shots[`${who}-open`] = await mouthPicture(page, who);
        if (s[who] === 1 && !shots[`${who}-shut`]) shots[`${who}-shut`] = await mouthPicture(page, who);
      }
    }
    prev = key;
    if (log.length > 20 && log.slice(-15).every(x => !x.kailia && !x.noel) && log.some(x => x.noel)) break;
    await page.waitForTimeout(40);
  }
  return { log, shots };
}

function expectConversation(log: Sample[], shots: Record<string, Buffer>) {
  // Kailia talks first, then Noel, never both at once
  expect(log.some(s => s.kailia && s.noel), 'both mouths moving at once').toBe(false);
  const firstK = log.findIndex(s => s.kailia > 0), firstN = log.findIndex(s => s.noel > 0);
  expect(firstK, "Kailia's mouth never moved").toBeGreaterThanOrEqual(0);
  expect(firstN, "Noel's mouth never moved").toBeGreaterThanOrEqual(0);
  expect(firstK).toBeLessThan(firstN);
  // each mouth follows the words: several shapes, opening wide and closing again
  for (const who of ['kailia', 'noel'] as const) {
    const lv = new Set(log.map(s => s[who]).filter(Boolean));
    expect(lv.size, `${who}'s mouth used only ${[...lv]}`).toBeGreaterThanOrEqual(3);
    expect(lv.has(1), `${who}'s mouth never closed between words`).toBe(true);
    expect([...lv].some(l => l >= 4), `${who}'s mouth never opened wide`).toBe(true);
    // ...and the painted mouth on screen really changes
    expect(shots[`${who}-open`], `no open mouth photographed for ${who}`).toBeTruthy();
    expect(shots[`${who}-shut`], `no closed mouth photographed for ${who}`).toBeTruthy();
    expect(differs(shots[`${who}-open`], shots[`${who}-shut`]), `${who}'s open and closed mouths look the same`).toBeGreaterThan(2);
  }
  // when they are done, both mouths rest
  expect(log.at(-1)).toEqual({ kailia: 0, noel: 0 });
}

test('Tap to start: Kailia then Noel say hi, each mouth following the words', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page);
  const before = await mouths(page);
  expect(before).toEqual({ kailia: 0, noel: 0 });
  await tapCenter(page, '[data-gate-start]');
  await page.locator('[data-lantern-gate]').waitFor({ state: 'detached' });
  const { log, shots } = await listen(page, 90_000);
  expectConversation(log, shots);
});

test('Tap to say hi: they say hi again, mouths moving', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  await tapCenter(page, '[data-gate-start]');
  await page.locator('[data-lantern-gate]').waitFor({ state: 'detached' });
  await listen(page, 90_000); // the first hello, to the end
  await page.locator('[data-tagline-card]').scrollIntoViewIfNeeded();
  await tapCenter(page, 'button[aria-label*="Noel"]');
  const { log, shots } = await listen(page, 90_000);
  expectConversation(log, shots);
});
