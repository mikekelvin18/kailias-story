'use client';

import { testHook } from '@/lib/testHooks';
import { buzzGood } from '@/lib/haptics';
import { dealIndex, levelStory } from '@/lib/variety';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { roundEase, type ReadingMode } from '@/lib/ageBands';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { WORD_PRE_READER_BELOW_MONTHS } from '@/lib/ageFit';
import PandaSprite from '@/components/characters/PandaSprite';
import SkillIntro from '@/components/SkillIntro';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import LevelPath from '@/components/LevelPath';
import { logQuestMetric } from '@/lib/metrics';
import { awardStarlight, recordGameLevel, levelStarlight, levelAfter, nextLabel } from '@/lib/rewards';
import { chapterFor, LEVELS_PER_CHAPTER } from '@/lib/levels';
import { soundEnabled } from '@/lib/accessibility';
import { speak, stopSpeaking } from '@/lib/speak';
import Stage from '@/components/friends/kit/Stage';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import KailiaActor from '@/components/games/KailiaActor';
import { usePlayPet } from '@/components/games/playPet';
import { audioCtx, sfxOut } from '@/lib/sfx';
import { Thing } from '@/components/art/things';

// ─── Word Wizard ──────────────────────────────────────────────────────────────
// The Whispering Signposts lost their words — they floated away as word
// balloons! The signpost shows a picture or a riddle; the child taps the
// balloon carrying the right word, it pops into sparkles, and Kailia
// walks one stone further down the path. Five words = level complete.
//
// Levels climb the reading ladder: each chapter of 5 levels is one word
// bank (pictures → first letters & rhymes → blending & sight words →
// sentence meaning → advanced vocabulary). Inside a chapter, the balloons
// gain more choices and drift more. Older readers start further up.
// A miss never says "wrong": the balloon wobbles, Noel reads what it
// says, and after two tries the right balloon starts to glow.
// Measures: accuracy by reading level, first-try reads, decoding speed.

interface ReadingQ {
  prompt: string;
  visual: string;     // word or sentence shown on the signpost
  pic?: string;       // a painted picture (components/art/things) shown above it
  choices: string[];
  answer: string;
  /** pre-readers: the balloons carry pictures (components/art/things ids) with their word underneath */
  picChoices?: boolean;
}

// ── Pre-readers' first chapter: find the picture ──
// Telling printed words apart (the picture → word bank below) is a
// 5½-year-old skill, so children whose reading is below about 5 get
// listening words instead (age-fit check 2026-11-25): Noel says "Find the
// cat!" (about 2½ years: points to named pictures) on a chapter's first two
// levels, then little riddles like "Who says moo?" (about 3½). Each picture
// balloon shows its word underneath, so print is always in sight.
const pq = (prompt: string, answer: string, others: string[]): ReadingQ =>
  ({ prompt, visual: '', choices: [answer, ...others], answer, picChoices: true });
const PRE_FIND: ReadingQ[] = [
  pq('Find the cat!', 'cat', ['dog', 'fish', 'cow']),
  pq('Find the apple!', 'apple', ['banana', 'pear', 'carrot']),
  pq('Find the moon!', 'moon', ['sun', 'star', 'cloud']),
  pq('Find the car!', 'car', ['rocket', 'kite', 'ball']),
  pq('Find the ball!', 'ball', ['cake', 'book', 'hat']),
  pq('Find the flower!', 'flower', ['tree', 'leaf', 'sun']),
  pq('Find the dog!', 'dog', ['cat', 'pig', 'bird']),
  pq('Find the house!', 'house', ['car', 'tree', 'bed']),
];
const PRE_RIDDLE: ReadingQ[] = [
  pq('Who says moo?', 'cow', ['pig', 'dog', 'cat']),
  pq('Who says woof?', 'dog', ['cat', 'cow', 'fish']),
  pq('Which one can fly in the sky?', 'bird', ['fish', 'snail', 'cow']),
  pq('Which one lives in the water?', 'fish', ['cow', 'bird', 'dog']),
  pq('Where do we sleep?', 'bed', ['car', 'cake', 'tree']),
  pq('What do we wear on our head?', 'hat', ['spoon', 'ball', 'apple']),
  pq('Which one do we read?', 'book', ['ball', 'cake', 'car']),
  pq('Which one shines at night?', 'moon', ['sun', 'flower', 'apple']),
];

