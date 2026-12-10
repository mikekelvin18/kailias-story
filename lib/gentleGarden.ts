// ── Gentle Garden: the rules (no drawing here) ──
// Kelvin 2026-12-09: a bonsai-trimming game. A glowing outline shows the
// shape the little tree should have; wild sprigs poke out past it. The
// child draws a trim line with a finger: a cut right on the glowing line is
// a clean cut, a cut further out is a close cut (the tip falls, a stub stays
// to try again), and a cut inside the line never hurts the tree: the sprig
// regrows and Noel says "Gentle hands". No lives, no losing.
//
// Everything is in field units: the garden is FIELD_W × FIELD_H, drawn
// scaled to the screen. Pure functions, so tests/logic can check them.

import type { DifficultyTier } from './difficulty';
import { levelStory } from './variety';
import { levelRandom } from './levels';

export const FIELD_W = 400;
export const FIELD_H = 520;
/** where the tree is rooted (the top of the pot): it sways around here */
export const ROOT = { x: 200, y: 418 };
export const GROUND_Y = 470;
/** the glowing trim line sits this far outside each leaf pad */
export const LINE_OUT = 9;
/** how far a sprig's stem reaches into its pad (a cut there is "inside") */
export const STEM_IN = 26;
/** the leafy tuft at a sprig's tip */
export const TUFT_R = 11;

export interface Pad { cx: number; cy: number; rx: number; ry: number }
export interface TreeShape { id: string; name: string; pads: Pad[] }

// The shapes a tree can be trimmed into. Pads stay inside x 100–300 and
// above y 330 so sprigs never reach Kailia and Noel at the sides.
// Bonsai "cloud pads" (Kelvin 2026-12-10: distinct shapes and an obvious
// spread of branches, never one big bubble): every shape is several flat
// pads with gaps between them, each pad on its own branch.
export const SHAPES: TreeShape[] = [
  { id: 'cloud-steps', name: 'cloud steps', pads: [
    { cx: 200, cy: 98, rx: 52, ry: 28 }, { cx: 110, cy: 172, rx: 54, ry: 27 },
    { cx: 286, cy: 206, rx: 56, ry: 27 }, { cx: 132, cy: 264, rx: 56, ry: 27 }] },
  { id: 'full-moon', name: 'full moon', pads: [
    { cx: 200, cy: 96, rx: 54, ry: 27 }, { cx: 106, cy: 162, rx: 47, ry: 27 }, { cx: 294, cy: 162, rx: 47, ry: 27 },
    { cx: 124, cy: 242, rx: 49, ry: 27 }, { cx: 276, cy: 242, rx: 49, ry: 27 }] },
  { id: 'heart', name: 'heart', pads: [
    { cx: 136, cy: 132, rx: 54, ry: 30 }, { cx: 264, cy: 132, rx: 54, ry: 30 },
    { cx: 200, cy: 220, rx: 72, ry: 27 }, { cx: 200, cy: 290, rx: 43, ry: 24 }] },
  { id: 'umbrella', name: 'umbrella', pads: [
    { cx: 200, cy: 94, rx: 50, ry: 26 }, { cx: 120, cy: 160, rx: 50, ry: 24 }, { cx: 280, cy: 160, rx: 50, ry: 24 },
    { cx: 60, cy: 228, rx: 40, ry: 22 }, { cx: 340, cy: 228, rx: 40, ry: 22 }] },
  { id: 'three-tiers', name: 'three tiers', pads: [
    { cx: 200, cy: 94, rx: 45, ry: 25 }, { cx: 140, cy: 166, rx: 49, ry: 25 }, { cx: 260, cy: 166, rx: 49, ry: 25 },
    { cx: 112, cy: 244, rx: 56, ry: 27 }, { cx: 288, cy: 244, rx: 56, ry: 27 }] },
  { id: 'twin-clouds', name: 'twin clouds', pads: [{ cx: 122, cy: 204, rx: 60, ry: 33 }, { cx: 278, cy: 146, rx: 60, ry: 33 }] },
  { id: 'windswept', name: 'windy day', pads: [
    { cx: 126, cy: 120, rx: 45, ry: 25 }, { cx: 220, cy: 172, rx: 54, ry: 27 },
    { cx: 300, cy: 232, rx: 52, ry: 26 }, { cx: 196, cy: 286, rx: 40, ry: 22 }] },
];

