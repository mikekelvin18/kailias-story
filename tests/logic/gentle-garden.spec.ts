import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  SHAPES, STARS, STEM_IN, easeOut, easeOutBack, gardenPlan, growSprigs, insideShape, isCritical, judgeCut,
  popupAt, sceneFor, shapeFor, shapePercent, sprigFits, stubAfter, type Sprig,
} from '../../lib/gentleGarden';
import { levelRandom } from '../../lib/levels';

// Gentle Garden's rules (lib/gentleGarden.ts), Kelvin's spec of 2026-12-09.

test('Kelvin\'s levels: Moon Courtyard 45, Rain Veranda 80, Spring Garden 110 (school-age)', () => {
  expect([1, 2, 3].map(L => gardenPlan(L, 'big').target)).toEqual([45, 80, 110]);
  expect([1, 2, 3].map(L => sceneFor(L).name)).toEqual(['Moon Courtyard', 'Rain Veranda', 'Spring Garden']);
  // a new shape to match every level, the first three all different
  expect(new Set([1, 2, 3].map(L => shapeFor(L).id)).size).toBe(3);
  for (let L = 2; L <= 40; L++) expect(shapeFor(L).id, `level ${L} repeats the shape before it`).not.toBe(shapeFor(L - 1).id);
  // younger players: smaller target, wider clean zone
  expect(gardenPlan(1, 'tiny', 56).target).toBeLessThan(45);
  expect(gardenPlan(1, 'tiny', 56).cleanTol).toBeGreaterThan(gardenPlan(1, 'big', 24).cleanTol);
});

test('every shape, level and age can always grow its sprigs (never stuck, never on Kailia or Noel)', () => {
  for (const shape of SHAPES) {
    for (const tier of ['tiny', 'small', 'big'] as const) {
      for (const L of [1, 3, 8, 20]) {
        const plan = gardenPlan(L, tier);
        let id = 1;
        const rand = levelRandom(L * 7 + 1, 99);
        const row = growSprigs(shape, [], 3, plan, rand, () => id++, true);
        expect(row.length, `${shape.id} L${L} ${tier}: a row for a Critical`).toBe(3);
        const all = [...row, ...growSprigs(shape, row, plan.sprigs - 3, plan, rand, () => id++)];
        expect(all.length, `${shape.id} L${L} ${tier}`).toBe(plan.sprigs);
        for (const s of all) {
          const tip = { x: s.b.x + s.n.x * s.len, y: s.b.y + s.n.y * s.len };
          expect(insideShape(shape, tip), 'a sprig pokes OUT of the line').toBe(false);
          expect(tip.y).toBeLessThan(345);
          expect((tip.x < 96 || tip.x > 304) && tip.y > 300, 'clear of the characters').toBe(false);
        }
      }
    }
  }
});

const plan = gardenPlan(1, 'big');
const sprig: Sprig = { id: 1, pad: 0, b: { x: 200, y: 100 }, n: { x: 0, y: -1 }, full: 40, len: 40 };
/** a horizontal cut across the upward sprig, d units outside its line */
const cutAt = (d: number, s: Sprig = sprig) => judgeCut(s, { x: 170, y: 100 - d }, { x: 230, y: 100 - d }, plan);

test('a cut on the line is clean, further out is close, inside the line is "gentle hands"', () => {
  expect(cutAt(0)?.kind).toBe('clean');
  expect(cutAt(plan.cleanTol - 1)?.kind).toBe('clean');
  expect(cutAt(-plan.insideTol + 1)?.kind).toBe('clean');
  expect(cutAt(plan.cleanTol + 4)?.kind).toBe('close');
  expect(cutAt(-plan.insideTol - 4)?.kind).toBe('inside');
  expect(cutAt(-STEM_IN - 5), 'deep in the leaves, away from the sprig: nothing happens').toBeNull();
  expect(judgeCut(sprig, { x: 100, y: 50 }, { x: 120, y: 50 }, plan), 'a line that misses it').toBeNull();
  // a close cut always leaves a shorter stub, so the tree always gets closer
  let s = { ...sprig };
  for (let i = 0; i < 8; i++) { const before = s.len; s = { ...s, len: stubAfter(s, s.len - 1) }; expect(s.len).toBeLessThan(before + 1e-9); }
});

test('a Critical is one long sweep with several clean cuts and nothing else', () => {
  expect(isCritical(3, 0, 80)).toBe(true);
  expect(isCritical(2, 0, 200)).toBe(true);
  expect(isCritical(2, 0, 60)).toBe(false);
  expect(isCritical(3, 1, 300)).toBe(false);
  expect(STARS).toEqual({ clean: 1, fruit: 1, critical: 10, streak: 3, jackpot: 25 });
});

test('popups rise 48 px over 700 ms with easeOut and fade only in the last 200 ms', () => {
  expect(popupAt(0)).toEqual({ rise: 0, opacity: 1 });
  expect(popupAt(500).opacity).toBe(1);
  expect(popupAt(600).opacity).toBeCloseTo(0.5, 5);
  expect(popupAt(700)).toEqual({ rise: 48, opacity: 0 });
  expect(popupAt(350).rise).toBeGreaterThan(24); // easeOut: past halfway at half time
  expect(easeOut(1)).toBe(1);
  expect(easeOutBack(0.6)).toBeGreaterThan(1); // "Cleared." overshoots, then settles
  expect(easeOutBack(1)).toBeCloseTo(1, 9);
});

test('Shape % rises as sprigs are trimmed and is 100 with nothing poking out', () => {
  const p = gardenPlan(2, 'big');
  const lens = [40, 40, 40, 40, 40, 40];
  let last = -1;
  for (let i = 0; i <= lens.length; i++) {
    const v = shapePercent(lens.slice(i).map(len => ({ len })), p);
    expect(v).toBeGreaterThan(last);
    last = v;
  }
  expect(last).toBe(100);
  expect(shapePercent(lens.map(len => ({ len })), p)).toBeLessThan(60);
});

test('nothing on the kids\' screen ever says wrong, lives, lose or game over', () => {
  const src = readFileSync('app/play/gentle-garden/page.tsx', 'utf8');
  const shown = [...src.matchAll(/'([^'\n]{3,})'|"([^"\n]{3,})"|>([^<>{}\n]{3,})</g)].map(m => m[1] ?? m[2] ?? m[3]).join(' | ');
  for (const bad of [/\bwrong\b/i, /\blives?\b/i, /\blose\b|\blost\b/i, /game over/i, /\bbad cut\b/i, /\bfail/i]) expect(shown).not.toMatch(bad);
  // Noel's exact words from the spec
  expect(src).toContain("'So close! Try again!'");
  expect(src).toContain("'Gentle hands, try again!'");
  // sound and background code never use Math.random (steady pictures, game-checks rule)
  expect(src).not.toMatch(/Math\.random/);
  expect(readFileSync('lib/gentleGarden.ts', 'utf8')).not.toMatch(/Math\.random/);
});

test('sprigs never sit on top of each other', () => {
  const shape = SHAPES[0];
  const others: Sprig[] = [{ ...sprig, b: { x: 205, y: 71 } }];
  const p = gardenPlan(1, 'big');
  expect(sprigFits(shape, { x: 210, y: 71 }, { x: 0, y: -1 }, 30, others)).toBe(false);
  expect(p.sprigs).toBeGreaterThanOrEqual(4);
});
