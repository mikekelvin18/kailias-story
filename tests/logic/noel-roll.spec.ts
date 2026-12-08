import { test, expect } from '@playwright/test';
import { ROLL_DISTANCE, ROLL_DURATION, ROLL_TIMES, rollPose, rolled } from '../../lib/noelRoll';

// Noel's roll-in (Kelvin 2026-12-08: "roll like a ball like a panda").
// The motion must look like a real ball: it never floats or sinks between
// bounces, it turns exactly as far as it rolls (no skating), it slows to a
// stop instead of halting, and every squash keeps his size.

const STEP = 1 / 120;
const times = () => Array.from({ length: Math.ceil(ROLL_DURATION / STEP) + 30 }, (_, i) => i * STEP);

test('the ball rolls without sliding: turned angle = distance / radius', () => {
  for (const t of times()) {
    const p = rollPose(t);
    if (p.frame !== 'ball') continue;
    // x is measured in radii from the end spot, angle in radians: equal means rolling
    expect(Math.abs(p.angle - (p.x + ROLL_DISTANCE))).toBeLessThan(1e-9);
  }
});

test('grounded: never below the ground, and back on it after every bounce', () => {
  let landings = 0;
  let wasUp = false;
  for (const t of times()) {
    const p = rollPose(t);
    expect(p.lift).toBeGreaterThanOrEqual(0);
    // a landing: up in the air, then back touching the ground (within one frame's fall)
    if (p.lift > 0.15) wasUp = true;
    else if (wasUp && p.lift < 0.08) { landings += 1; wasUp = false; }
  }
  // three shrinking bounces in the roll, plus the ta-da hop
  expect(landings).toBe(4);
  // from the rocking on he is on the ground until the hop
  for (let t = ROLL_TIMES.rock; t < ROLL_TIMES.pop; t += STEP) expect(rollPose(t).lift).toBe(0);
  expect(rollPose(ROLL_DURATION + 5).lift).toBe(0);
});

test('bounces shrink, and he slows down instead of stopping dead', () => {
  const peaks: number[] = [];
  let prev = 0, rising = false;
  for (let t = 0; t < ROLL_TIMES.rock; t += STEP) {
    const l = rollPose(t).lift;
    if (l > prev) rising = true;
    else if (rising && l < prev) { peaks.push(prev); rising = false; }
    prev = l;
  }
  expect(peaks.length).toBe(3);
  expect(peaks[1]).toBeLessThan(peaks[0]);
  expect(peaks[2]).toBeLessThan(peaks[1]);
  // speed in the last tenth of the roll is a small part of the opening speed
  const v = (a: number) => (rolled(a + STEP) - rolled(a)) / STEP;
  expect(v(ROLL_TIMES.rock * 0.95)).toBeLessThan(v(0) * 0.25);
  expect(rolled(ROLL_TIMES.rock)).toBeCloseTo(ROLL_DISTANCE, 6);
});

test('squash keeps his size and stays gentle', () => {
  for (const t of times()) {
    const p = rollPose(t);
    expect(p.sx * p.sy).toBeCloseTo(1, 9);
    expect(p.sy).toBeGreaterThan(0.8);
    expect(p.sy).toBeLessThan(1.1);
  }
});

test('poses come in story order: ball, sit dizzy, ta-da, stand', () => {
  const order: string[] = [];
  for (const t of times()) { const f = rollPose(t).frame; if (order[order.length - 1] !== f) order.push(f); }
  expect(order).toEqual(['ball', 'sit', 'pop', 'stand']);
  // he ends exactly on his spot, upright
  const end = rollPose(ROLL_DURATION);
  expect([end.x, end.angle, end.sx, end.sy]).toEqual([0, 0, 1, 1]);
  // and the uncurl happens where the ball stopped (no jump sideways)
  expect(Math.abs(rollPose(ROLL_TIMES.sit - STEP).x)).toBeLessThan(0.02);
});