// 5–6 year olds (age band "early", lib/ageBands.ts): the first chapter is
// simple three-letter words that sound alike at the end, so the child
// looks at the first letter: cat / hat / bat (Grok's review, 2026-11-25).
const cvc = (pic: string, choices: string[]): ReadingQ =>
  ({ pic, visual: '', prompt: 'Which word says this?', choices, answer: choices[0] });
const CVC_BANK: ReadingQ[] = [
  cvc('cat', ['cat', 'hat', 'bat', 'mat']),
  cvc('dog', ['dog', 'log', 'fog', 'dig']),
  cvc('sun', ['sun', 'bun', 'run', 'fun']),
  cvc('pig', ['pig', 'big', 'dig', 'wig']),
  cvc('bat', ['bat', 'cat', 'hat', 'rat']),
  cvc('hat', ['hat', 'cat', 'mat', 'sat']),
  cvc('bed', ['bed', 'red', 'fed', 'bad']),
  cvc('log', ['log', 'dog', 'leg', 'lot']),
  cvc('map', ['map', 'cap', 'tap', 'mop']),
  cvc('box', ['box', 'fox', 'bus', 'six']),
];

const BANKS: ReadingQ[][] = [
  // Chapter 1: picture → word (about 3–4 years)
  [
    { pic: 'cat', visual: '', prompt: 'Which word says this?', choices: ['cat', 'dog', 'bird'], answer: 'cat' },
    { pic: 'apple', visual: '', prompt: 'Which word says this?', choices: ['apple', 'orange', 'banana'], answer: 'apple' },
    { pic: 'moon', visual: '', prompt: 'Which word says this?', choices: ['sun', 'moon', 'star'], answer: 'moon' },
    { pic: 'car', visual: '', prompt: 'Which word says this?', choices: ['car', 'bus', 'bike'], answer: 'car' },
    { pic: 'flower', visual: '', prompt: 'Which word says this?', choices: ['flower', 'tree', 'leaf'], answer: 'flower' },
    { pic: 'dog', visual: '', prompt: 'Which word says this?', choices: ['cat', 'dog', 'fish'], answer: 'dog' },
    { pic: 'star', visual: '', prompt: 'Which word says this?', choices: ['moon', 'cloud', 'star'], answer: 'star' },
    { pic: 'house', visual: '', prompt: 'Which word says this?', choices: ['house', 'school', 'shop'], answer: 'house' },
    { pic: 'fish', visual: '', prompt: 'Which word says this?', choices: ['fish', 'frog', 'fox'], answer: 'fish' },
    { pic: 'frog', visual: '', prompt: 'Which word says this?', choices: ['frog', 'dog', 'log'], answer: 'frog' },
    { pic: 'sun', visual: '', prompt: 'Which word says this?', choices: ['sun', 'run', 'bun'], answer: 'sun' },
    { pic: 'bee', visual: '', prompt: 'Which word says this?', choices: ['bee', 'bed', 'bat'], answer: 'bee' },
  ],
  // Chapter 2: first letters and rhymes (about 4–5 years)
  [
    { pic: 'cat', visual: '', prompt: 'CAT starts with…', choices: ['C', 'D', 'B', 'F'], answer: 'C' },
    { pic: 'apple', visual: '', prompt: 'APPLE starts with…', choices: ['A', 'E', 'O', 'I'], answer: 'A' },
    { pic: 'dog', visual: '', prompt: 'DOG starts with…', choices: ['B', 'D', 'G', 'P'], answer: 'D' },
    { pic: 'star', visual: '', prompt: 'STAR starts with…', choices: ['T', 'P', 'S', 'R'], answer: 'S' },
    { pic: 'lion', visual: '', prompt: 'LION starts with…', choices: ['N', 'M', 'L', 'K'], answer: 'L' },
    { pic: 'elephant', visual: '', prompt: 'ELEPHANT starts with…', choices: ['E', 'A', 'I', 'O'], answer: 'E' },
    { pic: 'bat', visual: '', prompt: 'Which word rhymes with CAT?', choices: ['bat', 'cup', 'pig', 'log'], answer: 'bat' },
    { pic: 'sun', visual: '', prompt: 'Which word rhymes with FUN?', choices: ['sun', 'cat', 'dog', 'big'], answer: 'sun' },
    { pic: 'pig', visual: '', prompt: 'Which word rhymes with PIG?', choices: ['wig', 'pot', 'hen', 'cup'], answer: 'wig' },
    { pic: 'log', visual: '', prompt: 'Which word rhymes with LOG?', choices: ['frog', 'leg', 'bag', 'sun'], answer: 'frog' },
  ],
  // Chapter 3: blending and sight words (about 5–6 years)
  [
    { visual: 'sh + ip', prompt: 'Blend the sounds. What word?', choices: ['ship', 'shop', 'chip', 'drip'], answer: 'ship' },
    { visual: 'fl + ower', prompt: 'Blend the sounds. What word?', choices: ['flower', 'flour', 'power', 'tower'], answer: 'flower' },
    { pic: 'moon', visual: 'n + ight', prompt: 'What word do you make?', choices: ['night', 'might', 'light', 'right'], answer: 'night' },
    { visual: 'The cat SAT on the mat.', prompt: 'What did the cat do?', choices: ['ran', 'sat', 'ate', 'slept'], answer: 'sat' },
    { pic: 'rocket', visual: 'zoom!', prompt: 'Which word means moving quickly?', choices: ['slow', 'fast', 'sit', 'nap'], answer: 'fast' },
    { pic: 'dog', visual: 'The dog is big.', prompt: 'Which word tells what the dog is like?', choices: ['The', 'dog', 'is', 'big'], answer: 'big' },
    { visual: 'b + ug', prompt: 'Blend the sounds. What word?', choices: ['bug', 'bag', 'big', 'hug'], answer: 'bug' },
    { visual: 'tr + ee', prompt: 'Blend the sounds. What word?', choices: ['tree', 'free', 'three', 'try'], answer: 'tree' },
  ],
  // Chapter 4: sentence meaning (about 6–8 years)
  [
    { visual: 'She ____ to school yesterday.', prompt: 'Which word fits best?', choices: ['went', 'go', 'goes', 'going'], answer: 'went' },
    { visual: 'un + happy', prompt: 'What does UNHAPPY mean?', choices: ['very happy', 'not happy', 'a bit happy', 'too happy'], answer: 'not happy' },
    { visual: '"The sun sets in the WEST."', prompt: 'Where does the sun set?', choices: ['East', 'West', 'North', 'South'], answer: 'West' },
    { visual: '"Kailia felt NERVOUS before the show."', prompt: 'How did Kailia feel?', choices: ['happy', 'nervous', 'angry', 'bored'], answer: 'nervous' },
    { visual: '"Every morning, she plays piano."', prompt: 'How often does she play?', choices: ['never', 'once', 'every day', 'every year'], answer: 'every day' },
    { visual: '"The chef made a yummy soup."', prompt: 'What did the chef do?', choices: ['ate soup', 'cooked soup', 'sold soup', 'spilled soup'], answer: 'cooked soup' },
    { visual: '"Kailia hid UNDER the big leaf."', prompt: 'Where did Kailia hide?', choices: ['on top', 'under', 'behind', 'inside'], answer: 'under' },
  ],
  // Chapter 5+: vocabulary and ideas (about 8–12 years)
  [
    { visual: '"He ran SWIFTLY to catch the bus."', prompt: 'What does SWIFTLY mean?', choices: ['slowly', 'carefully', 'quickly', 'quietly'], answer: 'quickly' },
    { visual: '"The ENORMOUS elephant splashed."', prompt: 'What does ENORMOUS mean?', choices: ['tiny', 'huge', 'fast', 'slow'], answer: 'huge' },
    { visual: '"Despite the rain, she persevered."', prompt: 'What does PERSEVERED mean?', choices: ['gave up', 'kept going', 'got wet', 'stayed home'], answer: 'kept going' },
    { visual: '"The PROTAGONIST was brave."', prompt: 'Who is the PROTAGONIST?', choices: ['the villain', 'the main character', 'the author', 'a side character'], answer: 'the main character' },
    { visual: '"She spoke in a MONOTONE voice."', prompt: 'What does MONOTONE mean?', choices: ['very loud', 'no expression', 'very quiet', 'very fast'], answer: 'no expression' },
    { visual: '"The scientist HYPOTHESIZED…"', prompt: 'What did the scientist do?', choices: ['proved a fact', 'made a guess', 'broke a tool', 'wrote a song'], answer: 'made a guess' },
    { visual: '"The story\'s THEME was friendship."', prompt: 'What is a THEME?', choices: ['the setting', 'the main message', 'the characters', 'the ending'], answer: 'the main message' },
    { visual: 'happy ↔ ___', prompt: 'Which word is the OPPOSITE?', choices: ['glad', 'joyful', 'sad', 'cheerful'], answer: 'sad' },
  ],
];

