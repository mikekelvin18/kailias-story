import { test, expect, type Page, type Browser } from '@playwright/test';
import sharp from 'sharp';

// ── The Lantern Gate, the app's first screen (Kelvin 2026-12-10) ──
// Kelvin's own checklist, one check each, day and night, phone upright
// (390 px wide) and sideways:
//  - the first frame is fully bright, no dark screen at any point (also not
//    while the page loads or during the tap);
//  - the lantern glow is subtle and warm and never covers the characters;
//  - Kailia and Noel are fully visible within the first second;
//  - "Tap to start" is the only action on screen 1, large and easy to tap
//    (the footer "Try one game first, no sign-up" sits at the very bottom);
//  - the tagline card says exactly what Kelvin wrote, then Noel's
//    "Tap to say hi!", then "Start the adventure", footer still there;
//  - no medical or developmental-assessment claims on either screen;
//  - nothing clipped.

const SIZES = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'phone sideways', width: 844, height: 390 },
];
const CLAIMS = /diagnos|assess|clinic|therap|medical|disorder|delay|screening|milestone|evaluat/i;

async function open(browser: Browser, sky: string, s: { width: number; height: number }) {
  const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  // a robot's page.evaluate counts as a "tap" for the browser; pretend no
  // one has touched the page yet, like a family opening the app
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false, isActive: false }, configurable: true });
  });
  return { ctx, page };
}

/** Mean brightness (0-255) of what is on screen right now. */
async function brightness(page: Page): Promise<number> {
  // the very first frames: the browser may not have painted anything yet
  let shot: Buffer | null = null;
  for (let i = 0; i < 40 && !shot; i++) shot = await page.screenshot().catch(() => null) ?? (await page.waitForTimeout(25), null);
  const { channels } = await sharp(shot!).stats();
  return 0.2126 * channels[0].mean + 0.7152 * channels[1].mean + 0.0722 * channels[2].mean;
}

