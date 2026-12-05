import { test, expect, type Page, type Locator } from '@playwright/test';
import { seedFamily, watchErrors, expectFinish, centers, finished, until } from './helpers';

// ── Round 11 on the live link, the way a child and Muse use it ──
// One pass over every round 11 fix on a phone held upright (real finger taps)
// and on Muse's 1919×950 desktop, entering through the reviewers' link.
// With SHOTS=<folder> it saves a picture of each fix for a person to look at.
// Runs in normal CI too, so it stays a working check.

const SIZES = [
  ['phone', { width: 390, height: 844 }, true],
  ['desk', { width: 1919, height: 950 }, false],
] as const;

const SHOTS = process.env.SHOTS;
interface Pt { x: number; y: number }
interface Journey { phase: string; player: Pt; path?: Pt[] }

for (const [name, size, touch] of SIZES) {
  test.describe(`Round 11 on a ${name}`, () => {
    test.use({ viewport: size, hasTouch: touch, isMobile: touch });

    async function shot(page: Page, what: string) {
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${what}.png` });
    }
    async function tap(page: Page, target: Locator) {
      await target.evaluate(e => e.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(250);
      if (!touch) { await target.click({ force: true }); return; }
      const b = (await target.boundingBox())!;
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    }
    async function start(page: Page) {
      const intro = page.getByTestId('game-intro');
      await expect(intro).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(400);
      await tap(page, intro.locator('[data-intro-start] .gf-cta, .gf-cta').first());
      await expect(intro).toHaveCount(0);
    }

    test(`${name}: Quest Library asks a grown-up before another age's shelf (via /go/review)`, async ({ page }) => {
      await page.goto('/go/review');
      await page.waitForURL(/\/play/, { timeout: 30_000 });
      await page.goto('/activities');
      await tap(page, page.getByText('Peek at the whole library'));
      const own = await page.locator('[data-band-button]').evaluateAll(els =>
        els.filter(e => /shelf/i.test(e.textContent ?? '')).map(e => e.getAttribute('data-band-button')));
      const other = ['1', '2', '3', '4'].find(b => !own.includes(b))!;
      await tap(page, page.locator(`[data-band-button="${other}"]`));
      await expect(page.getByTestId('grown-up-check')).toBeVisible();
      await expect(page.locator('[data-other-band]')).toHaveCount(0);
      await page.waitForTimeout(600);
      await shot(page, 'library-gate');
    });

    test(`${name}: Potion Sort plays a whole level without piling up drawings, and fits the screen`, async ({ page }) => {
      test.setTimeout(240_000);
      const errors = watchErrors(page);
      let crashed = false;
      page.on('crash', () => { crashed = true; });
      await page.addInitScript(() => {
        const w = window as unknown as { __webgl: number };
        w.__webgl = 0;
        const orig = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, opts?: unknown) {
          if (/webgl/.test(type)) w.__webgl++;
          return (orig as (t: string, o?: unknown) => RenderingContext | null).call(this, type, opts);
        } as typeof orig;
      });
      const webgl = () => page.evaluate(() => (window as unknown as { __webgl: number }).__webgl);
      await seedFamily(page, { motion: true });
      await page.goto('/play/potion-sort');
      await start(page);
      await page.waitForTimeout(1500);
      const f = (await page.locator('[data-play-field]').boundingBox())!;
      expect(f.width, 'the potion room uses the screen width').toBeGreaterThan(size.width * (touch ? 0.85 : 0.6));
      const atStart = await webgl();
      let sorted = 0, during = 0, shotTaken = false;
      for (let g = 0; g < 500 && !(await finished(page)) && !crashed; g++) {
        const b = await page.evaluate(() => {
          const el = document.querySelector('[data-bottle]');
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { c: el.getAttribute('data-bottle')!, x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        if (!b) { await page.waitForTimeout(120); continue; }
        const [pot] = await centers(page, `[data-pot="${b.c}"]`);
        await page.mouse.move(b.x, b.y); await page.mouse.down();
        await page.mouse.move(pot.x, pot.y - pot.h * 0.3, { steps: 14 }); await page.mouse.up();
        sorted++;
        if (!(await finished(page))) during = (await webgl()) - atStart;
        if (sorted === 4 && !shotTaken) { shotTaken = true; await shot(page, 'potion-sort'); }
      }
      expect(crashed, 'the tab crashed').toBe(false);
      await expectFinish(page, 30_000);
      console.log(`[live potion ${name}] ${sorted} sorted, ${during} new drawing contexts, room ${Math.round(f.width)}×${Math.round(f.height)}`);
      expect(during).toBeLessThanOrEqual(10);
      expect(during).toBeLessThan(sorted);
      expect(errors).toEqual([]);
    });

    test(`${name}: Trail remember lineup waits, Look again works, feelings riddle has a story`, async ({ page }) => {
      test.setTimeout(240_000);
      await seedFamily(page, { motion: true, holdMemory: true });
      await page.goto('/play/trail-walk');
      await start(page);
      await tap(page, page.locator('[data-walk]'));
      const ready = page.locator('[data-remember-ready]');
      await expect(ready).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(7000);
      await expect(ready, 'lineup still up after 7 s').toBeVisible();
      await shot(page, 'trail-remember');
      await tap(page, ready);
      await expect(page.locator('[data-missing-gap]')).toBeVisible();
      await tap(page, page.locator('[data-look-again]'));
      await expect(page.locator('[data-look-again-showing]')).toBeVisible();
      await shot(page, 'trail-look-again');
      await expect(page.locator('[data-missing-gap]')).toBeVisible({ timeout: 8000 });
      const talk = page.getByRole('dialog', { name: 'Your turn to talk' });
      let feelings = false;
      for (let stop = 0; stop < 4 && !feelings; stop++) {
        if (stop > 0) {
          if (await talk.isVisible()) await tap(page, talk.getByRole('button', { name: /Keep going/ }));
          const r = page.locator('[data-remember-ready]'), card = page.locator('[data-challenge-creature]');
          // a child taps Walk again if the first tap came while the path was still moving
          for (let t = 0; t < 6 && !(await r.or(card).isVisible()); t++) {
            await tap(page, page.locator('[data-walk]'));
            await r.or(card).first().waitFor({ timeout: 6000 }).catch(() => {});
          }
          await expect(r.or(card)).toBeVisible({ timeout: 20_000 });
          if (await r.isVisible()) await tap(page, r);
        }
        const card = page.locator('[data-challenge-creature]');
        await expect(card).toBeVisible();
        if (await card.locator('[data-feeling-word]').count()) {
          feelings = true;
          expect((await card.locator('[data-feeling-word]').allInnerTexts()).sort()).toEqual(['Happy', 'Sad']);
          expect(await card.locator('p.text-base').first().innerText()).toMatch(/\w.{15,} How would you feel\?/);
          await shot(page, 'trail-feelings');
        }
        await page.waitForTimeout(1200);
        if (await talk.isVisible()) await tap(page, talk.getByRole('button', { name: /Keep going/ }));
        await tap(page, page.locator('[data-correct="true"]').first());
        await until(async () => /joins the journey/.test(await page.locator('[data-trail-line]').innerText()), 'the friend to join');
        await page.waitForTimeout(1500);
      }
      expect(feelings, 'Trail Level 1 asks a feelings riddle').toBe(true);
    });

    test(`${name}: Journey shows one Kailia picture, and the owl's lineup waits`, async ({ page }) => {
      test.setTimeout(300_000);
      await seedFamily(page, { motion: true, holdMemory: true });
      await page.goto('/play/journey');
      await start(page);
      const state = () => page.evaluate(() => (window as unknown as { __kailia?: { journey?: Journey } }).__kailia?.journey ?? null);
      const kailias = () => page.evaluate(() => [...document.querySelectorAll('img')]
        .filter(i => /kailia/i.test(i.alt) || /\/kailia\//.test(i.src)).map(i => ({ ok: i.complete && i.naturalWidth > 0 })));
      let k = 0, owl = false, battle = false;
      for (let g = 0; g < 600 && !(await finished(page)); g++) {
        const s = await state();
        if (!s) { await page.waitForTimeout(150); continue; }
        if (s.phase === 'starter') { await tap(page, page.locator('.grid-cols-3 button').first()); continue; }
        if (s.phase === 'memoryShow' || s.phase === 'battle') {
          await expect.poll(async () => (await kailias()).filter(p => !p.ok).length, { timeout: 8000 }).toBe(0);
          expect((await kailias()).length, `Kailia pictures during ${s.phase}`).toBeLessThanOrEqual(1);
          if (s.phase === 'memoryShow') {
            if (!owl) {
              owl = true;
              await page.waitForTimeout(7000);
              expect((await state())?.phase, 'owl lineup still up after 7 s').toBe('memoryShow');
              await shot(page, 'journey-owl-remember');
            }
            await tap(page, page.locator('[data-remember-ready]'));
            continue;
          }
          if (!battle) { battle = true; await page.waitForTimeout(800); await shot(page, 'journey-friend'); }
          await tap(page, page.locator('[data-correct="true"]').first());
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
      await page.waitForTimeout(1500);
      await shot(page, 'journey-finish');
      expect(owl && battle).toBe(true);
    });
  });
}
