import type { Page } from '@playwright/test';
import { until, finished } from './helpers';

// Plays Cargo Count like a child (shared by cargo-count.spec.ts and round15.spec.ts).

export async function order(page: Page) {
  return page.evaluate(() => {
    const t = document.querySelector('[data-order]')?.getAttribute('data-target');
    const l = document.querySelector('[data-loaded]')?.getAttribute('data-loaded');
    return t == null || l == null ? null : { target: Number(t), loaded: Number(l) };
  });
}

/** Taps a drifting box of the given value (or the biggest one that still fits). */
export async function beam(page: Page, need: number) {
  // boxes fully inside the space scene (they drift out one side and back in the other)
  const onScreen = await page.evaluate(() => [...document.querySelectorAll('[data-pod]')].map(e => {
    const r = e.getBoundingClientRect(), s = e.parentElement!.getBoundingClientRect();
    return { v: Number(e.getAttribute('data-value')), x: r.left + r.width / 2, y: r.top + r.height / 2, inside: r.left > s.left + 4 && r.right < s.right - 4 };
  }).filter(p => p.inside));
  const pick = onScreen.filter(p => p.v <= need).sort((a, b) => b.v - a.v)[0];
  if (!pick) return false;
  await page.mouse.click(pick.x, pick.y);
  return true;
}

export async function playLevel(page: Page) {
  const values = new Set<number>();
  for (let guard = 0; guard < 200; guard++) {
    if (await finished(page)) return values;
    const o = await order(page);
    (await page.evaluate(() => [...document.querySelectorAll('[data-pod]')].map(e => Number(e.getAttribute('data-value'))))).forEach(v => values.add(v));
    if (!o) { await page.waitForTimeout(200); continue; }
    if (o.loaded === o.target) {
      await page.locator('[data-launch]').click({ force: true });
      await until(async () => (await finished(page)) || (await order(page))?.loaded === 0, 'the rocket to launch and a new order', 8000);
      continue;
    }
    if (o.loaded > o.target) {
      // send back the smallest box (a slip of the finger), like a child fixing it
      const chips = await page.evaluate(() => [...document.querySelectorAll('[data-hold-chip]')].map(e => Number(e.getAttribute('data-value'))));
      const i = chips.indexOf(Math.min(...chips));
      await page.locator('[data-hold-chip]').nth(i).click({ force: true }); await page.waitForTimeout(200); continue;
    }
    if (!(await beam(page, o.target - o.loaded))) {
      // nothing left that fits: send a box back and try another way (always possible)
      const fits = await page.evaluate(need => [...document.querySelectorAll('[data-pod]')].some(e => Number(e.getAttribute('data-value')) <= need), o.target - o.loaded);
      if (!fits && o.loaded > 0) {
        const chips = await page.evaluate(() => [...document.querySelectorAll('[data-hold-chip]')].map(e => Number(e.getAttribute('data-value'))));
        await page.locator('[data-hold-chip]').nth(chips.indexOf(Math.max(...chips.filter(v => v > 1), 1))).click({ force: true });
      }
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(650);
  }
  throw new Error('Cargo Count never reached its party screen');
}
