// ── Noel's Bowling: the rules (no React) ──
// Kelvin (2026-12-10): "Animation build for Noel Bowling". Noel curls into
// his panda ball (Kelvin's roll pictures) and the child flicks him down a
// lantern-lit forest lane at the pins. One golden pin is the Jackpot.
// Points are STARLIGHT, never a score (Kelvin chose this 2026-12-10, so the
// kids' screens keep the app's "no scores or grades" promise).
//
// Everything is in "field units": the field is 400 × 400; the lane runs left
// to right, seen from the side and a little above, so a spot on the lane is
// (x along the lane, y = how near the viewer, in screen units). Noel's ball
// moves in that plane; a pin is a small circle at its foot. The page
// (app/play/noel-bowling) only draws what these functions say;
// tests/logic/noel-bowling.spec.ts plays every layout.

import type { NoelBowlingPlan } from './gameCurves';
import { levelRandom } from './levels';

export const FIELD = 400;
/** the lane, in field units */
export const LANE = { x0: 18, x1: 392, top: 262, bottom: 352 };
export const LANE_MID = (LANE.top + LANE.bottom) / 2;
/** Noel's ball width */
export const BALL = 46;
export const R = BALL / 2;
/** where Noel stands to bowl (the foot of the ball) */
export const START = { x: 74, y: LANE_MID };
/** a pin's foot radius (for touching) and drawn size */
export const PIN_R = 7;
export const PIN_W = 18;
export const PIN_H = 46;
/** where the ball comes to rest at the end of the lane */
export const STOP_X = 370;
/** how far a falling pin slides (Kelvin's spec: 60) */
export const SLIDE = 60;
/** the steepest aim, either way (radians) */
export const MAX_AIM = 0.26;

export type Layout = 'triangle' | 'diamond' | 'line' | 'pair' | 'arrow';

export interface Pin { id: number; x: number; y: number; gold: boolean }

/** the pins for a level: `n` pins in this level's layout, the front pin at x = 300 */
export function makePins(plan: NoelBowlingPlan, level: number): Pin[] {
  const spots = layoutSpots(plan.layout, plan.pins);
  const rnd = levelRandom(level, 41);
  const gold = plan.golden ? Math.floor(rnd() * spots.length) : -1;
  return spots.map(([x, y], i) => ({ id: i, x, y, gold: i === gold }));
}

const ROW_X = 18;   // between rows, along the lane
const COL_Y = 24;   // between pins in a row, across the lane

function layoutSpots(layout: Layout, n: number): [number, number][] {
  const out: [number, number][] = [];
  const front = 300;
  if (layout === 'line') {
    // rows straight across the lane (five, then four, ...), a gentle smile shape
    let left = n, row = 0;
    while (left > 0) {
      const inRow = Math.min(left, row % 2 ? 4 : 5);
      for (let j = 0; j < inRow; j++) {
        const c = j - (inRow - 1) / 2;
        out.push([front + 4 + Math.abs(c) * 7 + row * ROW_X * 1.3, LANE_MID + c * COL_Y * 0.8]);
      }
      left -= inRow; row++;
    }
    return clampLane(out);
  }
  if (layout === 'pair') {
    // two little groups, one far and one near, each a small triangle
    const half = Math.ceil(n / 2);
    for (const [g, count] of [[-1, half], [1, n - half]] as const) {
      let left = count, row = 0;
      while (left > 0) {
        const inRow = Math.min(row + 1, 2, left);
        for (let j = 0; j < inRow; j++) out.push([front + row * ROW_X, LANE_MID + g * 18 + (j - (inRow - 1) / 2) * COL_Y * 0.9]);
        left -= inRow; row++;
      }
    }
    return clampLane(out);
  }
  // rows growing 1, 2, 3, 4 (triangle); diamond grows then shrinks; arrow points back
  let rows: number[] = [];
  if (layout === 'diamond') {
    rows = n <= 4 ? [1, 2, 1] : n <= 6 ? [1, 2, 2, 1] : n <= 9 ? [1, 2, 3, 2, 1] : [1, 2, 3, 2, 1, 1];
  } else {
    let left = n, r = 1;
    while (left > 0) { rows.push(Math.min(r, left)); left -= r; r++; }
    if (layout === 'arrow') rows.reverse();
  }
  let made = 0;
  rows.forEach((count, row) => {
    for (let j = 0; j < count && made < n; j++, made++) out.push([front + row * ROW_X, LANE_MID + (j - (count - 1) / 2) * COL_Y]);
  });
  return clampLane(out);
}
/** the furthest a pin may stand: its whole body on the board, clear of the lane's end (Kelvin 2026-12-10) */
export const PIN_MAX_X = LANE.x1 - 4 - PIN_W / 2 - 14;
function clampLane(spots: [number, number][]): [number, number][] {
  // a long layout slides back along the lane so its last pin still stands on the board
  const over = Math.max(0, ...spots.map(([x]) => x - PIN_MAX_X));
  return spots.map(([x, y]) => [x - over, Math.min(LANE.bottom - 10, Math.max(LANE.top + 10, y))]);
}

