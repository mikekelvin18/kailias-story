import { test, expect } from '@playwright/test';
import {
  CROPS, CROP_ORDER, RECIPES, claimGameSeeds, cook, canGrant, cropsAt, freshHome, grantWish, growWeeds, harvest,
  homeLevel, plant, plotCount, pullWeed, readHome, recipesAt, stageOf, starsFor, water, type HomeState,
} from '../../lib/home/engine';

// Kailia's Home, the forever garden (lib/home/engine.ts). Kelvin (2026-11-27):
// "almost a forever game". These checks make sure it really never runs out,
// never gets stuck, and never punishes the child.

const MIN = 60_000;

test('a plant goes thirsty, then grows in real time, then can be picked', () => {
  let s = freshHome(0);
  s = plant(s, 0, 'carrot', 0);
  expect(stageOf(s.plots[0], 0)).toBe('thirsty');
  // a thirsty plant just waits, smiling, however long it takes (nothing wilts)
  expect(stageOf(s.plots[0], 999 * MIN)).toBe('thirsty');
  s = water(s, 0, 1000);
  expect(stageOf(s.plots[0], 1000 + 1)).toBe('sprout');
  expect(stageOf(s.plots[0], 1000 + CROPS.carrot.growMin * MIN * 0.6)).toBe('leafy');
  expect(stageOf(s.plots[0], 1000 + CROPS.carrot.growMin * MIN)).toBe('ripe');
  const before = s.seeds.carrot ?? 0;
  s = harvest(s, 0, 1000 + CROPS.carrot.growMin * MIN);
  expect(s.basket.carrot).toBe(1);
  // picking gives the seed back (sometimes two), so the garden never runs dry
  expect(s.seeds.carrot ?? 0).toBeGreaterThan(before);
  expect(s.plots[0].crop).toBeNull();
});

test('nothing can be done twice or out of order', () => {
  let s = freshHome(0);
  expect(harvest(s, 0, 0)).toBe(s);           // nothing to pick
  expect(water(s, 0, 0)).toBe(s);             // nothing to water
  s = plant(s, 0, 'carrot', 0);
  expect(plant(s, 0, 'strawberry', 0)).toBe(s); // bed is taken
  expect(plant(s, 3, 'carrot', 0)).toBe(s);     // a weed is in the way
  s = pullWeed(s, 3);
  expect(s.plots[3].weed).toBe(false);
  expect(plant({ ...s, seeds: {} }, 1, 'carrot', 0)).toEqual({ ...s, seeds: {} }); // no seeds, no planting
});

test('the garden can be played forever: a long run never gets stuck and keeps levelling up', () => {
  let s: HomeState = freshHome(0);
  let now = 0;
  let level = 1;
  for (let day = 0; day < 400; day++) {
    now += 31 * MIN;
    s = growWeeds(s, now);
    s.plots.forEach((p, i) => { if (p.weed) s = pullWeed(s, i); });
    // plant every empty bed: first what the wishes ask for, then anything
    s.plots.forEach((p, i) => {
      if (p.crop) return;
      const wanted = s.wishes.flatMap(w => (w.kind === 'crop' ? [w.crop] : Object.keys(RECIPES.find(r => r.id === w.dish)!.needs))) as (keyof typeof CROPS)[];
      const opts = cropsAt(homeLevel(s.stars)).filter(x => (s.seeds[x] ?? 0) > 0);
      const short = wanted.filter(x => opts.includes(x) && (s.basket[x] ?? 0) < 2 && s.plots.filter(q => q.crop === x).length < 2);
      const c = short[i % Math.max(1, short.length)] ?? opts[(day + i) % Math.max(1, opts.length)];
      if (c) s = plant(s, i, c, now);
    });
    s.plots.forEach((_, i) => { s = water(s, i, now); });
    now += 25 * MIN;
    s.plots.forEach((_, i) => { s = harvest(s, i, now); });
    s.wishes.forEach((w, slot) => { if (canGrant(s, w)) s = grantWish(s, slot); });
    // cook what a wish asks for
    for (const w of s.wishes) if (w.kind === 'dish') s = cook(s, w.dish);
    s.wishes.forEach((w, slot) => { if (canGrant(s, w)) s = grantWish(s, slot); });
    if (day % 5 === 0) for (const r of recipesAt(homeLevel(s.stars))) s = cook(s, r.id);
    expect(s.wishes).toHaveLength(3);
    const seeds = Object.values(s.seeds).reduce((a, n) => a + (n ?? 0), 0);
    const growing = s.plots.filter(p => p.crop).length;
    expect(seeds + growing, `day ${day}: the garden never runs out of seeds`).toBeGreaterThan(0);
    level = homeLevel(s.stars);
  }
  expect(level, 'a long-time player keeps reaching new home levels').toBeGreaterThanOrEqual(8);
  expect(s.plots.length).toBe(plotCount(level));
  expect(s.wishesGranted).toBeGreaterThan(20);
});

test('every crop and recipe opens at some level, and every recipe can be cooked from crops open by then', () => {
  for (const c of CROP_ORDER) expect(CROPS[c].level).toBeGreaterThanOrEqual(1);
  for (const r of RECIPES) {
    for (const c of Object.keys(r.needs)) expect(CROPS[c as keyof typeof CROPS].level, `${r.name} needs ${c}`).toBeLessThanOrEqual(r.level);
  }
  // levels never end
  expect(starsFor(50)).toBeGreaterThan(starsFor(49));
  expect(homeLevel(starsFor(73))).toBe(73);
});

test('seeds from adventures: one per game level, a gentle handful at most at once, never twice', () => {
  let { s, got } = claimGameSeeds(freshHome(0), 3);
  expect(got).toBe(3);
  ({ s, got } = claimGameSeeds(s, 3));
  expect(got).toBe(0);
  ({ got } = claimGameSeeds(s, 400));
  expect(got).toBeLessThanOrEqual(12);
});

test('weeds come slowly (never more than two) and only on empty beds', () => {
  let s = pullWeed(freshHome(0), 3);
  s = plant(s, 0, 'carrot', 0);
  s = growWeeds(s, 10 * 60 * MIN);
  expect(s.plots.filter(p => p.weed).length).toBeLessThanOrEqual(2);
  expect(s.plots[0].weed).toBe(false);
});

test('a broken or old save is read safely', () => {
  expect(readHome(null, 0).plots.length).toBe(plotCount(1));
  expect(readHome({ plots: [{ crop: 'banana' }], wishes: [] }, 0).plots[0].crop).toBeNull();
  expect(readHome({ plots: [], stars: starsFor(5) }, 0).plots.length).toBe(plotCount(5));
});
