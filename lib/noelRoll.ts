// ── Noel's roll-in entrance (Kelvin 2026-12-08) ──
// Noel tumbles in like a real panda: curled into a ball he rolls across the
// ground with a few shrinking bounces (squashing a little on every landing),
// slows down, rocks back and forth, sits up dizzy, then pops up with a ta-da.
//
// This file is only the motion: a pure function from time to pose, so the
// game component (components/characters/RollingNoel.tsx), the video export
// and the automatic check (tests/logic/noel-roll.spec.ts) all agree.
// The pictures are Kelvin's ChatGPT art in public/characters/noel/roll/.
//
// Rules the check holds this to:
//  - grounded: whenever the ball isn't in a bounce, its bottom sits exactly
//    on the ground line (no floating, no sinking);
//  - no sliding: the ball turns exactly as far as it rolls (angle = distance
//    / radius), so it really rolls instead of skating;
//  - squash keeps his size (width × height stays the same) and stays gentle.

export type RollFrame = 'ball' | 'ball-front' | 'sit' | 'pop' | 'stand';

export const ROLL_FRAMES: Record<Exclude<RollFrame, 'stand'>, string> = {
  ball: '/characters/noel/roll/ball.png',
  'ball-front': '/characters/noel/roll/ball-front.png',
  sit: '/characters/noel/roll/sit.png',
  pop: '/characters/noel/roll/pop.png',
};

/** seconds, start of each part of the entrance */
export const ROLL_TIMES = {
  roll: 0,        // tumbling in with bounces
  rock: 1.6,      // stopped, rocking back and forth on the spot
  sit: 2.15,      // uncurled, sitting dizzy
  pop: 2.85,      // ta-da hop
  stand: 3.35,    // standing, entrance over
} as const;
export const ROLL_DURATION = ROLL_TIMES.stand;

export interface RollPose {
  frame: RollFrame;
  /** ball centre x, in units of the ball's radius from the end spot (negative = still coming) */
  x: number;
  /** height of the ball's bottom above the ground, in radii (0 = touching) */
  lift: number;
  /** rotation in radians (clockwise when rolling to the right) */
  angle: number;
  /** squash: width and height scale, anchored at the bottom (sx * sy === 1) */
  sx: number;
  sy: number;
}

/** how far he rolls, in ball radii (about two and a half turns) */
export const ROLL_DISTANCE = 16;
const BOUNCES = [1.15, 0.55, 0.22]; // bounce heights in radii, shrinking
const SQUASH = 0.16;                // most a landing squashes (16 %)

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** eases out: fast at first, gently slowing to a stop */
const easeOut = (p: number) => 1 - Math.pow(1 - p, 2.2);

/** distance rolled (radii) at time t, 0 → ROLL_DISTANCE */
export function rolled(t: number): number {
  return ROLL_DISTANCE * easeOut(clamp01(t / ROLL_TIMES.rock));
}

/** squash that keeps his size: wider and shorter, or taller and thinner */
function squash(amount: number): { sx: number; sy: number } {
  const sy = 1 - amount;
  return { sx: 1 / sy, sy };
}

export function rollPose(t: number): RollPose {
  t = Math.max(0, t);
  if (t < ROLL_TIMES.rock) {
    const d = rolled(t);
    // bounces: each one an arc over an equal share of the roll's first 80 %
    const p = t / ROLL_TIMES.rock;
    const share = 0.8 / BOUNCES.length;
    let lift = 0;
    let sq = 0;
    const i = Math.floor(p / share);
    if (i < BOUNCES.length) {
      const q = (p - i * share) / share; // 0..1 within this bounce
      lift = BOUNCES[i] * 4 * q * (1 - q);
      // squash right at each landing (and the first touch-down), stretch a bit going up
      const edge = Math.min(q, 1 - q);
      if (edge < 0.12) sq = SQUASH * (BOUNCES[i] / BOUNCES[0]) * (1 - edge / 0.12);
      else if (q < 0.5) sq = -0.05 * (BOUNCES[i] / BOUNCES[0]);
    }
    const s = squash(sq);
    return { frame: 'ball', x: d - ROLL_DISTANCE, lift, angle: d, ...s };
  }
  if (t < ROLL_TIMES.sit) {
    // rocking: a few shrinking back-and-forth tips, rolling a hair each way (still no sliding)
    const q = (t - ROLL_TIMES.rock) / (ROLL_TIMES.sit - ROLL_TIMES.rock);
    const tip = 0.32 * Math.sin(q * Math.PI * 3) * (1 - q);
    return { frame: 'ball', x: tip, lift: 0, angle: ROLL_DISTANCE + tip, sx: 1, sy: 1 };
  }
  if (t < ROLL_TIMES.pop) {
    // sits up: a soft settle squash, then still and dizzy
    const q = (t - ROLL_TIMES.sit) / (ROLL_TIMES.pop - ROLL_TIMES.sit);
    const s = squash(q < 0.3 ? 0.1 * Math.sin((q / 0.3) * Math.PI) : 0);
    return { frame: 'sit', x: 0, lift: 0, angle: 0, ...s };
  }
  if (t < ROLL_TIMES.stand) {
    // ta-da: crouch, hop, land
    const q = (t - ROLL_TIMES.pop) / (ROLL_TIMES.stand - ROLL_TIMES.pop);
    let lift = 0;
    let sq = 0;
    if (q < 0.15) sq = 0.12 * (q / 0.15);
    else if (q < 0.85) { const h = (q - 0.15) / 0.7; lift = 0.9 * 4 * h * (1 - h); sq = h < 0.3 ? -0.06 : 0; }
    else sq = 0.1 * (1 - (q - 0.85) / 0.15);
    return { frame: 'pop', x: 0, lift, angle: 0, ...squash(sq) };
  }
  return { frame: 'stand', x: 0, lift: 0, angle: 0, sx: 1, sy: 1 };
}
