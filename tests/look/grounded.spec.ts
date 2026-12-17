import { test, expect } from '@playwright/test';
import { GROUND_BAND } from '../../lib/frontScene';

// ── Kailia and Noel stand ON the ground, never float ──
// Kelvin, 2026-12-08: on the night front page they stood in front of the
// bushes halfway up the picture ("floating") and no check caught it. This
// opens the front page, night and day, on a phone upright, sideways and a
// computer the size Muse uses, and works out from the picture actually drawn
// on screen (its real size, how it is cropped) where the painted grass is.
// Their feet must be on that grass, and the "say hi" bubble must not cover
// the title.

const SIZES = [
  { name: 'phone', width: 390, height: 844, mobile: true },
  { name: 'phone sideways', width: 844, height: 390, mobile: true },
  { name: 'computer', width: 1919, height: 950, mobile: false },
];

for (const sky of ['night', 'day'] as const) {
  for (const s of SIZES) {
    test(`front page ${sky}, ${s.name}: Kailia and Noel stand on the grass`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, isMobile: s.mobile, hasTouch: s.mobile });
      const page = await ctx.newPage();
      await page.goto(`/?sky=${sky}`);
      const cast = page.locator('[data-cast-row]');
      await expect(cast).toBeVisible();
      await page.waitForFunction(() => [...document.images].every(i => i.complete));
      await page.waitForTimeout(800);

      const m = await page.evaluate(() => {
        // the painting is the page's CSS background (941 x 1672, held 70% down, cover)
        const img = document.querySelector('main .ks-scene-painting') as HTMLElement;
        const r = img.getBoundingClientRect();
        const cs = getComputedStyle(img);
        const posY = parseFloat(cs.backgroundPositionY.split(',')[0]) / 100;
        const scale = Math.max(r.width / 941, r.height / 1672);
        const drawn = 1672 * scale;
        const top = r.top + (r.height - drawn) * posY; // where the picture's top row is on screen
        const row = document.querySelector('[data-cast-row]')!.getBoundingClientRect();
        const kids = [...document.querySelectorAll('[data-cast-row] > :not([aria-hidden])')].map(n => n.getBoundingClientRect());
        const title = document.querySelector('main h1')!.getBoundingClientRect();
        const bubble = document.querySelector('[data-cast-row]')!.parentElement!.querySelector('button')!.getBoundingClientRect();
        return { top, drawn, feet: Math.max(...kids.map(k => k.bottom), row.bottom), src: cs.backgroundImage, titleBottom: title.bottom, bubbleTop: bubble.top, vh: innerHeight };
      });
      const grassTop = m.top + GROUND_BAND.top * m.drawn;
      const grassBottom = m.top + GROUND_BAND.bottom * m.drawn;
      expect(m.src, 'night and day use their own painting').toContain(sky === 'night' ? 'forest-path.webp' : 'forest-path-morning.webp');
      expect(m.src.split(',')[0]).not.toContain(sky === 'night' ? 'morning' : 'forest-path.webp');
      expect(m.feet, `feet at ${Math.round(m.feet)}px, grass from ${Math.round(grassTop)} to ${Math.round(grassBottom)}px`).toBeGreaterThanOrEqual(grassTop);
      expect(m.feet).toBeLessThanOrEqual(Math.min(grassBottom, m.vh));
      expect(m.bubbleTop, 'the "say hi" bubble must not cover the title').toBeGreaterThanOrEqual(m.titleBottom - 2);
      await ctx.close();
    });
  }
}
