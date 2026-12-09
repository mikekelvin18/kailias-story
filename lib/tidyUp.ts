// ─── Tidy-Up Helper: content and level plan ──────────────────────────────────
// Owl's Tower (processing: following instructions). A friend is coming to
// visit Kailia's room, so Noel gives a tidy-up order of 1 to 5 steps ("First,
// put the cup in the sink. Then put the teddy bear in the toy box."). The
// child taps a thing on the floor, then the place it goes.
//
// Ages (how many steps most children can follow; review with a clinician):
//   1 step     ≈ 18 mo   (CDC 2022 18-month: follows one-step directions)
//   2 steps    ≈ 26 mo   (CDC 2022 2½-year: follows two-step instructions)
//   3 steps    ≈ 42 mo   (CDC 2022 4-year: 3-step related; Bayley/PLS ~3½–4 y)
//   4 steps    ≈ 58 mo
//   5 steps    ≈ 76 mo
//   from memory (the order is hidden once the child taps "I remember!"):
//              + 10 mo, only on bigger orders (3+ steps)
//   a lookalike on the floor (a red and a green block, the order names one):
//              + 4 mo
// Every level deals its own visiting friend and story (lib/variety.ts).

import type { SpeciesKey } from '@/components/characters/CritterSprite';
import { dealIndex, levelStory } from './variety';

export type PlaceId = 'toybox' | 'shelf' | 'sink' | 'bowl' | 'hook';

export interface TidyPlace { id: PlaceId; name: string; /** "in the toy box" */ where: string; }
export const PLACES: Record<PlaceId, TidyPlace> = {
  toybox: { id: 'toybox', name: 'toy box', where: 'in the toy box' },
  shelf: { id: 'shelf', name: 'bookshelf', where: 'on the bookshelf' },
  sink: { id: 'sink', name: 'sink', where: 'in the sink' },
  bowl: { id: 'bowl', name: 'fruit bowl', where: 'in the fruit bowl' },
  hook: { id: 'hook', name: 'hook', where: 'on the hook' },
};

export interface TidyItem { id: string; /** painted Thing id */ thing: string; name: string; home: PlaceId; /** look-alike group */ like?: string; }
export const ITEMS: TidyItem[] = [
  { id: 'teddy', thing: 'teddy', name: 'teddy bear', home: 'toybox' },
  { id: 'ball', thing: 'ball', name: 'ball', home: 'toybox' },
  { id: 'block-red', thing: 'block-red', name: 'red block', home: 'toybox', like: 'block' },
  { id: 'block-green', thing: 'block-green', name: 'green block', home: 'toybox', like: 'block' },
  { id: 'car', thing: 'car', name: 'little car', home: 'toybox' },
  { id: 'kite', thing: 'kite', name: 'kite', home: 'toybox' },
  { id: 'book', thing: 'book', name: 'book', home: 'shelf' },
  { id: 'flashlight', thing: 'flashlight', name: 'flashlight', home: 'shelf' },
  { id: 'cup', thing: 'cup-blue', name: 'cup', home: 'sink' },
  { id: 'spoon', thing: 'spoon', name: 'spoon', home: 'sink' },
  { id: 'apple', thing: 'apple', name: 'apple', home: 'bowl' },
  { id: 'banana', thing: 'banana', name: 'banana', home: 'bowl' },
  { id: 'pear', thing: 'pear', name: 'pear', home: 'bowl' },
  { id: 'hat', thing: 'hat', name: 'hat', home: 'hook' },
  { id: 'backpack', thing: 'backpack', name: 'backpack', home: 'hook' },
];
export const item = (id: string) => ITEMS.find(i => i.id === id)!;

/** Who is coming over, and why the room needs tidying. Whoever a story names is drawn at the door. */
export interface TidyStory { id: string; who: SpeciesKey; hello: string; thanks: string; }
export const TIDY_STORIES: TidyStory[] = [
  { id: 'bunny-visit', who: 'rabbit', hello: 'Bunny is coming over to play! Let\'s make the room cozy first.', thanks: 'Bunny loves the tidy room. Now there is space to play!' },
  { id: 'hedgehog-tea', who: 'hedgehog', hello: 'Hedgehog is coming for a story. Let\'s tidy up together!', thanks: 'Hedgehog curls up on the clean rug. So cozy!' },
  { id: 'squirrel-rain', who: 'squirrel', hello: 'It rained all day, and the room got messy. Squirrel is on the way!', thanks: 'Squirrel is here! What a nice tidy room.' },
  { id: 'frog-dance', who: 'frog', hello: 'Froggy wants to have a dance party here! We need a clear floor.', thanks: 'Froggy hops in. Now there is room to dance!' },
  { id: 'koala-nap', who: 'koala', hello: 'Koala is coming for a sleepover. Let\'s get the room ready!', thanks: 'Koala is so happy. The room is ready for the sleepover!' },
  { id: 'raccoon-build', who: 'raccoon', hello: 'Raccoon wants to build a fort with us. First, let\'s tidy up!', thanks: 'Raccoon is here. Let\'s build that fort!' },
  { id: 'deer-picnic', who: 'deer', hello: 'Little Deer is coming for an indoor picnic. Let\'s clear a spot!', thanks: 'Little Deer sits down for the picnic. Thank you for helping!' },
  { id: 'parrot-song', who: 'parrot', hello: 'Parrot is flying over to sing songs. Let\'s tidy the room first!', thanks: 'Parrot sings a happy tidy-up song!' },
];