export interface Scene { id: 'moon' | 'rain' | 'spring'; name: string }
export const SCENES: Scene[] = [
  { id: 'moon', name: 'Moon Courtyard' },
  { id: 'rain', name: 'Rain Veranda' },
  { id: 'spring', name: 'Spring Garden' },
];

export interface GardenPlan {
  /** starlight to gather to clear the level (Kelvin: 45, 80, 110) */
  target: number;
  /** wild sprigs on the tree at once */
  sprigs: number;
  /** how far past the line (field units) a cut still counts as clean */
  cleanTol: number;
  /** how far inside the line a cut may land and still count as clean */
  insideTol: number;
  /** seconds between floating fruits */
  fruitEvery: number;
  /** fruit drift speed, field units a second */
  fruitSpeed: number;
  /** sprig lengths */
  minLen: number;
  maxLen: number;
}

/**
 * The level's plan. Levels 1–3 are Kelvin's (45, 80, 110 starlight for a
 * school-age player); after that the target keeps growing slowly. Younger
 * players get a smaller target, fewer sprigs and a wider clean zone:
 * `slack` is the band's path tolerance in screen pixels (lib/ageBands.ts,
 * 24 for 9–12 up to 56 for under-3s).
 */
export function gardenPlan(level: number, tier: DifficultyTier, slack = 28): GardenPlan {
  const L = Math.max(1, level);
  const base = L === 1 ? 45 : L === 2 ? 80 : L === 3 ? 110 : Math.min(220, 110 + 15 * (L - 3));
  const scale = tier === 'tiny' ? 0.6 : tier === 'small' ? 0.8 : 1;
  const ease = Math.max(0, slack - 24);
  return {
    target: Math.max(20, Math.round((base * scale) / 5) * 5),
    sprigs: Math.min(9, 4 + Math.ceil(L / 2)) - (tier === 'tiny' ? 2 : tier === 'small' ? 1 : 0),
    cleanTol: Math.max(9, 15 - 0.4 * Math.min(L, 10)) + ease * 0.5,
    insideTol: 5 + ease * 0.25,
    fruitEvery: tier === 'tiny' ? 3.2 : 4.5,
    fruitSpeed: (26 + Math.min(L, 12) * 1.2) * (tier === 'tiny' ? 0.6 : tier === 'small' ? 0.8 : 1),
    minLen: 30,
    maxLen: tier === 'tiny' ? 46 : 56,
  };
}

/** Level 1 is the Moon Courtyard, 2 the Rain Veranda, 3 the Spring Garden, then round again. */
export const sceneFor = (level: number): Scene => SCENES[(Math.max(1, level) - 1) % SCENES.length];

/** A new shape to match every level (the first three are fixed, then dealt fairly). */
export function shapeFor(level: number): TreeShape {
  if (level <= 3) return SHAPES[[0, 1, 2][level - 1]];
  return levelStory(SHAPES, 'gentle-garden', level);
}

// ── geometry ──
export interface Pt { x: number; y: number }

/** The point on pad p's trim line at angle a, and the outward direction there. */
export function linePoint(p: Pad, a: number): { b: Pt; n: Pt } {
  const rx = p.rx + LINE_OUT, ry = p.ry + LINE_OUT;
  const b = { x: p.cx + rx * Math.cos(a), y: p.cy + ry * Math.sin(a) };
  // the ellipse's outward normal
  const nx = Math.cos(a) / rx, ny = Math.sin(a) / ry;
  const l = Math.hypot(nx, ny);
  return { b, n: { x: nx / l, y: ny / l } };
}

