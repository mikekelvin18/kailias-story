import { test, expect } from '@playwright/test';
import { startSpot, swimStep, type Swimmer } from '../../lib/reefSwim';
import { reefPlan } from '../../lib/gameCurves';
import { BAND_SETTINGS, bandForMonths } from '../../lib/ageBands';
import { difficultyTier } from '../../lib/difficulty';

// Reef Explorer: sea friends never swim stacked on top of each other
// (Kelvin 2026-11-26: two look-alike fish hid behind each other).
// The phone check (tests/look/framing.spec.ts) watches one real round on each
// screen, and which fish start where is luck, so it failed only now and then
// (2026-12-09: two friends in neighbouring lanes swam stacked for 1.2 s on a
// phone held sideways; the bump only looked within a lane). This check plays
// the real swimming rules (lib/reefSwim.ts) for thousands of rounds, with every
// age band's fish size and speed, so a stacking problem shows up every time.

/** the same numbers every run */
function seeded(seed: number) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// the reef on screen (px): phone held sideways and upright, a tablet
const REEFS = [{ name: 'phone sideways', w: 281, h: 374 }, { name: 'phone upright', w: 366, h: 488 }, { name: 'tablet', w: 420, h: 560 }];
// every child the game can meet: the age band (fish size and speed,
// lib/ageBands.ts) and difficulty tier (lib/difficulty.ts) both follow the
// child's working age, so each age gets the pair the game page uses
const KIDS = [...new Map(Array.from({ length: 50 }, (_, i) => 18 + i * 3).map(months => {
  const band = bandForMonths(months), tier = difficultyTier('schoolAge', 0, months);
  return [`${band}/${tier}`, { band, tier, look: BAND_SETTINGS[band] }] as const;
})).values()];
const LEVELS = [1, 4, 8, 12, 16, 18, 22, 26, 30];
// a smooth phone (60 frames a second) and a busy one (the game caps a step at 0.05 s)
const STEPS = [1 / 60, 0.05];
// what the phone check calls stacked: drawings covering more than 35% of
// each other for longer than 0.6 s
const OVERLAP = 0.35, LONGEST = 0.6;

/** how much of one drawing the other covers, from the drawn boxes in px */
function drawnOverlap(a: Swimmer, b: Swimmer, w: number, h: number, size: number) {
  const fw = size, fh = size * 0.7;
  const ox = Math.max(0, fw - Math.abs((a.x - b.x) / 100 * w)), oy = Math.max(0, fh - Math.abs((a.y - b.y) / 100 * h));
  return (ox * oy) / (fw * fh);
}

for (const reef of REEFS) {
  test(`Reef Explorer swimming, ${reef.name}: no two friends stay stacked`, () => {
    let worst = { t: 0, what: 'never' };
    for (const { band, tier, look } of KIDS) for (const level of LEVELS) for (const dt of STEPS) for (let round = 1; round <= 15; round++) {
      const p = reefPlan(level, tier);
      const speed = (p.speed / (tier === 'tiny' ? 0.5 : tier === 'small' ? 0.8 : 1)) * look.speed;
      const size = Math.max(p.size, look.minTap);
      const rnd = seeded(round * 7919 + level * 31 + size + look.speed * 100);
      let fish: Swimmer[] = Array.from({ length: p.fish }, (_, i) => ({ id: i, ...startSpot(i, p.fish, speed, rnd) }));
      const since = new Map<string, number>();
      for (let t = 0; t < 8; t += dt) { // 8 seconds, like the phone check
        fish = swimStep(fish, dt, reef.w, reef.h, size);
        for (let i = 0; i < fish.length; i++) for (let j = i + 1; j < fish.length; j++) {
          const k = `${i}-${j}`;
          if (drawnOverlap(fish[i], fish[j], reef.w, reef.h, size) <= OVERLAP) { since.delete(k); continue; }
          if (!since.has(k)) since.set(k, t);
          const long = t - since.get(k)! + dt;
          if (long > worst.t) worst = { t: long, what: `${band} band, ${size}px fish, ${tier}, ${p.fish} friends, level ${level}, round ${round}` };
        }
      }
    }
    console.log(`[reef-swim] ${reef.name}: longest stack ${worst.t.toFixed(2)} s (${worst.what})`);
    expect(worst.t, `${reef.name}: two friends stayed stacked ${worst.t.toFixed(2)} s (${worst.what})`).toBeLessThanOrEqual(LONGEST);
  });
}