/** The words that start each step, by its place in the order. */
const LEADS = ['First,', 'Then', 'Next,', 'After that,', 'Last,'];

/** One step as Noel says it: "First, put the cup in the sink." (one sentence, recorded once each) */
export function stepLine(itemId: string, at: number, of: number): string {
  const it = item(itemId);
  const lead = of === 1 ? 'Put' : at === of - 1 ? 'Last, put' : `${LEADS[Math.min(at, 3)]} put`;
  return `${lead} the ${it.name} ${PLACES[it.home].where}.`;
}

/** Every step sentence the game can say (for voice recording). */
export function allStepLines(): string[] {
  const out = new Set<string>();
  for (const it of ITEMS) {
    out.add(stepLine(it.id, 0, 1));
    for (let of = 2; of <= 5; of++) for (let at = 0; at < of; at++) out.add(stepLine(it.id, at, of));
  }
  return [...out];
}

export const stepsFor = (L: number) => (L <= 3 ? 1 : L <= 8 ? 2 : L <= 14 ? 3 : L <= 21 ? 4 : 5);
/** Bigger orders are hidden once the child taps "I remember!" (from level 12, on 3+ steps). */
export const hiddenFor = (L: number) => L >= 12 && stepsFor(L) >= 3;
/** A look-alike pair on the floor (red and green block) from level 6. */
export const lookalikeFor = (L: number) => L >= 6;
/** How many things lie on the floor (the order's things plus a few extra to leave). */
export const floorFor = (L: number) => Math.min(8, stepsFor(L) + (L <= 2 ? 1 : L <= 8 ? 2 : 3));
export const ordersFor = (L: number) => (L <= 2 ? 2 : 3);

const STEP_AGE = [0, 18, 26, 42, 58, 76];
export function tidyDemand(L: number): number {
  return STEP_AGE[stepsFor(L)] + (hiddenFor(L) ? 10 : 0) + (lookalikeFor(L) ? 4 : 0);
}

export interface TidyOrder { steps: string[]; floor: string[]; }
export interface TidyPlan { level: number; story: TidyStory; orders: TidyOrder[]; steps: number; hidden: boolean; }

/** The level's orders: each names different things, no thing twice in one order, never two things for one place in a row. */
export function tidyPlan(level: number): TidyPlan {
  const L = Math.max(1, Math.floor(level));
  const n = stepsFor(L), floorN = floorFor(L);
  const orders: TidyOrder[] = [];
  let k = 0;
  const draw = () => ITEMS[dealIndex(ITEMS.length, 'tidy-up', (L - 1) * 40 + k++)];
  for (let o = 0; o < ordersFor(L); o++) {
    // one order per level holds the look-alike pair (red and green block)
    const twins = lookalikeFor(L) && o === L % ordersFor(L);
    const steps: string[] = [];
    const floor: string[] = [];
    let guard = 0;
    while (steps.length < n && guard++ < 200) {
      const it = draw();
      if (steps.includes(it.id)) continue;
      // two steps in a row to the same place are too easy to guess
      if (steps.length && item(steps[steps.length - 1]).home === it.home && guard < 120) continue;
      // in look-alike levels the blocks come as a pair: one is asked for, both lie on the floor
      if (it.like) continue;
      steps.push(it.id);
    }
    floor.push(...steps);
    if (twins) {
      // ask for one block in the middle of the order, so the twin is always on the floor
      const want = dealIndex(2, 'tidy-up-block', L * 7 + o) === 0 ? 'block-red' : 'block-green';
      const at = Math.min(steps.length - 1, 1);
      steps[at] = want;
      // keep the twin step away from a toy-box neighbour
      for (const j of [at - 1, at + 1]) {
        if (j < 0 || j >= steps.length || item(steps[j]).home !== 'toybox') continue;
        for (let t = 0; t < 60; t++) { const r = draw(); if (r.home !== 'toybox' && !r.like && !steps.includes(r.id)) { steps[j] = r.id; break; } }
      }
      floor.splice(0, floor.length, ...steps);
    }
    for (const s of steps) {
      const it = item(s);
      if (it.like) { const twin = ITEMS.find(i => i.like === it.like && i.id !== it.id)!; if (!floor.includes(twin.id)) floor.push(twin.id); }
    }
    while (floor.length < floorN && guard++ < 400) {
      const it = draw();
      if (!floor.includes(it.id) && !it.like) floor.push(it.id);
    }
    orders.push({ steps, floor });
  }
  return { level: L, story: levelStory(TIDY_STORIES, 'tidy-up-story', L), orders, steps: n, hidden: hiddenFor(L) };
}

/** Gentle lines (never "wrong"). */
export const TIDY_WHICH_FIRST = 'Hmm, what did I ask for first? Let\'s listen again.';
export const TIDY_OTHER_PLACE = 'Hmm, let\'s find the place where it lives.';
export const TIDY_NOT_ASKED = 'That one can stay for now. What did I ask for?';
export const TIDY_GOOD = ['Yes, that\'s where it goes!', 'Great helping!', 'Tidy and neat!', 'You remembered!'];
export const TIDY_REMEMBER = 'Can you remember it all? Tap Look again if you need me.';
export const TIDY_ORDER_DONE = 'All done! You followed every step.';
