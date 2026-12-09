import { test, expect, type Page } from '@playwright/test';
import { seedFamily, watchErrors, CHILD_ID } from './helpers';
import { demoHome } from '../../lib/home/engine';

// Kailia's Home, the forever garden (Kelvin, 2026-11-27: "almost a forever
// game", her house on the map). The robot plays one round of everything a
// child can do there, on a phone held upright and sideways, with one tap
// each, and listens to who talks.

const SIZES = [
  { name: 'upright', width: 390, height: 844 },
  { name: 'sideways', width: 844, height: 390 },
];

async function seedHome(page: Page) {
  const world = {
    v: 1, grownUp: { challenge: 'auto', hints: 'auto', tapToMove: false },
    garden: { quest: { questId: 'lost-star-ball', done: ['notice', 'water', 'bridge', 'search', 'give'], counts: {}, complete: true }, ladybugs: [], stickers: ['star-ball'], finished: 1 },
    home: demoHome(Date.now()),
  };
  await page.addInitScript(({ world, key }) => {
    if (sessionStorage.getItem('home-seeded')) return;
    sessionStorage.setItem('home-seeded', '1');
    localStorage.setItem(key, JSON.stringify(world));
    // sound on, and note every clip and every line the device voice reads
    localStorage.setItem('kailia_a11y_v1', JSON.stringify({ musicOn: false, volume: 1, reducedMotion: true }));
  }, { world, key: `kailia_world_v1::${CHILD_ID}` });
  await page.addInitScript(() => {
    const w = window as unknown as { __clips: string[]; __spoken: string[] };
    w.__clips = []; w.__spoken = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) { w.__clips.push(this.src || this.currentSrc); return play.call(this); };
    const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { if (u.text.trim()) w.__spoken.push(u.text); speak(u); };
  });
}

const basketCount = async (page: Page) => Number((await page.getByRole('button', { name: /^Basket:/ }).getAttribute('aria-label'))!.match(/(\d+) picked/)![1]);

for (const size of SIZES) {
  test.describe(`Kailia's Home on a phone held ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: true, isMobile: true });

    test('plant, water, pick, pull a weed, cook, feed the friend and grant a wish, in the right voices', async ({ page }) => {
      const errors = watchErrors(page);
      await seedFamily(page, { buddy: 'turtle' });
      await seedHome(page);
      await page.goto('/play/garden');
      await expect(page.locator('[data-home-game]')).toBeVisible({ timeout: 30_000 });

      // every bed is whole on the screen and big enough for a finger
      const beds = page.locator('[data-bed]');
      for (const b of await beds.all()) {
        const r = (await b.boundingBox())!;
        expect(r.width, 'a garden bed is big enough to tap').toBeGreaterThanOrEqual(56);
        expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= size.width + 1 && r.y + r.height <= size.height + 1, 'a garden bed is on the screen').toBe(true);
      }

      // pick what's ripe
      const before = await basketCount(page);
      await page.locator('[data-stage="ripe"]').first().tap();
      await expect.poll(() => basketCount(page)).toBe(before + 1);
      // water the thirsty one
      const thirsty = page.locator('[data-stage="thirsty"]').first();
      const which = await thirsty.getAttribute('data-bed');
      await thirsty.tap();
      await expect(page.locator(`[data-bed="${which}"]`)).toHaveAttribute('data-stage', /sprout|leafy/);
      // pull the weed
      const weed = page.locator('[data-stage="weed"]').first();
      const w = await weed.getAttribute('data-bed');
      await weed.tap();
      await expect(page.locator(`[data-bed="${w}"]`)).toHaveAttribute('data-stage', 'empty');
      // plant in it
      await page.locator(`[data-bed="${w}"]`).tap();
      await page.locator('[data-seed="strawberry"]').tap();
      await expect(page.locator(`[data-bed="${w}"]`)).toHaveAttribute('data-stage', 'thirsty');

      // cook Carrot Crunch: five stirs, then give it to Shelly
      await page.locator('[data-home-kitchen]').tap();
      await page.locator('[data-recipe="carrot-sticks"] button').tap();
      for (let i = 0; i < 5; i++) await page.locator('[data-stir]').tap();
      await page.getByRole('button', { name: 'Give it to Shelly' }).tap();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.locator('[data-home-bowl]')).toHaveAttribute('aria-label', /full/);
      // Shelly says thank you in her own voice
      await expect.poll(() => page.evaluate(() => (window as unknown as { __clips: string[] }).__clips.some(c => c.includes('/voice/pets/shelly/'))), { timeout: 5000 }).toBe(true);

      // grant a wish (the board asks for 2 carrots; the basket has enough after picking)
      await page.locator('[data-bed]').first().waitFor();
      await page.locator('[data-home-wishes]').tap();
      const give = page.locator('[data-wish] button:not([disabled])').first();
      if (await give.count()) {
        const granted = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).home.wishesGranted, `kailia_world_v1::${CHILD_ID}`);
        await give.tap();
        await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k)!).home.wishesGranted, `kailia_world_v1::${CHILD_ID}`)).toBe(granted + 1);
      }

      // voices: Noel's recordings and Shelly's own; nothing read by the phone
      await page.waitForTimeout(1500);
      const { clips, spoken } = await page.evaluate(() => {
        const x = window as unknown as { __clips: string[]; __spoken: string[] };
        return { clips: x.__clips.filter(c => !c.startsWith('data:')), spoken: x.__spoken };
      });
      expect(spoken, 'no line was read by the device voice').toEqual([]);
      expect(clips.some(c => /\/voice\/[0-9a-f]+\.mp3/.test(c)), 'Noel spoke in his recorded voice').toBe(true);
      expect(clips.filter(c => /\/voice\/pets\/(?!shelly)/.test(c))).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test('the map shows Kailia\'s house, and it opens her home', async ({ page }) => {
  await seedFamily(page);
  // the friend's once-a-day pet moment can pop up over the map first; a
  // child closes it (Escape / the X), then taps the house
  const pet = page.getByRole('dialog', { name: 'Your pet friend' });
  await page.addLocatorHandler(pet, async () => {
    await page.keyboard.press('Escape');
    await expect(pet).toHaveCount(0);
  });
  await page.goto('/play');
  const house = page.locator('[data-home-house]:visible').first();
  await expect(house).toBeVisible({ timeout: 30_000 });
  await house.click();
  await expect(page).toHaveURL(/\/play\/garden/);
});