/** Is a point inside the shape's trim line (inside any pad's line)? */
export function insideShape(shape: TreeShape, q: Pt, grow = 0): boolean {
  return shape.pads.some(p => {
    const rx = p.rx + LINE_OUT + grow, ry = p.ry + LINE_OUT + grow;
    return ((q.x - p.cx) / rx) ** 2 + ((q.y - p.cy) / ry) ** 2 < 1;
  });
}

export interface Sprig {
  id: number;
  pad: number;
  /** where it crosses the trim line, and the outward direction */
  b: Pt;
  n: Pt;
  /** full length outside the line when grown */
  full: number;
  /** its length now (shorter after a close cut) */
  len: number;
  /** sprigs grown side by side share a row number (one sweep trims them all) */
  row?: number;
}

/** Is there room for a sprig here: outside every other pad, away from the
 *  characters at the bottom corners, inside the garden, not on another sprig? */
export function sprigFits(shape: TreeShape, b: Pt, n: Pt, len: number, others: Sprig[]): boolean {
  // must be on the OUTER line (not buried inside a neighbouring pad)
  if (insideShape(shape, { x: b.x + n.x * 3, y: b.y + n.y * 3 })) return false;
  const tip = { x: b.x + n.x * (len + TUFT_R), y: b.y + n.y * (len + TUFT_R) };
  if (tip.x < 16 || tip.x > FIELD_W - 16 || tip.y < 40 || tip.y > 340) return false;
  // never pointing down into the pot or trunk, or into the characters' corners
  if (n.y > 0.75) return false;
  if ((tip.x < 96 || tip.x > FIELD_W - 96) && tip.y > 300) return false;
  // the whole outside part stays outside the shape
  for (let s = 6; s < len + TUFT_R + 6; s += 6) {
    const at = Math.min(s, len + TUFT_R);
    if (insideShape(shape, { x: b.x + n.x * at, y: b.y + n.y * at })) return false;
  }
  return others.every(o => Math.hypot(o.b.x - b.x, o.b.y - b.y) > 24);
}

/**
 * Grow `count` new sprigs on the shape. With `row`, they sit side by side
 * along one pad's edge, so one long sweep along the line can trim them all
 * (a Critical). `rand` is the level's repeatable random source.
 */
export function growSprigs(shape: TreeShape, others: Sprig[], count: number, plan: GardenPlan, rand: () => number, nextId: () => number, row = false): Sprig[] {
  const made: Sprig[] = [];
  for (let tries = 0; made.length < count && tries < 400; tries++) {
    const pi = Math.floor(rand() * shape.pads.length);
    const pad = shape.pads[pi];
    // mostly up and to the sides: where trees grow wild
    const a0 = -Math.PI / 2 + (rand() - 0.5) * Math.PI * 1.5;
    // side by side about 30 units apart along the line (wherever on the pad)
    const speed = Math.hypot((pad.rx + LINE_OUT) * Math.sin(a0), (pad.ry + LINE_OUT) * Math.cos(a0));
    const step = 30 / Math.max(1, speed);
    const group = row ? [a0, a0 + step, a0 - step] : [a0];
    const cand: Sprig[] = [];
    for (const a of group) {
      const { b, n } = linePoint(pad, a);
      const full = plan.minLen + rand() * (plan.maxLen - plan.minLen);
      if (!sprigFits(shape, b, n, full, [...others, ...made, ...cand])) break;
      cand.push({ id: 0, pad: pi, b, n, full, len: full });
    }
    if (cand.length !== group.length) continue;
    const rowId = row ? nextId() : undefined;
    for (const c of cand) { if (made.length < count) made.push({ ...c, id: nextId(), ...(row ? { row: rowId } : {}) }); }
  }
  return made;
}

// ── judging a cut ──
export type CutKind = 'clean' | 'close' | 'inside';
export interface CutResult { kind: CutKind; /** distance from the line along the sprig (+ outside) */ d: number; at: Pt }

