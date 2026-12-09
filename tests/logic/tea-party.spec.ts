import { test, expect } from '@playwright/test';
import { teaPlan, teaCap, TEA_MOMENTS, TEA_THEMES, TEA_WINDOW, GUEST_NAME } from '../../lib/teaParty';
import { hasThing } from '../../components/art/things';

// The Tea Party's level plan: every level is a new party, never asks past
// its age cap, never repeats the level before, never seats a guest twice.

test('tea party: levels 1–60 stay inside their age window and change every level', () => {
  let prev: string[] = [];
  let prevTheme = '';
  for (let L = 1; L <= 60; L++) {
    const p = teaPlan(L);
    const ids = p.moments.map(m => m.id);
    expect(p.moments.length, `level ${L} guests`).toBeGreaterThanOrEqual(3);
    expect(new Set(p.moments.map(m => m.who)).size, `level ${L}: a guest came twice`).toBe(p.moments.length);
    for (const m of p.moments) {
      expect(m.age, `level ${L}: ${m.id} is older than the cap`).toBeLessThanOrEqual(teaCap(L));
      expect(m.age, `level ${L}: ${m.id} is far below the cap`).toBeGreaterThanOrEqual(teaCap(L) - TEA_WINDOW);
    }
    expect(ids.filter(id => prev.includes(id)), `level ${L} repeats the level before`).toEqual([]);
    expect(p.theme.id, `level ${L} is the same party as the level before`).not.toBe(prevTheme);
    // a goodbye is always the last visit of the party
    expect(p.moments.slice(0, -1).some(m => m.leaves), `level ${L}: someone left before the end`).toBe(false);
    expect(p.choices).toBe(teaCap(L) < 42 ? 2 : 3);
    prev = ids; prevTheme = p.theme.id;
  }
});

test('tea party: the little ones get two choices, whatever the level', () => {
  for (let L = 1; L <= 30; L++) expect(teaPlan(L, 2).choices).toBe(2);
});

test('tea party: every moment is well formed, Noel speaks as I, every guest and treat is drawable', () => {
  const ids = new Set<string>();
  for (const m of TEA_MOMENTS) {
    expect(ids.has(m.id), `${m.id} twice`).toBe(false); ids.add(m.id);
    expect(GUEST_NAME[m.who], `${m.id}: ${m.who} has no name`).toBeTruthy();
    // the story names whoever is on screen (the guest), never a missing one
    expect(m.ask, `${m.id}: the ask must name the guest`).toContain(GUEST_NAME[m.who]!);
    for (const line of [m.ask, m.yay]) expect(line, `${m.id}: Noel speaks as "I", never "Noel"`).not.toMatch(/\bNoel\b/);
    expect(new Set([m.kind, ...m.oops]).size).toBe(3);
    for (const t of [m.ask, m.kind, ...m.oops, m.yay]) expect(t, `${m.id}: a sentence must end with . ! or ?`).toMatch(/[.!?]$/);
  }
  for (const t of TEA_THEMES) for (const id of t.treats) expect(hasThing(id), `${t.id}: ${id} is not drawn`).toBe(true);
});
