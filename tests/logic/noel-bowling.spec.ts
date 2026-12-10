import { test, expect } from '@playwright/test';
import { noelBowlingPlan } from '../../lib/gameCurves';
import { MAX_AIM, aimAtPins, makePins, simulateRoll, LANE, PIN_R, PIN_MAX_X } from '../../lib/noelBowling';

// Noel's Bowling (app/play/noel-bowling): every level must be fun to play.
// A good flick (straight at the pins) knocks most of them down, a strike is
// really possible on every level, and small hands never flick and miss
// everything while aim help is on.

const TIERS = ['tiny', 'small', 'big'] as const;

for (const tier of TIERS) {
  test(`every level (${tier}): pins sit on the lane, apart, and a good flick can strike`, () => {
    for (let L = 1; L <= 40; L++) {
      const plan = noelBowlingPlan(L, tier);
      const pins = makePins(plan, L);
      expect(pins.length).toBe(plan.pins);
      expect(pins.filter(p => p.gold).length).toBe(plan.golden ? 1 : 0);
      for (const p of pins) {
        expect(p.y).toBeGreaterThanOrEqual(LANE.top + 8);
        expect(p.y).toBeLessThanOrEqual(LANE.bottom - 8);
        // the whole pin stands on the board, never over its end (Kelvin 2026-12-10)
        expect(p.x, `level ${L}: pin over the end of the lane`).toBeLessThanOrEqual(PIN_MAX_X);
        for (const q of pins) if (q.id !== p.id) expect(Math.hypot(p.x - q.x, p.y - q.y), `L${L} pins overlap`).toBeGreaterThan(PIN_R * 2);
      }
      const all = new Set(pins.map(p => p.id));
      // the best aim (sweep) knocks them all down: a strike is possible
      let best = 0;
      for (let a = -MAX_AIM; a <= MAX_AIM; a += 0.005) best = Math.max(best, simulateRoll(plan, pins, all, a).size);
      expect(best, `L${L} ${tier}: no aim strikes`).toBe(pins.length);
      // aiming straight at the pins knocks down at least half
      expect(simulateRoll(plan, pins, all, aimAtPins(pins, all)).size, `L${L} ${tier}: a straight flick`).toBeGreaterThanOrEqual(Math.ceil(pins.length / 2));
    }
  });
}

test('little hands: with aim help on, any flick at all knocks a pin down', () => {
  for (const tier of ['tiny', 'small'] as const) {
    for (let L = 1; L <= 6; L++) {
      const plan = noelBowlingPlan(L, tier);
      const pins = makePins(plan, L);
      const all = new Set(pins.map(p => p.id));
      for (let a = -MAX_AIM; a <= MAX_AIM; a += 0.01) {
        expect(simulateRoll(plan, pins, all, a).size, `L${L} ${tier} aim ${a.toFixed(2)}`).toBeGreaterThan(0);
      }
    }
  }
});

test('no two levels in a row look alike, and the help fades slowly', () => {
  for (let L = 3; L <= 30; L++) {
    const a = noelBowlingPlan(L, 'big'), b = noelBowlingPlan(L + 1, 'big');
    expect(a.layout === b.layout && a.pins === b.pins, `L${L} and L${L + 1}`).toBe(false);
    expect(b.assist).toBeLessThanOrEqual(a.assist);
  }
});