for (const sky of ['night', 'day'] as const) {
  for (const s of SIZES) {
    test(`Lantern Gate ${sky}, ${s.name}: Kelvin's checklist`, async ({ browser }) => {
      const { ctx, page } = await open(browser, sky, s);

      // ── first frames, while the page is still loading ──
      const early: number[] = [];
      await page.goto(`/?sky=${sky}`, { waitUntil: 'commit' });
      early.push(await brightness(page));
      await page.waitForLoadState('domcontentloaded');
      early.push(await brightness(page));
      const gate = page.getByRole('dialog', { name: 'Tap to start' });
      await expect(gate).toBeVisible({ timeout: 20_000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1200);
      const full = await brightness(page);
      for (const b of early) expect(b, `a loading frame is darker (${b.toFixed(0)}) than the finished scene (${full.toFixed(0)})`).toBeGreaterThanOrEqual(full * 0.8);
      expect(full, 'the scene itself is bright').toBeGreaterThan(sky === 'day' ? 110 : 60);

      // ── Kailia and Noel: fully visible within the first second on screen ──
      // read off the fade itself (when it started on screen + its length), so
      // a busy test machine's slow checking can't blur the answer
      const t = await page.evaluate(() => {
        const ends = [...document.querySelectorAll('[data-lantern-gate] .ks-cast-glow')].map(n => {
          const a = n.getAnimations().find(x => (x as CSSAnimation).animationName === 'ks-cast-in');
          if (!a || a.startTime == null) return null;
          const tm = a.effect!.getComputedTiming();
          return Number(a.startTime) + Number(tm.endTime);
        });
        const paint = performance.getEntriesByName('first-paint')[0]?.startTime ?? 0;
        return { ends, paint };
      });
      expect(t.ends.length, 'Kailia and Noel are on the first screen').toBe(2);
      for (const e of t.ends) {
        expect(e, 'Kailia and Noel fade in').not.toBeNull();
        expect(e! - t.paint, 'Kailia and Noel fully visible within the first second of the screen showing').toBeLessThan(1000);
      }

      const m = await page.evaluate(() => {
        const g = document.querySelector('[data-lantern-gate]')!;
        const box = (n: Element) => { const r = n.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        const kids = [...g.querySelectorAll('.ks-cast-glow')].map(box);
        const glows = [...g.querySelectorAll('[data-lantern-glow]')].map(n => ({ ...box(n), o: parseFloat(getComputedStyle(n).opacity) }));
        const actions = [...g.querySelectorAll('button, a')].map(n => ({ text: (n as HTMLElement).innerText.trim(), ...box(n) }));
        const title = g.querySelector('[data-gate-title]')!;
        return { kids, glows, actions, title: { ...box(title), sw: title.scrollWidth, cw: title.clientWidth }, text: (g as HTMLElement).innerText, vw: innerWidth, vh: innerHeight };
      });

      // the one action, big; the footer link at the very bottom
      const start = m.actions.filter(a => a.text.includes('Tap to start'));
      const others = m.actions.filter(a => !a.text.includes('Tap to start'));
      expect(start, '"Tap to start" button').toHaveLength(1);
      expect(start[0].h, 'big enough to tap').toBeGreaterThanOrEqual(60);
      expect(start[0].w).toBeGreaterThanOrEqual(240);
      expect(others.map(o => o.text), 'only the footer besides "Tap to start"').toEqual(['Try one game first, no sign-up']);
      expect(others[0].b, 'footer at the very bottom').toBeGreaterThan(m.vh - 60);
      expect(others[0].t, 'footer under the button').toBeGreaterThanOrEqual(start[0].b);

      // nothing clipped
      for (const b of [...m.kids, start[0], others[0], m.title]) {
        expect(b.l).toBeGreaterThanOrEqual(-1); expect(b.r).toBeLessThanOrEqual(m.vw + 1);
        expect(b.t).toBeGreaterThanOrEqual(-1); expect(b.b).toBeLessThanOrEqual(m.vh + 1);
      }
      expect(m.title.sw, 'the name fits on one line').toBeLessThanOrEqual(m.title.cw + 1);
      // Kailia on the left, Noel on the right, both above the button
      expect(m.kids).toHaveLength(2);
      expect(m.kids[0].r).toBeLessThanOrEqual(m.kids[1].l + 12);
      for (const k of m.kids) expect(k.b, 'characters stand above the button').toBeLessThanOrEqual(start[0].t + 2);

      // lantern glows: small and warm, never washing over the characters
      expect(m.glows.length).toBe(5);
      for (const g of m.glows) {
        expect(g.o).toBeLessThanOrEqual(1);
        expect(g.w, 'a lantern glow stays small').toBeLessThan(Math.max(m.vw, m.vh) * 0.3);
        for (const k of m.kids) {
          const overlap = Math.max(0, Math.min(g.r, k.r) - Math.max(g.l, k.l)) * Math.max(0, Math.min(g.b, k.b) - Math.max(g.t, k.t));
          expect(overlap, 'a lantern glow lies over a character').toBeLessThan(k.w * k.h * 0.05);
        }
      }
      expect(m.text).not.toMatch(CLAIMS);

      // ── the tap: lanterns brighten, the tagline card slides up, never dark ──
      const btn = await page.locator('[data-gate-start]').boundingBox();
      await page.touchscreen.tap(btn!.x + btn!.width / 2, btn!.y + btn!.height / 2);
      await expect(page.locator('[data-lantern-gate] .ks-scene-lights[data-boost]')).toHaveCount(1);
      for (const wait of [80, 200, 300]) {
        await page.waitForTimeout(wait);
        const b = await brightness(page);
        expect(b, `the screen dims during the tap (${b.toFixed(0)} vs ${full.toFixed(0)})`).toBeGreaterThanOrEqual(full * 0.8);
      }
      await expect(gate).toHaveCount(0);
      // Kailia and Noel do not jump when the gate opens: same feet line
      const feetFront = await page.evaluate(() => Math.max(...[...document.querySelectorAll('main [data-cast-row] > :not([aria-hidden])')].map(n => n.getBoundingClientRect().bottom)));
      expect(Math.abs(feetFront - Math.max(...m.kids.map(k => k.b))), 'Kailia and Noel stand in the same spot on both screens').toBeLessThan(14);

      // ── screen 2 ──
      const card = page.locator('main [data-tagline-card]');
      if (s.height >= 600) {
        await expect(card).toBeVisible();
        await expect(card).toHaveCSS('opacity', '1');
        const said = (await card.innerText()).replace(/\s+/g, ' ').trim();
        expect(said).toBe('A magical adventure that grows with your child. For ages 6 months to 12 years');
      }
      const hi = page.getByRole('button', { name: /say hi/i });
      const go = page.getByRole('link', { name: 'Start the adventure' });
      const tryOne = page.getByRole('link', { name: 'Try one game first, no sign-up' });
      await expect(hi).toContainText('Tap to say hi!');
      await expect(go).toBeVisible();
      await expect(tryOne).toBeVisible();
      const [cb, hb, gb] = [s.height >= 600 ? await card.boundingBox() : null, await hi.boundingBox(), await go.boundingBox()];
      if (cb) expect(hb!.y, 'Noel\'s bubble under the card').toBeGreaterThanOrEqual(cb.y + cb.height - 2);
      expect(gb!.y, '"Start the adventure" under the bubble').toBeGreaterThan(hb!.y + hb!.height);
      const seen = await page.evaluate(() => {
        // every word a family sees on screen 2 without scrolling
        const out: string[] = [];
        const w = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const r = document.createRange(); r.selectNodeContents(n);
          const b = r.getBoundingClientRect();
          if (b.height && b.top < innerHeight && b.bottom > 0) out.push(n.textContent ?? '');
        }
        return out.join(' ');
      });
      expect(seen).not.toMatch(CLAIMS);
      await ctx.close();
    });
  }
}