/** the aim for a finger at (px, py), from Noel's ball: a lean in radians, + = toward the viewer */
export function aimFor(px: number, py: number): number {
  const dx = Math.max(30, px - START.x);
  return Math.max(-MAX_AIM, Math.min(MAX_AIM, Math.atan2(py - START.y, dx)));
}

/** where the ball is after rolling `s` units along aim `a` (its foot, on the lane) */
export function ballAt(s: number, a: number): { x: number; y: number } {
  const y = START.y + Math.sin(a) * s;
  return { x: START.x + Math.cos(a) * s, y: Math.min(LANE.bottom - 6, Math.max(LANE.top + 6, y)) };
}

/** how far the ball rolls before it comes to rest at the lane's end */
export function rollLength(a: number): number {
  return (STOP_X - START.x) / Math.cos(a);
}

/** the speed at distance s: it eases out down the lane (Kelvin's spec) and never quite stops before the end */
export function speedAt(plan: NoelBowlingPlan, s: number, len: number): number {
  const q = Math.min(1, s / len);
  return plan.speed * (1 - 0.62 * q * q) ;
}

/** a little aim help for small hands: lean the aim toward the nearest standing pin */
export function assistAim(a: number, pins: Pin[], standing: Set<number>, help: number): number {
  let best: number | null = null;
  for (const p of pins) {
    if (!standing.has(p.id)) continue;
    const pa = Math.atan2(p.y - START.y, p.x - START.x);
    if (best === null || Math.abs(pa - a) < Math.abs(best - a)) best = pa;
  }
  if (best === null) return a;
  return Math.max(-MAX_AIM, Math.min(MAX_AIM, a + (best - a) * help));
}

export interface Hit { id: number; dx: number; dy: number; by: 'ball' | 'pin' }

/** pins the ball touches at its foot (x, y), moving in direction (ux, uy) */
export function ballHits(x: number, y: number, ux: number, uy: number, pins: Pin[], standing: Set<number>): Hit[] {
  const out: Hit[] = [];
  for (const p of pins) {
    if (!standing.has(p.id)) continue;
    const dx = p.x - x, dy = p.y - y;
    if (Math.hypot(dx, dy) < R * 0.92 + PIN_R) {
      // it flies off along the push: away from the ball, mostly forward
      const d = Math.hypot(dx, dy) || 1;
      out.push({ id: p.id, ...unit(ux * 0.8 + dx / d, uy * 0.8 + dy / d * 1.3), by: 'ball' });
    }
  }
  return out;
}

/** pins a falling pin knocks as it slides from (x, y) along (ux, uy) */
export function pinHits(x: number, y: number, ux: number, uy: number, pins: Pin[], standing: Set<number>): Hit[] {
  const out: Hit[] = [];
  for (const p of pins) {
    if (!standing.has(p.id)) continue;
    const dx = p.x - x, dy = p.y - y;
    const along = dx * ux + dy * uy;
    if (along < 0 || along > SLIDE + PIN_R) continue;
    const across = Math.abs(dx * uy - dy * ux);
    if (across < PIN_R * 2.3) out.push({ id: p.id, ...unit(ux + dx * 0.02, uy + dy * 0.02), by: 'pin' });
  }
  return out;
}

/** pins near the ball's path that only get a wobble (touched, not knocked) */
export function nearMiss(x: number, y: number, p: Pin): boolean {
  return Math.hypot(p.x - x, p.y - y) < R + PIN_R + 10;
}

function unit(x: number, y: number) { const d = Math.hypot(x, y) || 1; return { dx: x / d, dy: y / d }; }

/** play one roll straight through (no drawing): which pins fall, for the checks and the robot */
export function simulateRoll(plan: NoelBowlingPlan, pins: Pin[], standingIn: Set<number>, aim: number): Set<number> {
  const standing = new Set(standingIn);
  const fallen = new Set<number>();
  const a = assistAim(aim, pins, standing, plan.assist);
  const len = rollLength(a);
  const ux = Math.cos(a), uy = Math.sin(a);
  const queue: { id: number; dx: number; dy: number }[] = [];
  for (let s = 0; s <= len; s += 2) {
    const b = ballAt(s, a);
    for (const h of ballHits(b.x, b.y, ux, uy, pins, standing)) { standing.delete(h.id); fallen.add(h.id); queue.push(h); }
    while (queue.length) {
      const h = queue.shift()!;
      const p = pins[h.id];
      for (const k of pinHits(p.x, p.y, h.dx, h.dy, pins, standing)) { standing.delete(k.id); fallen.add(k.id); queue.push(k); }
    }
  }
  return fallen;
}

/** the aim that heads straight for the middle of the standing pins */
export function aimAtPins(pins: Pin[], standing: Set<number>): number {
  const left = pins.filter(p => standing.has(p.id));
  if (!left.length) return 0;
  const front = left.reduce((a, p) => (p.x < a.x ? p : a), left[0]);
  const y = left.reduce((a, p) => a + p.y, 0) / left.length * 0.5 + front.y * 0.5;
  return Math.max(-MAX_AIM, Math.min(MAX_AIM, Math.atan2(y - START.y, front.x - START.x)));
}

// ── Starlight (never a score) ──
export const STAR = { pin: 1, strike: 10, jackpot: 10, streak: 3 };
/** rolls in a row that knock at least one pin, for a "Streak 3" */
export const STREAK_AT = 3;