// Kelvin's own painted pictures for the signpost (public/art/words/), by
// picture id; they win over the drawn library picture of the same id.
const WORD_ART: Record<string, string> = {
  house: '/art/words/house.webp',
};

const QUESTIONS_PER_LEVEL = 5;
const BALLOON_COLORS = ['#F472B6', '#60A5FA', '#34D399', '#FBBF24'];
const HAPPY_LINES = ['You read it!', 'The signpost lit up!', 'Wizard reading!', 'Sparkly! Kailia steps ahead!', 'Yes! The path glows!'];

// where the balloons float in the scene (centre of each balloon, % of the scene)
const SPOTS: Record<number, [number, number][]> = {
  2: [[30, 40], [70, 38]],
  3: [[19, 40], [50, 35], [81, 41]],
  4: [[25, 36], [74, 34], [29, 59], [70, 61]],
};
// Kailia's stepping stones along the meadow floor, then the finish flag
const stoneX = (i: number) => 10 + i * 15;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ── Where the signposts lead today: a new little story every level ──
// (Kelvin 2026-11-23.) Dealt fairly from this deck (lib/variety.ts).
const PATHS = [
  'Today the signposts lead to the cozy library.',
  'Today the signposts lead to a secret waterfall.',
  'Today the signposts lead to a birthday party in the meadow!',
  'Today the signposts lead to the treasure cave.',
  'Today the signposts lead to the village bakery. Yum!',
  'Today the signposts lead to the rainbow bridge.',
  'Today the signposts lead to the giant pumpkin garden.',
  'Today the signposts lead to the beach, where the seashells sparkle!',
  'Today the signposts lead to the top of the tallest tree.',
  'Today the signposts lead to the fair, with a big spinning wheel!',
  'Today the signposts lead to the playground on the hill.',
  'Today the signposts lead to the moonlit pond.',
];

