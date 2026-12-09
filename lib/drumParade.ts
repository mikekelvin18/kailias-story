// ─── Drum Parade: content and level plan ─────────────────────────────────────
// Echo Caves (processing: listening and copying a rhythm). The friend plays
// a little beat on its drum; the child copies it on the big drum. Each beat
// copied brings a new animal into the lantern parade.
//
// Ages (rhythm copying; review with a clinician / music therapist):
//   2 steady taps            ≈ 28 mo  (joins in with a steady beat, claps along)
//   3 steady taps            ≈ 32 mo
//   4 steady taps            ≈ 40 mo
//   3 beats, long and short  ≈ 48 mo  (copies a simple long–short pattern ~4 y)
//   4 beats, mixed           ≈ 54 mo
//   5 beats, mixed           ≈ 64 mo
//   6 beats, mixed           ≈ 74 mo
//   7 beats, mixed           ≈ 84 mo
//   8 beats, mixed           ≈ 96 mo
// Under 3 only the number of taps counts (the timing is not judged).
// Every level deals its own parade (lib/variety.ts), and every round its own beat.

import type { SpeciesKey } from '@/components/characters/CritterSprite';
import { levelStory, roundRandom, randPick } from './variety';

export interface DrumBeat {
  /** gaps between taps, in beats (1 = a step, 0.5 = quick, 2 = long) */
  gaps: number[];
  /** how many taps */
  taps: number;
}

export const tapsFor = (L: number) => (L <= 1 ? 2 : L <= 3 ? 3 : L <= 5 ? 4 : L <= 7 ? 3 : L <= 10 ? 4 : L <= 14 ? 5 : L <= 19 ? 6 : L <= 24 ? 7 : 8);
export const mixedFor = (L: number) => L >= 6;
export const beatMsFor = (L: number) => (L < 10 ? 600 : L < 20 ? 540 : 480);
export const ROUNDS = 4;

const STEADY_AGE: Record<number, number> = { 2: 28, 3: 32, 4: 40 };
const MIXED_AGE: Record<number, number> = { 3: 48, 4: 54, 5: 64, 6: 74, 7: 84, 8: 96 };
export function drumDemand(L: number): number {
  const n = tapsFor(L);
  return mixedFor(L) ? MIXED_AGE[n] : STEADY_AGE[n];
}

/** One round's beat: steady at first, then long and short gaps (never all the same, never two long in a row). */
export function drumBeat(level: number, round: number): DrumBeat {
  const L = Math.max(1, Math.floor(level));
  const n = tapsFor(L);
  if (!mixedFor(L)) return { taps: n, gaps: Array(n - 1).fill(1) };
  const rand = roundRandom('drum-parade', L, round);
  const choices = L < 11 ? [1, 1, 2, 0.5] : [1, 0.5, 2, 0.5];
  for (let tries = 0; tries < 50; tries++) {
    const gaps: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      let g = randPick(rand, choices);
      if (g === 2 && gaps[i - 1] === 2) g = 1;
      gaps.push(g);
    }
    if (new Set(gaps).size > 1) return { taps: n, gaps };
  }
  return { taps: n, gaps: [1, 0.5, 0.5, 1, 2, 1, 0.5].slice(0, n - 1) };
}

/** Tap times (ms from the first tap) for a beat at a tempo. */
export function beatTimes(b: DrumBeat, beatMs: number): number[] {
  const out = [0];
  for (const g of b.gaps) out.push(out[out.length - 1] + g * beatMs);
  return out;
}

/**
 * Does the child's tapping match the beat? The count must match. Then each
 * pair of neighbouring gaps is compared the way a listener hears it: where
 * the beat goes long–short (twice as long or more), the child's gaps must go
 * the same way by at least 1.4×; where the beat stays even, the child's gaps
 * must be within 1.7× of each other. Playing it all faster or slower is fine.
 * `countOnly` for under-3s.
 */
export function judgeBeat(b: DrumBeat, tapsMs: number[], countOnly = false): boolean {
  if (tapsMs.length !== b.taps) return false;
  if (countOnly || b.taps < 3) return true;
  const kid = tapsMs.slice(1).map((t, i) => t - tapsMs[i]);
  if (kid.some(g => g <= 40)) return false;
  for (let i = 1; i < kid.length; i++) {
    const want = b.gaps[i] / b.gaps[i - 1], got = kid[i] / kid[i - 1];
    if (want >= 2 && got < 1.4) return false;
    if (want <= 0.5 && got > 1 / 1.4) return false;
    if (want === 1 && (got > 1.7 || got < 1 / 1.7)) return false;
  }
  return true;
}

/** Who leads the parade, and the friends who join it, one per beat copied. */
export interface ParadeStory { id: string; who: SpeciesKey; hello: string; joiners: SpeciesKey[]; done: string; }
export const PARADES: ParadeStory[] = [
  { id: 'bee-lanterns', who: 'bee', hello: 'The bees are having a lantern parade tonight! Let\'s make music for it.', joiners: ['butterfly', 'frog', 'rabbit', 'squirrel'], done: 'What a bright, happy parade!' },
  { id: 'frog-pond', who: 'frog', hello: 'Froggy is leading a parade around the pond. Let\'s play the drum!', joiners: ['butterfly', 'swan', 'bee', 'deer'], done: 'The pond parade is marching home. Great drumming!' },
  { id: 'rabbit-carrot', who: 'rabbit', hello: 'Bunny is starting a carrot parade! Everyone needs a beat to march to.', joiners: ['hedgehog', 'squirrel', 'koala', 'raccoon'], done: 'The carrot parade had the best beat!' },
  { id: 'peacock-feathers', who: 'peacock', hello: 'Peacock is showing off her feathers in a parade. Let\'s give her a beat!', joiners: ['parrot', 'swan', 'butterfly', 'koala'], done: 'Peacock\'s parade was so colorful!' },
  { id: 'squirrel-acorn', who: 'squirrel', hello: 'Squirrel is leading an acorn parade through the village. Ready to drum?', joiners: ['hedgehog', 'raccoon', 'deer', 'rabbit'], done: 'The acorn parade danced all the way down the street!' },
  { id: 'koala-moon', who: 'koala', hello: 'Koala wants a moonlight parade. Let\'s drum softly under the stars!', joiners: ['raccoon', 'rabbit', 'hedgehog', 'deer'], done: 'A perfect moonlight parade!' },
];
export const paradeFor = (L: number) => levelStory(PARADES, 'drum-parade-story', L);

export const DRUM_LISTEN = 'Listen to the drum.';
export const DRUM_YOUR_TURN = 'Your turn! Tap the big drum.';
export const DRUM_AGAIN = 'Let\'s listen once more, then try again.';
export const DRUM_ALONG = 'Let\'s play it together. Tap when the lights glow!';
export const DRUM_GOOD = ['You copied the beat!', 'Boom, boom! Just right!', 'What a drummer!', 'Another friend joins the parade!'];
