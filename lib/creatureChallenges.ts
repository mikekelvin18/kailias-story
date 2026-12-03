// ── Shared wild-creature challenge generator ──
// Used by both Kailia's Journey (top-down world) and Kailia's Trail
// (side-scroller) so the two games can't drift into different bugs.
// Every challenge's PICTURE and QUESTION are about the same subject —
// the creature the child just met — so nothing feels random or
// mismatched (e.g. meeting a deer never leads to a question about the
// sun).

import { challengeSizes } from './gameCurves';

export type ChType = 'count' | 'memory' | 'color' | 'feeling' | 'word';

export interface Challenge {
  type: ChType;
  creature: string;            // the creature met (shown in the battle art)
  ask: string;
  display: string;             // count/color/feeling: the big display content
  options: { label: string; correct: boolean }[];
  memoryFull?: string[];       // memory only: full lineup, shown during the "watch" reveal
  memoryCast?: string[];       // memory only: lineup MINUS the missing one, shown during the question
  memoryGap?: number;          // memory only: where the missing one stood in memoryFull (its shadow is left there)
}

export const CREATURES: Record<ChType, string[]> = {
  count: ['🐉', '🐲'], memory: ['🦉', '🦝'], color: ['🦜', '🦚'], feeling: ['🐰', '🐨'], word: ['🦌', '🦢'],
};

// Every creature that can appear, with its name — used so the "word"
// challenge always asks about the exact picture on screen.
export const CREATURE_NAME: Record<string, string> = {
  '🐉': 'dragon', '🐲': 'dragon', '🦉': 'owl', '🦝': 'raccoon', '🦜': 'parrot', '🦚': 'peacock',
  '🐰': 'rabbit', '🐨': 'koala', '🦌': 'deer', '🦢': 'swan', '🦊': 'fox', '🐸': 'frog',
  '🐢': 'turtle', '🐿️': 'squirrel', '🦔': 'hedgehog', '🐝': 'bee', '🦋': 'butterfly',
};
const ALL_CREATURES = Object.keys(CREATURE_NAME);
// One picture per animal (🐉 and 🐲 are both drawn as the dragon): the
// "who is missing?" lineup and its answers only use these, so a missing
// dragon can never still look "here" (Muse round 7).
const DISTINCT_CREATURES = ALL_CREATURES.filter((c, i) => ALL_CREATURES.findIndex(o => CREATURE_NAME[o] === CREATURE_NAME[c]) === i);

const COLOR_SET = ['🔴', '🔵', '🟢', '🟡', '🟣', '🟠'];
// Round 11 QA (Muse): "How would that feel?" under a rain cloud and a ball
// was a riddle, not a feelings question; a 6-year-old could not tell what
// the pictures meant. Each picture now comes with the little story it shows,
// told to the child about themself, so the question is about a moment they
// can picture. Fixed sentences only (no changing words), so Noel says every
// one in his recorded voice.
export const FEELING_SCENES: [string, boolean, string][] = [
  ['🎂🎈', true, 'It is your birthday party! There is cake and a big balloon.'],
  ['💔🧸', false, 'Your favorite teddy bear tore, and you can\'t fix it.'],
  ['🍦☀️', true, 'It is a sunny day, and you get an ice cream!'],
  ['🌧️⚽', false, 'You wanted to play ball outside, but it started to rain.'],
  ['🎁🎀', true, 'A friend gives you a present with a big bow!'],
  ['🤕🩹', false, 'You fell down and hurt your knee.'],
];
export const FEELING_QUESTION = 'How would you feel?';

export const DOMAIN: Record<ChType, string> = { count: 'math', memory: 'processing', color: 'sensory', feeling: 'communication', word: 'reading' };

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);

// `level` (optional) makes the riddles grow: bigger groups to count and
// more friends to remember as levels climb (Kelvin 2026-11-23: levels
// must really get harder, not repeat). `months` (the child's working age)
// keeps 3-year-olds' groups small. Sizes: lib/gameCurves.ts challengeSizes.
export function makeChallenge(i: number, tier: string, level = 1, months?: number | null): Challenge {
  const sizes = challengeSizes(tier, level, months);
  const types: ChType[] = tier === 'tiny' ? ['count', 'color', 'memory', 'feeling'] : ['count', 'memory', 'word', 'color', 'feeling'];
  const type = types[i % types.length];
  const creature = pick(CREATURES[type]);

  if (type === 'count') {
    const max = sizes.countMax;
    const n = 2 + Math.floor(Math.random() * (max - 1));
    let wrong = n + pick([-1, 1, 2]); if (wrong < 1 || wrong === n) wrong = n + 1;
    let wrong2 = n + pick([-2, 2, 3]); if (wrong2 < 1 || wrong2 === n || wrong2 === wrong) wrong2 = n + 3;
    return { type, creature, ask: `How many ${creature} do you see?`, display: creature.repeat(n),
      options: shuffle([{ label: String(n), correct: true }, { label: String(wrong), correct: false }, { label: String(wrong2), correct: false }]) };
  }

  if (type === 'memory') {
    const castSize = sizes.castSize;
    const others = shuffle(DISTINCT_CREATURES.filter(c => CREATURE_NAME[c] !== CREATURE_NAME[creature])).slice(0, castSize - 1);
    const full = shuffle([creature, ...others]);
    // the one who slips away is never the friend standing right in front of
    // Kailia (that would give the answer away, or confuse: "it's right here!")
    const away = full.map((_, idx) => idx).filter(idx => full[idx] !== creature);
    const hiddenIdx = away[Math.floor(Math.random() * away.length)];
    const hidden = full[hiddenIdx];
    const remaining = full.filter((_, idx) => idx !== hiddenIdx);
    const decoys = shuffle(DISTINCT_CREATURES.filter(c => !full.some(f => CREATURE_NAME[f] === CREATURE_NAME[c]))).slice(0, 2);
    return { type, creature, ask: 'Look closely — one friend disappeared! Which one is missing?', display: '',
      memoryFull: full, memoryCast: remaining, memoryGap: hiddenIdx,
      options: shuffle([{ label: hidden, correct: true }, ...decoys.map(o => ({ label: o, correct: false }))]) };
  }

  if (type === 'color') {
    const c = pick(COLOR_SET);
    const others = shuffle(COLOR_SET.filter(x => x !== c)).slice(0, 2);
    return { type, creature, ask: 'Find my favorite color!', display: c,
      options: shuffle([{ label: c, correct: true }, ...others.map(o => ({ label: o, correct: false }))]) };
  }

  if (type === 'feeling') {
    const [scene, happy, story] = pick(FEELING_SCENES);
    return { type, creature, ask: `${story} ${FEELING_QUESTION}`, display: scene,
      options: shuffle([{ label: '😊', correct: happy }, { label: '😢', correct: !happy }]) };
  }

  // word: always about the exact creature shown, so picture and question match
  const name = CREATURE_NAME[creature] ?? 'friend';
  const wrongs = shuffle(ALL_CREATURES.filter(c => c !== creature)).slice(0, 2);
  return { type, creature, ask: `Which picture shows the ${name}?`, display: '',
    options: shuffle([{ label: creature, correct: true }, ...wrongs.map(w => ({ label: w, correct: false }))]) };
}