// chapter n of the level ladder → word bank (the last bank repeats for Hero, Legend and Star levels)
function bankFor(level: number) { return Math.min(BANKS.length - 1, Math.floor((level - 1) / LEVELS_PER_CHAPTER)); }
// 0–4: how far into its chapter this level is
function stepFor(level: number) { return (level - 1) % LEVELS_PER_CHAPTER; }

// Older readers start further up the ladder (but can always step back down
// on the level map): where is worked out from the check-up's reading
// estimate in lib/ageFit.ts, like every other game.

function buildRound(level: number, preReader = false, reading: ReadingMode = 'sentences', maxChoices = 4): ReadingQ[] {
  const step = stepFor(level);
  const pre = preReader && bankFor(level) === 0;
  // under 3: always "find the …" with two pictures (riddles come at about 3½)
  const findOnly = pre && maxChoices <= 2;
  const cvcFirst = !pre && reading === 'cvc' && bankFor(level) === 0;
  const bank = pre ? (step <= 1 || findOnly ? PRE_FIND : PRE_RIDDLE) : cvcFirst ? CVC_BANK : BANKS[bankFor(level)];
  // early steps of a chapter offer fewer balloons, later ones all of them
  // (pre-readers: two pictures, then three), never more than the age band's
  const nChoices = Math.min(maxChoices, pre ? (step <= 1 ? 2 : 3) : step <= 1 ? 3 : 4);
  // the bank is dealt like cards, level after level: every word comes up
  // before any word comes back, so neighbouring levels ask new words
  const n = Math.min(QUESTIONS_PER_LEVEL, bank.length);
  const deck = pre ? `word-wizard:pre${step <= 1 || findOnly ? 'find' : 'riddle'}` : cvcFirst ? 'word-wizard:cvc' : `word-wizard:${bankFor(level)}`;
  const picked = Array.from({ length: n }, (_, k) => bank[dealIndex(bank.length, deck, (level - 1) * n + k)]);
  return picked.map(q => {
    const wrong = shuffle(q.choices.filter(c => c !== q.answer)).slice(0, Math.max(1, nChoices - 1));
    return { ...q, choices: shuffle([q.answer, ...wrong]) };
  });
}

