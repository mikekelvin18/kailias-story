import { test, expect, type Page, type Locator } from '@playwright/test';
import { seedFamily, watchErrors } from './helpers';

// Kailia's Garden, The Lost Star Ball (Kelvin, 2026-11-27: "what a mess").
// He heard the wrong voices, could hardly see the gold spots for the stones,
// had to press bushes several times, and the camera showed too little of
// what was ahead. This robot plays the whole quest on a phone the way a
// child would: it only taps things that are really on the screen, ONE tap
// each, and it listens to who is talking.

const SIZES = [
  { name: 'upright', width: 390, height: 844 },
  { name: 'sideways', width: 844, height: 390 },
];

async function listen(page: Page) {
  await page.addInitScript(() => {
    // sound on (seedFamily turns it off), and note every clip and device line
    localStorage.setItem('kailia_a11y_v1', JSON.stringify({ musicOn: false, volume: 1, reducedMotion: true }));
    const w = window as unknown as { __clips: string[]; __spoken: string[] };
    w.__clips = []; w.__spoken = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) { w.__clips.push(this.currentSrc || this.src); return play.call(this); };
    const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { if (u.text.trim()) w.__spoken.push(u.text); speak(u); };
  });
}

/** one finger tap on the middle of a thing; fails if it isn't on the screen */
async function tapOnScreen(page: Page, thing: Locator, what: string) {
  const vp = page.viewportSize()!;
  const box = await thing.boundingBox();
  expect(box, `${what} is drawn`).toBeTruthy();
  const x = box!.x + box!.width / 2, y = box!.y + box!.height * 0.6;
  expect(x > 0 && x < vp.width && y > 0 && y < vp.height, `${what} is on the screen (at ${Math.round(x)}, ${Math.round(y)})`).toBe(true);
  await page.touchscreen.tap(x, y);
}

for (const size of SIZES) {
  test.describe(`garden on a phone held ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: true, isMobile: true });

    test('the whole quest plays with one tap per thing, in the right voices', async ({ page }) => {
      const errors = watchErrors(page);
      await seedFamily(page, { buddy: 'turtle' });
      await listen(page);
      await page.goto('/play/garden');

      const help = page.getByRole('button', { name: "Let's help!" });
      await expect(help).toBeVisible({ timeout: 30_000 });
      await help.click();

      // water Sunny: one tap on the can (the arrow points at it)
      const can = page.getByRole('button', { name: 'Watering can' });
      await expect(can).toBeEnabled({ timeout: 15_000 });
      await expect(page.locator('[data-next-arrow]')).toBeVisible();
      await tapOnScreen(page, can, 'the watering can');
      await expect(page.getByText('Build a bridge')).toBeVisible({ timeout: 15_000 });

      // the gold spots: big enough to see, and inside the stream on screen
      const spots = page.locator('[data-stone-spot]');
      await expect(spots.first()).toBeVisible({ timeout: 10_000 });
      const spotBoxes = () => spots.evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { w: r.width, x: r.x + r.width / 2 }; }));
      // once Kailia reaches the bank, the camera shows every spot
      await expect.poll(async () => (await spotBoxes()).every(b => b.x > 0 && b.x < size.width), { timeout: 6000, message: 'every gold spot is on the screen' }).toBe(true);
      for (const b of await spotBoxes()) expect(b.w, 'a gold spot is at least 44 px wide').toBeGreaterThanOrEqual(44);
      // build the bridge: one tap per stone
      for (let i = 0; i < 6; i++) {
        const stone = page.locator('button[aria-label="Stepping stone"]:not([aria-disabled])');
        if (!(await stone.count())) break;
        await tapOnScreen(page, stone.first(), `stone ${i + 1}`);
        await page.waitForTimeout(500);
      }
      await expect(page.getByText('Find the star ball')).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(2500); // Kailia crosses and the camera looks ahead

      // the camera looks ahead: at least two bushes are on the screen
      const bushes = page.locator('button[aria-label="Bush"]');
      const onScreen = async () => (await bushes.evaluateAll((els, w) => els.filter(e => { const r = e.getBoundingClientRect(); const x = r.x + r.width / 2; return x > 0 && x < w; }).length, size.width));
      expect(await onScreen(), 'bushes ahead are in view').toBeGreaterThanOrEqual(2);

      // search: every tap on a bush shakes it at once; the ball turns up
      const give = page.getByRole('button', { name: /Give the star ball/ });
      const searching = page.getByText('Find the star ball');
      for (let i = 0; i < 8 && (await searching.count()); i++) {
        const before = await bushes.count();
        let tapped = false;
        for (let j = 0; j < before && !tapped; j++) {
          const b = await bushes.nth(j).boundingBox();
          if (b && b.x + b.width / 2 > 0 && b.x + b.width / 2 < size.width) {
            await tapOnScreen(page, bushes.nth(j), `bush ${j + 1}`);
            tapped = true;
          }
        }
        expect(tapped, 'a bush to look in is on the screen').toBe(true);
        // one tap is enough: the bush is searched (or the ball found) right away
        await expect.poll(async () => (await bushes.count()) < before || !(await searching.count()), { timeout: 1500 }).toBe(true);
        await page.waitForTimeout(1200);
      }
      await expect(searching).toHaveCount(0);
      await expect(give).toHaveCount(1, { timeout: 10_000 });
      await page.waitForTimeout(1200);
      await tapOnScreen(page, give, 'Shelly (to give back the ball)');
      await expect(page.getByRole('dialog', { name: 'Quest complete' })).toBeVisible({ timeout: 15_000 });

      // voices: Noel from his recordings, Shelly from HER recordings, and
      // nothing read by the phone's own voice
      const { clips, spoken } = await page.evaluate(() => {
        const w = window as unknown as { __clips: string[]; __spoken: string[] };
        return { clips: w.__clips.filter(c => !c.startsWith('data:')), spoken: w.__spoken };
      });
      expect(spoken, 'no line was read by the device voice').toEqual([]);
      expect(clips.some(c => /\/voice\/[0-9a-f]+\.mp3/.test(c)), 'Noel spoke in his recorded voice').toBe(true);
      expect(clips.some(c => c.includes('/voice/pets/shelly/')), 'Shelly spoke in her own recorded voice').toBe(true);
      expect(clips.filter(c => /\/voice\/pets\/(?!shelly)/.test(c)), 'no other friend\'s voice').toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}
