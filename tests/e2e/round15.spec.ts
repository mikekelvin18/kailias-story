import { test, expect, type Page } from '@playwright/test';
import { seedFamily, startGame, hook, savedRewards, CHILD_ID } from './helpers';
import { playLevel } from './cargo';

// ── Round 15 (2026-12-04): Muse's QA of build 76e0bd8 ──
// Played like the reviewer: a 1919×950 desktop, motion on.

const MUSE = { width: 1919, height: 950 };

/** Every text a selector showed from now for `ms`, read inside the page each frame. */
const sampleText = (page: Page, selector: string, ms: number) => page.evaluate(({ selector, ms }) => new Promise<string[]>(done => {
  const out = new Set<string>();
  const t0 = performance.now();
  const look = () => {
    for (const el of document.querySelectorAll(selector)) out.add((el.textContent ?? '').replace(/\s+/g, ' ').trim());
    if (performance.now() - t0 < ms) requestAnimationFrame(look); else done([...out]);
  };
  look();
}), { selector, ms });

// ── 1. One starlight number ──
// Cargo Count Lv 2 showed "+14" in the page text, "+9" in the pill and the
// header rose +16, because the badge counted up and the header counted up,
// each on its own clock. Now the game works the award out once and the
// badge, the saved total and the map header all read that one value from
// the first frame.
test('Cargo Count: the party badge, the saved total and the map header agree on the starlight from the first frame', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true, levels: { 'cargo-count': 2 } });
  await page.goto('/play');
  await expect(page.locator('[data-star-total]')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(k => {
    const r = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...r, starlight: 1789 }));
  }, `kailia_rewards_v1::${CHILD_ID}`);
  await page.goto('/play'); // the header has now shown 1789 in this tab
  await expect(page.locator('[data-star-total]')).toHaveText('1789', { timeout: 30_000 });
  // watch the badge from before it appears: every number it ever shows
  await page.addInitScript(() => {
    const w = window as unknown as { __badge: string[] };
    w.__badge = [];
    new MutationObserver(() => {
      const el = document.querySelector('[data-star-count]');
      const t = el?.textContent?.replace(/\s+/g, ' ').trim();
      if (t && !w.__badge.includes(t)) w.__badge.push(t);
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  await startGame(page, '/play/cargo-count');
  await expect(page.locator('h1')).toContainText('Lv 2');
  await playLevel(page);
  const gained = (await savedRewards(page)).starlight - 1789;
  expect(gained, 'level 2 with no slips gives 16').toBe(16);
  // keep looking while the stars fly in and the counter pops
  const later = await sampleText(page, '[data-star-count]', 2500);
  const shown = await page.evaluate(() => (window as unknown as { __badge: string[] }).__badge);
  expect([...new Set([...shown, ...later])], 'the badge only ever reads the real award').toEqual([`+${gained} starlight`]);
  expect(await page.locator('[data-star-count]').getAttribute('data-star-count')).toBe(String(gained));
  // back on the map, the header reads the new total straight away, never a number on the way
  await page.getByRole('link', { name: /Back to the map/ }).first().click();
  await expect(page.locator('[data-star-total]')).toBeVisible({ timeout: 30_000 });
  const header = await sampleText(page, '[data-star-total]', 2500);
  expect(header, 'the map header only reads the new total').toEqual([String(1789 + gained)]);
});

// ── 2. Placement: back on the question the child was LOOKING at ──
// Answer Q2, tap Next to see Q3, leave without answering: it came back on
// the answered Q2 and needed one more "Next Question" tap.
test('Placement: leaving on an unanswered Question 3 comes back to Question 3, ready to answer', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { ageMonths: 78 });
  await page.goto('/assessment/games');
  await expect(page.getByText("Kailia's Treasure Hunt")).toBeVisible({ timeout: 30_000 });
  const counter = page.locator('[data-placement-counter]');
  for (const q of [1, 2]) {
    await expect(counter).toContainText(`Question ${q} of 6`);
    const opt = page.locator('button[data-correct="true"]').first();
    for (let i = 0; i < 5 && !(await page.locator('button[data-picked="true"]').count()); i++) { await opt.click({ force: true }); await page.waitForTimeout(150); }
    await page.getByRole('button', { name: /That’s my answer/ }).click({ force: true });
    await page.getByRole('button', { name: /Next Question/ }).click({ force: true });
  }
  await expect(counter).toContainText('Question 3 of 6');
  const q3 = await page.locator('main p.text-lg').first().innerText();
  await page.waitForTimeout(600); // the save lands
  await page.goto('/play');
  await expect(page.locator('[data-star-total]')).toBeVisible({ timeout: 30_000 });
  await page.goto('/assessment/games');
  const resume = page.locator('[data-placement-resume]');
  await expect(resume).toContainText('Noel saved your spot');
  await expect(resume).toContainText('question 3');
  await page.getByRole('button', { name: /Keep going/ }).click();
  await expect(counter).toContainText('Question 3 of 6');
  await expect(page.locator('main p.text-lg').first()).toHaveText(q3);
  // not answered yet: no "Next Question", the answers are there to pick
  await expect(page.getByRole('button', { name: /Next Question/ })).toHaveCount(0);
  await expect(page.locator('button[data-correct="true"]').first()).toBeVisible();
});

