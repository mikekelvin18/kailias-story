import { test, expect } from '@playwright/test';
import { rollDistance, rollPose, rollTimes, rolled, type RollOptions } from '../../lib/noelRoll';

// Noel's roll (Kelvin 2026-12-08: "roll like a ball like a panda").
// The motion must look like a real ball: it never floats or sinks between
// bounces, it turns exactly as far as it rolls (no skating), it slows to a
// stop, it stops upright (face forward, never upside down) before he sits
// up, and every squash keeps his size. Checked as an entrance and curling up first.

const STEP = 1 / 120;
const WAYS: [string, RollOptions][] = [['rolling in', {}], ['curling up first', { curl: true }]];

for (const [way, o] of WAYS) {
  const T = rollTimes(o);
  const D = rollDistance(o);
  const times = Array.from({ length: Math.ceil(T.end / STEP) + 30 }, (_, i) => i * STEP);

  test(`${way}: the ball rolls without sliding (turned angle = distance / radius)`, () => {
    for (const t of times) {
      const p = rollPose(t, o);
      if (p.frame === 'ball') expect(Math.abs(p.angle - (p.x + D))).toBeLessThan(1e-9);
    }
  });

  test(`${way}: grounded, back on the ground after every bounce, and he stops upright`, () => {
    let landings = 0;
    let up = false;
    for (const t of times) {
      const p = rollPose(t, o);
      expect(p.lift).toBeGreaterThanOrEqual(0);
      if (p.lift > 0.08) up = true;
      else if (up && p.lift < 0.03) { landings += 1; up = false; }
      // Kelvin 2026-12-08: a little bounce, never a big one (half a ball at most)
      expect(p.lift).toBeLessThanOrEqual(0.5);
    }
    expect(landings).toBe(3); // two small shrinking bounces, then the ta-da hop
    for (let t = T.rock; t < T.tada; t += STEP) expect(rollPose(t, o).lift).toBe(0);
    // the last ball moment is face-forward, like the sitting picture that follows
    const last = rollPose(T.sit - 1e-6, o);
    expect(last.frame).toBe('ball');
    const turned = ((last.angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    expect(Math.min(turned, 2 * Math.PI - turned)).toBeLessThan(0.01);
    expect(Math.abs(last.x)).toBeLessThan(0.01);
  });

  test(`${way}: bounces shrink, and he slows down instead of stopping dead`, () => {
    const peaks: number[] = [];
    let prev = 0, rising = false;
    for (let t = T.roll; t < T.rock; t += STEP) {
      const l = rollPose(t, o).lift;
      if (l > prev) rising = true;
      else if (rising && l < prev) { peaks.push(prev); rising = false; }
      prev = l;
    }
    expect(peaks.length).toBe(2);
    expect(peaks[1]).toBeLessThan(peaks[0]);
    const v = (a: number) => (rolled(a + STEP, o) - rolled(a, o)) / STEP;
    const dur = T.rock - T.roll;
    expect(v(dur * 0.95)).toBeLessThan(v(0) * 0.25);
    expect(rolled(dur, o)).toBeCloseTo(D, 6);
  });

  test(`${way}: squash keeps his size and stays gentle`, () => {
    for (const t of times) {
      const p = rollPose(t, o);
      expect(p.sx * p.sy).toBeCloseTo(1, 9);
      expect(p.sy).toBeGreaterThan(0.8);
      expect(p.sy).toBeLessThan(1.1);
    }
  });

  test(`${way}: Kelvin's poses play in story order`, () => {
    const order: string[] = [];
    for (const t of times) { const f = rollPose(t, o).frame; if (order[order.length - 1] !== f) order.push(f); }
    const curlUp = o.curl ? ['ready', 'squat', 'tuck'] : [];
    expect(order).toEqual([...curlUp, 'ball', 'sit', 'getup', 'tada', 'ready']);
    const end = rollPose(T.end, o);
    expect([end.x, end.angle, end.sx, end.sy]).toEqual([0, 0, 1, 1]);
  });
}
