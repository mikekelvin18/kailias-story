import { test, expect } from '@playwright/test';
import { noelRollPlan } from '../../lib/gameCurves';
import { BUG_R, HOP_H, R, hopLift, makeCourse, tapWindow } from '../../lib/noelRollGame';

// Noel's Roll (Kelvin 2026-12-08). Round 9 rule: a child must never fail a
// level because of tap precision. Every level, every age, leaves a real
// window for the tap, room to land before the next thing, and every
// firefly can be reached by a bounce.

const TIERS = ['tiny', 'small', 'big'] as const;
const MIN_WINDOW = { tiny: 0.3, small: 0.28, big: 0.22 }; // seconds of "tap now"

for (const tier of TIERS) {
  test(`${tier}: every log and rock leaves a real tap window, levels 1–60`, () => {
    for (let L = 1; L <= 60; L++) {
      const p = noelRollPlan(L, tier);
      for (const kind of ['log', 'rock'] as const) {
        const w = tapWindow(p, kind);
        expect(w.width, `level ${L} ${kind}`).toBeGreaterThanOrEqual(MIN_WINDOW[tier]);
        // the best tap (bounce peaks over it) is inside the window
        expect(-p.hop / 2).toBeGreaterThanOrEqual(w.early);
        expect(-p.hop / 2).toBeLessThanOrEqual(w.late);
      }
    }
  });

  test(`${tier}: time to land and look before the next thing; fireflies within reach`, () => {
    for (let L = 1; L <= 60; L++) {
      const p = noelRollPlan(L, tier);
      const course = makeCourse(p, L);
      expect(course.length).toBeGreaterThanOrEqual(p.items);
      for (let i = 1; i < course.length; i++) {
        const gap = (course[i].at - course[i - 1].at) / p.speed;
        expect(gap, `level ${L} item ${i}`).toBeGreaterThanOrEqual(p.hop + 0.5);
      }
      for (const b of course.filter(c => c.kind === 'bug')) {
        // the top of a bounce brings the ball's middle within catching distance
        const top = HOP_H + R;
        expect(Math.abs(top - b.y) < R + BUG_R || b.y < top).toBe(true);
      }
      // the same level is the same hill every time
      expect(makeCourse(p, L)).toEqual(course);
    }
  });
}

test('the hill speeds up level by level and keeps growing in the Star levels', () => {
  let prev = 0;
  for (let L = 1; L <= 60; L++) {
    const s = noelRollPlan(L, 'big').speed;
    expect(s).toBeGreaterThan(prev);
    prev = s;
  }
  expect(noelRollPlan(1, 'tiny').speed).toBeLessThan(noelRollPlan(1, 'big').speed);
  expect(noelRollPlan(1, 'tiny').cue).toBe(true);
});

test('a bounce is a smooth arc that starts and ends on the ground', () => {
  const hop = 0.9;
  expect(hopLift(0, hop)).toBe(0);
  expect(hopLift(hop, hop)).toBeCloseTo(0, 9);
  expect(hopLift(hop / 2, hop)).toBeCloseTo(HOP_H, 9);
  expect(hopLift(-0.1, hop)).toBe(0);
});