// The cause: the spot was saved by a React effect that runs a moment after
// the tap, so a reviewer (or a child closing the tab) leaving in that moment
// kept the older spot. The spot is now saved in the tap itself.
test('Placement: the spot is saved in the very tap on "Next Question", not a moment later', async ({ page }) => {
  await seedFamily(page, { ageMonths: 78 });
  await page.goto('/assessment/games');
  await expect(page.locator('[data-placement-counter]')).toContainText('Question 1 of 6');
  const opt = page.locator('button[data-correct="true"]').first();
  for (let i = 0; i < 5 && !(await page.locator('button[data-picked="true"]').count()); i++) { await opt.click({ force: true }); await page.waitForTimeout(150); }
  await page.getByRole('button', { name: /That’s my answer/ }).click({ force: true });
  await expect(page.getByRole('button', { name: /Next Question/ })).toBeVisible();
  const saved = await page.evaluate(k => {
    const b = [...document.querySelectorAll('button')].find(b => /Next Question/.test(b.textContent ?? ''))!;
    b.click();
    // read in the same moment, before React's after-tap work runs
    const s = JSON.parse(localStorage.getItem(k) ?? '{}');
    return { asked: s.placementRun?.asked?.length, answered: s.placementRun?.evidence?.length };
  }, `kailia_assessment_v1::${CHILD_ID}`);
  expect(saved, 'Question 2 is the saved spot the moment Next is tapped').toEqual({ asked: 2, answered: 1 });
});

// ── 3. Firefly Trails: the firefly keeps up with a drag that began mid-path ──
// A drag from the peak to the end lit the right side, but the firefly sat
// back at the last dot of the lit run from the start, "stuck behind" the trace.
test('Firefly Trails: after a drag from the middle to the end, the firefly sits with the furthest light, and one trace over the gap finishes', async ({ page }) => {
  await page.setViewportSize(MUSE);
  await seedFamily(page, { motion: true });
  await startGame(page, '/play/firefly-trails');
  await expect(page.locator('h1')).toContainText('Lv 1');
  const { pts } = await hook<{ pts: { x: number; y: number }[] }>(page, 'trail');
  await page.waitForTimeout(600);
  const box = (await page.locator('[data-trace]').boundingBox())!;
  const at = (p: { x: number; y: number }) => ({ x: box.x + p.x * box.width, y: box.y + p.y * box.height });
  const send = (type: string, x: number, y: number, buttons: number) => page.evaluate(({ type, x, y, buttons }) => {
    const el = document.elementFromPoint(x, y) ?? document.querySelector('[data-trace]')!;
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons, clientX: x, clientY: y }));
  }, { type, x, y, buttons });
  const stroke = async (from: number, to: number) => {
    let last = at(pts[from]);
    await send('pointerdown', last.x, last.y, 1);
    for (let i = from + 1; i <= to; i++) {
      const p = at(pts[i]);
      for (let k = 1; k <= 3; k++) await send('pointermove', last.x + (p.x - last.x) * k / 3, last.y + (p.y - last.y) * k / 3, 1);
      last = p;
      await page.waitForTimeout(20);
    }
    await send('pointerup', last.x, last.y, 0);
  };
  // the peak: the highest dot in the middle of the wave
  let peak = Math.floor(pts.length / 3);
  for (let i = peak; i < (pts.length * 2) / 3; i++) if (pts[i].y < pts[peak].y) peak = i;
  await stroke(peak, pts.length - 1);
  await page.waitForTimeout(400);
  const lit = (await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-trace] > span.rounded-full')]
    .map(s => /253, 224, 71|fde047/i.test(s.style.background)))).slice(0, pts.length);
  const furthest = lit.lastIndexOf(true);
  expect(furthest, 'the drag lit the dots to the end').toBe(pts.length - 1);
  expect(lit.indexOf(false), 'a sleeping gap is left before the peak').toBeLessThan(peak);
  const firefly = Number(await page.locator('[data-firefly]').getAttribute('data-firefly'));
  expect(firefly, `the firefly flies with the furthest light (${firefly} vs ${furthest})`).toBeGreaterThanOrEqual(furthest);
  // one trace over the gap finishes the picture
  await stroke(0, peak + 1);
  await expect(page.getByTestId('game-finish')).toBeVisible({ timeout: 10_000 });
});
