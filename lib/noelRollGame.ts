// ── Noel's Roll: the rules (no React) ──
// Kelvin (2026-12-08): "let's create Noel game rolling". Noel curls into a
// ball and rolls down the forest hill; the child taps to make him bounce
// over logs and rocks and up to catch fireflies. A bump is never a fail:
// Noel boings off giggling and keeps rolling. At the bottom a friend is
// waiting, and Noel rocks to a stop, sits up dizzy and pops up with a ta-da
// (lib/noelRoll.ts, Kelvin's 8 roll pictures).
//
// Everything is in "field units": the field is 400 wide and 300 tall, the
// ground line is GROUND units above the bottom, and Noel's ball stays at
// NOEL_X while the hill slides past. The page (app/play/noel-roll) only
// draws what these functions say; tests/logic/noel-roll-game.spec.ts
// checks every level leaves a real window for the tap.

import type { NoelRollPlan } from './gameCurves';
import { levelRandom } from './levels';

export const FIELD_W = 400;
export const FIELD_H = 300;
/** ground line, units above the field's bottom (the Trail's meadow path) */
export const GROUND = 28;
/** the ball's width */
export const BALL = 58;
export const R = BALL / 2;
/** where Noel rolls, units from the left */
export const NOEL_X = 150;
/** how high a bounce lifts the ball's bottom */
export const HOP_H = 95;

export type ItemKind = 'log' | 'rock' | 'bug';
export interface Item {
  id: number;
  kind: ItemKind;
  /** where it sits on the hill (units from the start) */
  at: number;
  /** fireflies: height of the firefly's middle above the ground */
  y: number;
}

/** obstacle sizes: half its width, and its height */
export const OBSTACLE: Record<'log' | 'rock', { half: number; h: number }> = {
  log: { half: 16, h: 24 },
  rock: { half: 13, h: 20 },
};
/** how much of the ball counts when touching a log (a soft, forgiving edge) */
const TOUCH = 0.35 * R;
/** a firefly's catch size around the ball */
export const BUG_R = 16;

export const hitHalf = (kind: 'log' | 'rock') => OBSTACLE[kind].half + TOUCH;

/** height of the ball's bottom `dt` seconds into a bounce */
export function hopLift(dt: number, hop: number): number {
  if (dt < 0 || dt > hop) return 0;
  const q = dt / hop;
  return HOP_H * 4 * q * (1 - q);
}

/** The level's hill: the same every time for the same level. */
export function makeCourse(plan: NoelRollPlan, level: number): Item[] {
  const rnd = levelRandom(level, 77);
  const items: Item[] = [];
  let at = plan.speed * 2.2; // a calm start before the first thing
  let id = 1;
  let lastBug = false;
  for (let i = 0; i < plan.items; i++) {
    const bug: boolean = rnd() < plan.bugs && !lastBug; // never two fireflies in a row
    if (bug) {
      const high = plan.highBugs && rnd() < 0.5;
      // a low firefly is caught by any bounce; a high one at the top of a bounce
      items.push({ id: id++, kind: 'bug', at, y: high ? HOP_H * 0.92 + R : HOP_H * 0.55 + R });
    } else {
      const kind: 'log' | 'rock' = rnd() < 0.6 ? 'log' : 'rock';
      items.push({ id: id++, kind, at, y: 0 });
      if (plan.doubles && rnd() < 0.3 && i + 1 < plan.items) {
        // bounce, land, bounce again
        at += plan.speed * (plan.hop + 0.55);
        items.push({ id: id++, kind: 'log', at, y: 0 });
        i++;
      }
    }
    lastBug = bug;
    at += plan.speed * plan.gap * (1 + rnd() * 0.3);
  }
  return items;
}

/** where the hill ends (the friend's picnic), units from the start */
export const courseEnd = (items: Item[], plan: NoelRollPlan) =>
  (items.length ? items[items.length - 1].at : 0) + plan.speed * 1.6;

/** Seconds of "tap now" for an obstacle: how early and how late a bounce can
 *  start and still clear it (0 = impossible). The window's middle is the best
 *  tap: the bounce peaks right over the obstacle. */
export function tapWindow(plan: NoelRollPlan, kind: 'log' | 'rock'): { early: number; late: number; width: number } {
  const { h } = OBSTACLE[kind];
  // the share of a bounce spent higher than the obstacle
  const a = (1 - Math.sqrt(1 - h / HOP_H)) / 2;
  const above = (1 - 2 * a) * plan.hop;
  const pass = (2 * hitHalf(kind)) / plan.speed; // time the ball is over it
  const width = Math.max(0, above - pass);
  // measured from the moment the obstacle's middle reaches Noel
  const early = -(a * plan.hop + pass / 2 + width);
  return { early, late: early + width, width };
}
