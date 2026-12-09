// ── Noel rolls like a panda ball (Kelvin 2026-12-08) ──
// Kelvin's 8-pose sheet (public/characters/{,painted/}noel/roll/, cut by
// scripts/noel-roll-art.py): ready → squat → tuck → BALL, then the ball
// tumbles along with shrinking bounces (a little squash on each landing),
// slows, rocks back and forth, and he sits up dizzy → gets up → ta-da hop →
// stands ready. As an entrance he arrives already rolling from off screen;
// with `curl` he starts standing in view and curls up first.
//
// This file is only the motion: a pure function from time to pose, so the
// component (components/characters/RollingNoel.tsx), the film export
// (scripts/noel-roll-film.mjs) and the checks (tests/logic/noel-roll.spec.ts,
// tests/look/noel-roll.spec.ts) all agree.
//
// Rules the checks hold this to:
//  - grounded: between bounces the ball's bottom sits on the ground line;
//  - no sliding: the ball turns exactly as far as it rolls (angle = distance / radius);
//  - he stops upright: the roll is whole turns, so the ball ends the way he
//    sits up (face forward), never upside down;
//  - squash keeps his size (width × height stays the same) and stays gentle.

export type RollFrame = 'ready' | 'squat' | 'tuck' | 'ball' | 'sit' | 'getup' | 'tada';
export const ROLL_POSES: RollFrame[] = ['ready', 'squat', 'tuck', 'ball', 'sit', 'getup', 'tada'];

/** each picture's size in sheet pixels; the ball is SHEET_BALL px across on the sheet */
export const SHEET_BALL = 302;
export const POSE_PX: Record<Exclude<RollFrame, 'ball'>, [number, number]> = {
  ready: [337, 450], squat: [307, 374], tuck: [289, 354],
  sit: [286, 385], getup: [336, 403], tada: [338, 421],
};
/** the ball pictures are squares centred on the ball, which fills this share (noel-roll-art.py) */
export const BALL_FILL = 0.8;

export interface RollOptions {
  /** start standing in view and curl up first (otherwise he arrives already rolling) */
  curl?: boolean;
  /** whole turns the ball rolls (whole, so he stops upright) */
  turns?: number;
}

const CURL = { ready: 0.3, squat: 0.16, tuck: 0.14 };
const CURL_TIME = CURL.ready + CURL.squat + CURL.tuck;
const ROLL = 1.7;     // tumbling with bounces
const ROCK = 0.55;    // stopped, rocking back and forth
const SIT = 0.7;      // sitting up dizzy
const GETUP = 0.3;    // pushing up from a crouch
const TADA = 0.5;     // the hop

/** seconds where each part starts */
export function rollTimes(o: RollOptions = {}) {
  const roll = o.curl ? CURL_TIME : 0;
  const rock = roll + ROLL;
  const sit = rock + ROCK;
  const getup = sit + SIT;
  const tada = getup + GETUP;
  const end = tada + TADA;
  return { roll, rock, sit, getup, tada, end };
}
export const ROLL_DURATION = rollTimes().end;

export interface RollPose {
  frame: RollFrame;
  /** ball centre x, in ball radii from his end spot (negative = still coming) */
  x: number;
  /** height of his lowest point above the ground, in ball radii (0 = touching) */
  lift: number;
  /** ball rotation in radians (clockwise when rolling to the right) */
  angle: number;
  /** squash, anchored at the ground (sx * sy === 1) */
  sx: number;
  sy: number;
  /** how far out his scarf flies behind the rolling ball, 0-1 (Kelvin
   *  2026-12-08: like in his running pictures). Missing = 0. */
  tail?: number;
}

// bounce heights in radii, shrinking. Kelvin 2026-12-08: "not too much, but
// nice with a lil bounce": two small hops, never higher than half a ball.
const TADA_HOP = 0.4; // the ta-da pop, a small hop too
export const BOUNCES = [0.45, 0.15];
const BOUNCE_SHARE = 0.24; // the first hop's share of the roll (about 0.4 s)
const SQUASH = 0.1;               // most a landing squashes

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (p: number) => 1 - Math.pow(1 - p, 2.2);
const squash = (amount: number) => { const sy = 1 - amount; return { sx: 1 / sy, sy }; };

export const rollDistance = (o: RollOptions = {}) => 2 * Math.PI * (o.turns ?? (o.curl ? 1 : 3));

/** distance rolled (radii) at time t since the ball started rolling */
export function rolled(dt: number, o: RollOptions = {}): number {
  return rollDistance(o) * easeOut(clamp01(dt / ROLL));
}

export function rollPose(t: number, o: RollOptions = {}): RollPose {
  t = Math.max(0, t);
  const T = rollTimes(o);
  const D = rollDistance(o);
  const still = (frame: RollFrame, x: number, sq = 0): RollPose => ({ frame, x, lift: 0, angle: 0, ...squash(sq) });

  if (t < T.roll) {
    // curling up where he stands (the ball's middle starts D radii back)
    if (t < CURL.ready) return still('ready', -D);
    if (t < CURL.ready + CURL.squat) return still('squat', -D, 0.06);
    return still('tuck', -D, 0.04);
  }
  if (t < T.rock) {
    const p = (t - T.roll) / ROLL;
    const d = rolled(t - T.roll, o);
    // bounces: each an arc as long as a real hop that high (time grows with
    // the square root of the height), at the start of the roll
    let lift = 0;
    let sq = 0;
    let from = 0;
    for (const h of BOUNCES) {
      const share = BOUNCE_SHARE * Math.sqrt(h / BOUNCES[0]);
      if (p < from + share) {
        const q = (p - from) / share;
        lift = h * 4 * q * (1 - q);
        const edge = Math.min(q, 1 - q);
        if (edge < 0.12) sq = SQUASH * (h / BOUNCES[0]) * (1 - edge / 0.12);
        else if (q < 0.5) sq = -0.05 * (h / BOUNCES[0]);
        break;
      }
      from += share;
    }
    // the scarf flies while he rolls fast and drops away as he slows to a stop
    const tail = Math.min(1, Math.max(0, (D - d - 0.3) / 1.2));
    return { frame: 'ball', x: d - D, lift, angle: d, ...squash(sq), tail };
  }
  if (t < T.sit) {
    // rocking: shrinking tips each way, still rolling (no sliding), ending upright
    const q = (t - T.rock) / ROCK;
    const tip = 0.3 * Math.sin(q * Math.PI * 3) * (1 - q);
    return { frame: 'ball', x: tip, lift: 0, angle: D + tip, sx: 1, sy: 1 };
  }
  if (t < T.getup) {
    // sits up dizzy, with a soft settle
    const q = (t - T.sit) / SIT;
    return still('sit', 0, q < 0.25 ? 0.08 * Math.sin((q / 0.25) * Math.PI) : 0);
  }
  if (t < T.tada) return still('getup', 0, 0.05);
  if (t < T.end) {
    // ta-da: spring up, land
    const q = (t - T.tada) / TADA;
    let lift = 0;
    let sq = 0;
    if (q < 0.8) { const h = q / 0.8; lift = TADA_HOP * 4 * h * (1 - h); sq = h < 0.25 ? -0.05 : 0; }
    else sq = 0.08 * (1 - (q - 0.8) / 0.2);
    return { frame: 'tada', x: 0, lift, angle: 0, ...squash(sq) };
  }
  return still('ready', 0);
}