/** Where two segments cross, as the share along the first one (or null). */
function cross(p: Pt, q: Pt, a: Pt, b: Pt): { t: number; u: number } | null {
  const r = { x: q.x - p.x, y: q.y - p.y }, s = { x: b.x - a.x, y: b.y - a.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((a.x - p.x) * s.y - (a.y - p.y) * s.x) / den;
  const u = ((a.x - p.x) * r.y - (a.y - p.y) * r.x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
}

/**
 * Does the trim-line piece p→q (tree coordinates) cut this sprig, and how?
 * The sprig is checked from deep in its pad (STEM_IN) out past its tuft.
 */
export function judgeCut(sp: Sprig, p: Pt, q: Pt, plan: GardenPlan): CutResult | null {
  const from = { x: sp.b.x - sp.n.x * STEM_IN, y: sp.b.y - sp.n.y * STEM_IN };
  const reach = sp.len + TUFT_R;
  const to = { x: sp.b.x + sp.n.x * reach, y: sp.b.y + sp.n.y * reach };
  const c = cross(from, to, p, q);
  if (!c) return null;
  const d = -STEM_IN + c.t * (STEM_IN + reach);
  const at = { x: from.x + (to.x - from.x) * c.t, y: from.y + (to.y - from.y) * c.t };
  if (d < -plan.insideTol) return { kind: 'inside', d, at };
  if (d <= plan.cleanTol) return { kind: 'clean', d, at };
  return { kind: 'close', d, at };
}

/** After a close cut at d, the stub left behind (always a little shorter, so the tree always gets closer). */
export function stubAfter(sp: Sprig, d: number): number {
  return Math.max(4, Math.min(d, sp.len * 0.7));
}

/** Does a trim-line piece slice a fruit at c (radius r)? */
export function slicesFruit(p: Pt, q: Pt, c: Pt, r: number): boolean {
  const vx = q.x - p.x, vy = q.y - p.y;
  const L2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((c.x - p.x) * vx + (c.y - p.y) * vy) / L2));
  return Math.hypot(p.x + vx * t - c.x, p.y + vy * t - c.y) <= r;
}

/** A long sweep with several clean cuts and nothing else is a Critical. */
export function isCritical(cleanInStroke: number, otherInStroke: number, strokeLen: number): boolean {
  if (otherInStroke > 0) return false;
  return cleanInStroke >= 3 || (cleanInStroke >= 2 && strokeLen >= 150);
}

/**
 * Shape %: how well the tree matches its outline. 100 when nothing pokes
 * out; every unit of sprig outside the line takes a little off.
 */
export function shapePercent(sprigs: { len: number }[], plan: GardenPlan): number {
  const out = sprigs.reduce((a, s) => a + s.len, 0);
  const worst = plan.sprigs * ((plan.minLen + plan.maxLen) / 2) * 1.6;
  return Math.max(0, Math.min(100, Math.round(100 * (1 - out / worst))));
}

// ── starlight (Kelvin chose starlight in place of points, 2026-12-10) ──
export const STARS = { clean: 1, fruit: 1, critical: 10, streak: 3, jackpot: 25 } as const;
/** a streak bonus every 3 clean cuts in a row */
export const STREAK_EVERY = 3;

/** easing used by every popup and counter */
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
export function easeOutBack(t: number): number {
  const c1 = 1.70158, c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/** "+1" popups: rise 48 px over 700 ms (easeOut), fade over the last 200 ms. */
export function popupAt(ms: number): { rise: number; opacity: number } {
  return { rise: 48 * easeOut(ms / 700), opacity: ms < 500 ? 1 : Math.max(0, 1 - (ms - 500) / 200) };
}

/** The level's repeatable random source (sprig spots, fruit timing). */
export const gardenRandom = (level: number) => levelRandom(Math.max(1, level) * 17 + 3, 4242);
