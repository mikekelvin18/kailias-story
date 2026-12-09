import { test, expect } from '@playwright/test';
import { tidyPlan, item, stepLine, allStepLines, stepsFor, ITEMS, TIDY_STORIES } from '../../lib/tidyUp';
import { drumBeat, judgeBeat, beatTimes, tapsFor, mixedFor, PARADES } from '../../lib/drumParade';
import { talkPlan, talkCap, sceneAsks, SCENES, allTalkLines } from '../../lib/pictureTalk';
import { hasThing } from '../../components/art/things';

// Tidy-Up Helper, Drum Parade and Picture Talk (2026-12-08): the level plans
// change every level, stay inside their ages, and only ever name what is drawn.

const PET_SPECIES = ['fox', 'owl', 'turtle', 'dragon']; // those are the buddies Flick, Sage, Shelly, Ember

test('tidy-up: every order is doable, grows with the levels, and the story changes each level', () => {
  let prevStory = '';
  let prevOrders = '';
  for (let L = 1; L <= 40; L++) {
    const p = tidyPlan(L);
    expect(p.story.id, `level ${L}: same visitor as the level before`).not.toBe(prevStory);
    const key = JSON.stringify(p.orders.map(o => o.steps));
    expect(key, `level ${L}: same orders as the level before`).not.toBe(prevOrders);
    for (const o of p.orders) {
      expect(o.steps.length).toBe(stepsFor(L));
      expect(new Set(o.steps).size, `level ${L}: a thing asked twice`).toBe(o.steps.length);
      expect(new Set(o.floor).size, `level ${L}: a thing on the floor twice`).toBe(o.floor.length);
      for (const s of o.steps) expect(o.floor, `level ${L}: ${s} is asked for but not on the floor`).toContain(s);
      expect(o.floor.length).toBeLessThanOrEqual(8);
    }
    // from level 6 one order a level holds the red and green block together
    if (L >= 6) expect(p.orders.some(o => o.floor.includes('block-red') && o.floor.includes('block-green'))).toBe(true);
    prevStory = p.story.id; prevOrders = key;
  }
});

test('tidy-up: every thing and visitor is drawable and every sentence reads right', () => {
  for (const it of ITEMS) expect(hasThing(it.thing), it.thing).toBe(true);
  for (const s of TIDY_STORIES) expect(PET_SPECIES).not.toContain(s.who);
  expect(stepLine('cup', 0, 1)).toBe('Put the cup in the sink.');
  expect(stepLine('book', 0, 3)).toBe('First, put the book on the bookshelf.');
  expect(stepLine('hat', 2, 3)).toBe('Last, put the hat on the hook.');
  for (const l of allStepLines()) { expect(l).toMatch(/^[A-Z].*\.$/); expect(l).not.toMatch(/Noel/); }
  expect(item('teddy').home).toBe('toybox');
});

test('drum parade: steady beats first, then long and short; every round its own beat', () => {
  for (let L = 1; L <= 40; L++) {
    const beats = [0, 1, 2, 3].map(r => drumBeat(L, r));
    for (const b of beats) {
      expect(b.taps).toBe(tapsFor(L));
      expect(b.gaps.length).toBe(b.taps - 1);
      if (!mixedFor(L)) expect(new Set(b.gaps).size).toBe(1);
      else {
        expect(new Set(b.gaps).size, `level ${L}: a long-short level with an even beat`).toBeGreaterThan(1);
        for (let i = 1; i < b.gaps.length; i++) expect(b.gaps[i] === 2 && b.gaps[i - 1] === 2).toBe(false);
      }
    }
    if (mixedFor(L) && L >= 8) expect(new Set(beats.map(b => b.gaps.join())).size, `level ${L}: rounds all the same beat`).toBeGreaterThan(1);
  }
  for (const p of PARADES) { expect(PET_SPECIES).not.toContain(p.who); for (const j of p.joiners) expect(PET_SPECIES).not.toContain(j); }
});

test('drum parade: the judge hears the beat like a person (tempo free, long-short must show)', () => {
  const b = { taps: 4, gaps: [1, 0.5, 2] };
  const exact = beatTimes(b, 600);
  expect(judgeBeat(b, exact)).toBe(true);
  expect(judgeBeat(b, beatTimes(b, 400))).toBe(true); // faster is fine
  expect(judgeBeat(b, exact.map((t, i) => t + [0, 60, -40, 70][i]))).toBe(true); // wobbly hands are fine
  expect(judgeBeat(b, [0, 500, 1000, 1500])).toBe(false); // all even is not this beat
  expect(judgeBeat(b, exact.slice(0, 3))).toBe(false); // stopped early
  expect(judgeBeat(b, [0, 500, 1000, 1500], true)).toBe(true); // under 3: the count is enough
  const steady = { taps: 3, gaps: [1, 1] };
  expect(judgeBeat(steady, [0, 600, 1250])).toBe(true);
  expect(judgeBeat(steady, [0, 200, 1300])).toBe(false);
});

test('picture talk: asks stay under the level cap, the hardest comes last, and only drawn friends are named', () => {
  let prevScene = '';
  for (let L = 1; L <= 40; L++) {
    const p = talkPlan(L);
    expect(p.scene.id, `level ${L}: same picture as the level before`).not.toBe(prevScene);
    expect(p.asks.length).toBe(4);
    for (const a of p.asks) expect(a.age).toBeLessThanOrEqual(talkCap(L));
    const ages = p.asks.map(a => a.age);
    expect([...ages].sort((x, y) => x - y)).toEqual(ages);
    if (L <= 2) expect(p.asks.every(a => a.kind === 'find')).toBe(true); // little ones point
    prevScene = p.scene.id;
  }
  for (const sc of SCENES) {
    expect(sc.actors.length).toBe(5);
    for (const a of sc.actors) { expect(hasThing(a.thing), a.thing).toBe(true); expect(PET_SPECIES).not.toContain(a.who); }
    for (const a of sceneAsks(sc)) for (const i of a.actors) expect(sc.actors[i]).toBeTruthy();
    expect(new Set(sc.actors.map(a => a.thingName)).size, `${sc.id}: two friends with the same thing`).toBe(5);
  }
  for (const l of allTalkLines()) { expect(l).toMatch(/^[A-Z].*[.?!]$/); expect(l).not.toMatch(/Noel/); }
});