function chime(freqs: number[]) {
  if (!soundEnabled()) return;
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = f;
      const t = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain).connect(sfxOut(ctx));
      osc.start(t); osc.stop(t + 0.3);
    });
  } catch { /* sound optional */ }
}

export default function WordWizardPage() {
  const fit = useGameFit('word-wizard');
  const startLevel = fit.startLevel;
  // reading below about 5: the first chapter is "find the picture"
  const preReader = fit.fitMonths != null && fit.fitMonths < WORD_PRE_READER_BELOW_MONTHS;

  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<'intro' | 'playing' | 'levelDone'>('intro');
  const [round, setRound] = useState<ReadingQ[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [popped, setPopped] = useState<string | null>(null);
  const [wobble, setWobble] = useState<string | null>(null);
  const [triesThisQ, setTriesThisQ] = useState(0);
  const [noelLine, setNoelLine] = useState('Tap the balloon with the right word!');
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('happy');
  const [earned, setEarned] = useState(0);
  // the friend plays along: follows Kailia, cheers, wobbles with her on a
  // miss and, after two tries, flies up to sit under the right balloon
  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const [kailiaHop, setKailiaHop] = useState(0);
  const { layer: burstLayer, fire } = useBursts();

  const statsRef = useRef({ firstTry: 0, misses: 0, startedAt: 0, qStartedAt: 0, readMs: 0 });
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // a new player starts on their own level (hooks/useGameFit.ts)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('word-wizard', startLevel)); }, [startLevel]);
  useEffect(() => {
    const timers = timersRef.current;
    return () => { timers.forEach(clearTimeout); stopSpeaking(); };
  }, []);

  const q = round[qIdx];
  // what the robot player in tests/ needs to know (does nothing for real players)
  useEffect(() => { testHook('reading', { phase, level, q: qIdx, of: round.length, answer: q?.answer, choices: q?.choices, prompt: q?.prompt, visual: q?.visual, popped }); });
  const chapter = chapterFor(level);
  const step = stepFor(level);

  // Noel reads the riddle aloud, never the signpost words or the balloons —
  // reading those is the child's job
  const readSign = useCallback((question: ReadingQ | undefined) => {
    if (question) speak(question.prompt);
  }, []);

  const begin = useCallback(() => {
    const r = buildRound(level, preReader, fit.look.reading, fit.look.maxChoices);
    setRound(r);
    setQIdx(0);
    setPopped(null); setWobble(null); setTriesThisQ(0);
    const now = Date.now();
    statsRef.current = { firstTry: 0, misses: 0, startedAt: now, qStartedAt: now, readMs: 0 };
    setNoelLine(`${levelStory(PATHS, 'word-wizard', level)} ${preReader && bankFor(level) === 0 ? 'Tap the right picture balloon!' : 'Tap the balloon with the right word!'}`);
    setNoelMood('happy');
    setPhase('playing');
    readSign(r[0]);
  }, [level, readSign, preReader, fit.look.reading, fit.look.maxChoices]);

  function tapBalloon(choice: string, spot: [number, number]) {
    if (!q || popped) return;
    if (choice === q.answer) {
      fire(spot[0], spot[1], ['#FFE066', '#FFFFFF', BALLOON_COLORS[q.choices.indexOf(choice) % 4]], 14, 80);
      setKailiaHop(n => n + 1);
      setPetMood('cheer');
      const s = statsRef.current;
      s.readMs += Date.now() - s.qStartedAt;
      if (triesThisQ === 0) s.firstTry += 1;
      setPopped(choice);
      buzzGood();
      chime([659, 784, 1047]);
      setNoelLine(HAPPY_LINES[qIdx % HAPPY_LINES.length]);
      setNoelMood('excited');
      timersRef.current.push(setTimeout(() => {
        if (qIdx + 1 >= round.length) { finish(); return; }
        setQIdx(i => i + 1);
        setPopped(null); setTriesThisQ(0);
        statsRef.current.qStartedAt = Date.now();
        setNoelLine('Here comes the next one!');
        setNoelMood('happy');
        readSign(round[qIdx + 1]);
      }, 1100));
    } else {
      statsRef.current.misses += 1;
      setTriesThisQ(t => t + 1);
      setWobble(choice);
      setPetMood('oops');
      chime([392]);
      timersRef.current.push(setTimeout(() => setWobble(null), 600));
      // Noel reads the word that was tapped — real reading support, never "wrong"
      const line = triesThisQ + 1 >= 2
        ? `That one says "${choice}". Look, ${pet.name} found the glowing one!`
        : `That one says "${choice}". Let's look again together!`;
      setNoelLine(line);
      setNoelMood('thinking');
      speak(`That one says ${choice}. Let's look again!`);
    }
  }

  function finish() {
    const s = statsRef.current;
    const bank = bankFor(level);
    logQuestMetric('reading', 'word-wizard', {
      level, readingBank: bank, questions: round.length,
      firstTryCorrect: s.firstTry, misses: s.misses,
      avgReadMs: Math.round(s.readMs / Math.max(1, round.length)),
      totalMs: Date.now() - s.startedAt,
    });
    const stars = levelStarlight(level, s.misses);
    awardStarlight(stars);
    recordGameLevel('word-wizard', level, roundEase(s.misses, round.length));
    setEarned(stars);
    chime([523, 659, 784, 1047]);
    setPhase('levelDone');
  }

  const lit = popped ? qIdx + 1 : qIdx;  // stones Kailia has walked
  const hintOn = triesThisQ >= 2;
  // Kailia stands on the last stone she lit, and runs to the flag at the end
  const kailiaX = lit === 0 ? 8 : lit >= round.length ? stoneX(round.length) - 6 : stoneX(lit - 1);

  return (
    <main className="relative min-h-screen pb-8 overflow-hidden"
      style={{ background: 'linear-gradient(180deg, #1e3a8a 0%, #2563eb 55%, #93c5fd 120%)', isolation: 'isolate' }}>
      <GameBackdrop mode="play" />
      <div data-play-col className="max-w-md mx-auto px-3 relative">
        <div className="flex items-center justify-between pt-4 pb-2 px-1 relative z-10">
          <Link href="/play" className="kp-back h-11 px-3 inline-flex items-center rounded-full text-sm font-bold text-white"
            style={{ background: 'rgba(255,255,255,0.15)' }}>← Map</Link>
          <h1 className="text-xl font-extrabold text-white drop-shadow">
            Word Wizard <span className="text-xs font-bold text-yellow-300 align-middle ml-1 px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(253,224,71,0.15)', border: '1px solid rgba(253,224,71,0.4)' }}>Lv {level}</span>
          </h1>
          {phase === 'playing'
            ? <button onClick={() => readSign(q)} aria-label="Read it to me"
                className="w-11 h-11 rounded-full flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.15)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></svg>
              </button>
            : <span className="w-11" />}
        </div>

        {/* ── Intro ── */}
        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Word Wizard"
              theme={{ bg: 'radial-gradient(130% 85% at 50% 0%, #2563eb 0%, #1e3a8a 55%, #172554 100%)', accent: '#60A5FA', accent2: '#2563EB' }}
              pet={pet}
              story={<><p>
                {levelStory(PATHS, 'word-wizard', level)} Uh-oh! The signposts&apos; words <strong>floated away</strong> as balloons!{' '}
                {preReader && bankFor(level) === 0 ? 'Listen to my word and tap the right picture balloon to bring it home.' : 'Tap the balloon with the right word to bring it home.'}
              </p></>}
              levels={<LevelPath gameId="word-wizard" level={level} onPick={setLevel} startLevel={startLevel} />}
              startLabel={<>Play level {level}</>}
              onStart={begin}
              footer={<><p data-question-total={Math.min(QUESTIONS_PER_LEVEL, BANKS[bankFor(level)].length)} className="text-sm font-bold text-white/85 mb-2">{Math.min(QUESTIONS_PER_LEVEL, BANKS[bankFor(level)].length)} {preReader && bankFor(level) === 0 ? 'pictures' : 'words'} to bring home in this level</p><SkillIntro gameId="word-wizard" /></>}
            />
          </div>
        )}

        {/* ── Playing ── */}
        {phase === 'playing' && q && (
          <div className="relative z-10">
            {/* which word of the level this is (Muse round 5: the count was missing during play) */}
            <p data-question-counter className="text-center mb-1">
              <span className="inline-block px-3 py-0.5 rounded-full text-sm font-extrabold text-white" style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.35)' }}>
                Question {qIdx + 1}/{round.length}
              </span>
            </p>
            {/* the signpost */}
            <div key={qIdx} className="mx-auto mt-1 drop-in" style={{ maxWidth: 320 }}>
              <div className="rounded-2xl px-4 py-3 text-center shadow-lg"
                style={{ background: 'linear-gradient(180deg,#fde68a,#f59e0b)', border: '4px solid #92400e' }}>
                {q.pic && WORD_ART[q.pic] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={WORD_ART[q.pic]} alt="" className="mx-auto h-24 w-auto drop-shadow" />
                ) : q.pic ? (
                  <div className="flex justify-center drop-shadow"><Thing id={q.pic} size={q.visual ? 64 : 88} /></div>
                ) : null}
                {q.visual && <p className="font-extrabold text-amber-950 leading-tight text-xl">{q.visual}</p>}
                <p className="mt-1 text-base font-bold text-amber-900">{q.prompt}</p>
                {popped && (
                  <p className="bounce-in mt-1 inline-block px-3 py-0.5 rounded-full text-lg font-extrabold text-amber-950"
                    style={{ background: '#FEF3C7', border: '2px solid #92400e' }}>{popped}</p>
                )}
              </div>
              <div className="mx-auto w-3 h-6" style={{ background: '#92400e' }} />
            </div>

            {/* the meadow: balloons in the sky, Kailia and the friend on the stepping stones */}
            <Stage field world="flick" className="mt-2" style={{ aspectRatio: '3 / 3.4', ['--kp-ar' as string]: '3 / 3.4', ['--kp-chrome' as string]: '450px' }}>
              {/* stepping stones and the finish flag */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {Array.from({ length: round.length }, (_, i) => (
                  <ellipse key={i} cx={stoneX(i)} cy="94" rx="5.6" ry="2.6" filter="url(#kp-brush)"
                    fill={i < lit ? '#FFE27A' : '#C9C2B4'} stroke="#3b2416" strokeWidth="0.5"
                    style={{ transition: 'fill 0.5s', filter: i < lit ? 'drop-shadow(0 0 2px #FDE047)' : undefined }} />
                ))}
              </svg>
              <div className="absolute pointer-events-none" style={{ left: `${stoneX(round.length) - 2}%`, top: '72%' }} aria-hidden="true">
                <svg width="30" height="56" viewBox="0 0 30 56" className="fg-sway" style={{ transformOrigin: '3px 56px' }}>
                  <path d="M3 4 V56" stroke="#3b2416" strokeWidth="3" strokeLinecap="round" />
                  <path d="M4 5 Q16 1 28 7 Q16 12 4 18z" fill={lit >= round.length ? '#FDE047' : '#F87171'} stroke="#3b2416" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </div>

              {/* balloons */}
              {q.choices.map((c, i) => {
                const spot = (SPOTS[q.choices.length] ?? SPOTS[4])[i];
                const isPopped = popped === c;
                const glow = hintOn && c === q.answer && !popped;
                const long = c.length > 9;
                const picture = !!q.picChoices;
                return (
                  // Round 9 QA: the "dog" balloon at 81% was clipped at the right
                  // edge. The balloon (and its drift) always stays inside the scene.
                  <div key={`${qIdx}-${c}`} data-balloon className="absolute" style={{ left: `clamp(${60 + 4 + step * 3}px, ${spot[0]}%, calc(100% - ${60 + 4 + step * 3}px))`, top: `${spot[1]}%`, width: 112, marginLeft: -56, marginTop: -50, zIndex: 8 }}>
                    <div className="float-up-in" style={{ animationDelay: `${i * 120}ms` }}>
                      <div className="bob-drift relative" style={{
                        animationDuration: `${3.4 + i * 0.7}s`, animationDelay: `${i * -0.9}s`,
                        ['--dx' as string]: `${4 + step * 3}px`, ['--dy' as string]: `${6 + step * 2}px`,
                      } as React.CSSProperties}>
                        <button onClick={() => tapBalloon(c, spot)} aria-label={c} data-choice={c}
                          className={`relative flex flex-col items-center w-full ${isPopped ? 'pop' : ''} ${wobble === c ? 'soft-wobble' : ''} ${glow ? 'hint-glow' : ''}`}>
                          <span className="flex items-center justify-center text-center font-extrabold text-white leading-tight"
                            style={{
                              width: 104, minHeight: 94, padding: '10px 12px',
                              borderRadius: '50% 50% 48% 48% / 56% 56% 44% 44%',
                              background: `radial-gradient(circle at 32% 26%, #ffffffcc 0 9%, ${BALLOON_COLORS[i % 4]} 34%, ${BALLOON_COLORS[i % 4]} 70%, #00000022 100%)`,
                              border: '3px solid #3b2416',
                              fontSize: long ? 15 : c.length > 5 ? 20 : 28,
                              textShadow: '0 2px 0 rgba(59,36,22,0.55)',
                              boxShadow: '0 6px 0 rgba(0,0,0,0.12)',
                            }}>
                            {picture ? (
                              <span className="flex flex-col items-center gap-0.5">
                                <Thing id={c} size={48} />
                                <span style={{ fontSize: 16 }}>{c}</span>
                              </span>
                            ) : c}
                          </span>
                          <svg width="20" height="34" viewBox="0 0 20 34" aria-hidden="true" style={{ marginTop: -3 }}>
                            <path d="M6 0 L14 0 L10 6z" fill={BALLOON_COLORS[i % 4]} stroke="#3b2416" strokeWidth="1.6" strokeLinejoin="round" />
                            <path d="M10 6 q-6 6 0 11 q6 5 0 10 q-4 4 -1 7" stroke="#3b2416" strokeWidth="1.4" fill="none" strokeLinecap="round" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              <KailiaActor x={kailiaX} y={95} h={78} hop={kailiaHop} />
              <div data-pet>
                {(() => {
                  // after two tries the friend runs to stand under the right
                  // balloon and bounces (the friends are drawn sitting, so
                  // they stay on the ground instead of floating in the sky)
                  const hintSpot = hintOn && !popped ? (SPOTS[q.choices.length] ?? SPOTS[4])[q.choices.indexOf(q.answer)] : null;
                  const kx = kailiaX;
                  const near = hintSpot && Math.abs(hintSpot[0] - kx) < 14;
                  const px = hintSpot && !near ? hintSpot[0] : kx > 70 ? kx - 14 : kx + 14;
                  const py = 95;
                  return (
                    <Actor art={pet.art} name={pet.name} x={px} y={py} h={56}
                      mood={hintSpot ? 'talk' : petMood} moodKey={petMoodKey} moveMs={900}
                      onTap={() => { setPetMood('dance'); timersRef.current.push(setTimeout(() => setPetMood('idle'), 1300)); }} z={9} />
                  );
                })()}
              </div>
              {burstLayer}
            </Stage>

            <div className="flex items-center gap-3 mt-2 rounded-2xl p-2.5"
              style={{ background: 'rgba(255,255,255,0.12)', border: '1.5px solid rgba(255,255,255,0.2)' }}>
              <PandaSprite size={46} expression={noelMood} style={{ flexShrink: 0 }} />
              <div data-guide className="rounded-2xl px-3 py-2 text-lg font-bold text-gray-900 bg-white">{noelLine}</div>
            </div>
          </div>
        )}
      </div>

      {/* ── Level complete ── */}
      {phase === 'levelDone' && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <GameFinish
            title={`Level ${level} complete!`}
            theme={{ bg: 'linear-gradient(135deg, #1e3a8a, #2563eb)', accent: '#60A5FA', accent2: '#2563EB' }}
            pet={pet}
            message={<>{chapter.name} reader! Every signpost is glowing again.</>}
            earned={earned}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('word-wizard', level)); setPhase('intro'); }}>{nextLabel('word-wizard', level)} <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}
