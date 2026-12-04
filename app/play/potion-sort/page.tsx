'use client';

import { buzzGood } from '@/lib/haptics';
import Link from 'next/link';
import { useEffect, useRef, useState, useCallback, type CSSProperties } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import SkillIntro from '@/components/SkillIntro';
import LevelPath from '@/components/LevelPath';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import { logQuestMetric } from '@/lib/metrics';
import { roundEase } from '@/lib/ageBands';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { DifficultyTier } from '@/lib/difficulty';
import { awardStarlight, recordGameLevel, levelStarlight, levelAfter, nextLabel } from '@/lib/rewards';
import { soundEnabled } from '@/lib/accessibility';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import { seeded } from '@/components/friends/kit/Stage';
import StoryGuest, { type StoryWho } from '@/components/games/StoryGuest';
import KailiaActor from '@/components/games/KailiaActor';
import { usePlayPet } from '@/components/games/playPet';
import { audioCtx, sfxOut } from '@/lib/sfx';
import { endlessRamp } from '@/lib/levels';
import { levelStories, roundRandom, seededShuffle } from '@/lib/variety';
import { loadSpot, saveSpot, clearSpot } from '@/lib/gameSpot';

// ─── Potion Sort ────────────────────────────────────────────────────────────
// A fast-paced drag-to-sort game in the owl's potion room: colored potion
// bottles tumble off the high shelf, and the child drags each one into
// the bubbling cauldron of the same color before it lands. Kailia stands
// at the cauldrons and hops to stir every potion that goes in; the friend
// cheers, wobbles when one slips by, and after two slips runs to the
// right cauldron to show the way. A genuinely new interaction
// (drag-under-time-pressure) rather than a reskinned engine. Combo
// streaks + escalating speed are the "just one more try" hook; a miss or
// wrong cauldron is always gentle.

// ms: how long its current fall takes (a released bottle falls the rest of the way)
// `held`: hovering still while the child drags another potion (round 12 QA)
interface Bottle { id: number; color: string; x: number; y: number; dragging: boolean; ms?: number; held?: boolean; teeter?: boolean }
// how long a new potion teeters on the shelf before it falls
const TEETER_MS = 650;

const COLORS = [
  { key: 'red',    hex: '#EF4444', dark: '#B91C1C' },
  { key: 'blue',   hex: '#3B82F6', dark: '#1D4ED8' },
  { key: 'green',  hex: '#22C55E', dark: '#15803D' },
  { key: 'purple', hex: '#A855F7', dark: '#7E22CE' },
  { key: 'yellow', hex: '#FACC15', dark: '#A16207' },
  { key: 'orange', hex: '#F97316', dark: '#C2410C' },
];

interface RoundCfg { colors: string[]; fallMs: number; spawnMs: number; bottles: number; noel: string; done: string; who: StoryWho }

// ── Who the potions are for: a little story every round ──
// (Kelvin 2026-11-23: every round its own story.) Dealt fairly from this
// deck (lib/variety.ts): all are brewed once before any comes back.
// Every order names a friend who really stands in the tower while you brew
// (Kelvin 2026-11-23: a story's friend must be on screen), see StoryGuest.
const ORDERS: { line: string; done: string; who: StoryWho }[] = [
  { line: 'The koala has the hiccups! Let\'s brew a hiccup cure.', done: 'Hic... all better! The koala says thank you.', who: 'koala' },
  { line: 'The bee\'s flowers are thirsty. Let\'s make a growing potion!', done: 'The flowers are growing tall!', who: 'bee' },
  { line: 'A baby dragon caught a sniffly cold. Time for a warm-up potion!', done: 'Achoo! The baby dragon feels cozy now.', who: 'dragon' },
  { line: 'The butterfly\'s wings lost their sparkle. Let\'s brew a shiny potion!', done: 'Her wings are sparkling again!', who: 'butterfly' },
  { line: 'The frog wants to jump higher. Let\'s make a bouncy potion!', done: 'Boing! The frog jumps over the tower!', who: 'frog' },
  { line: 'The bunny is too sleepy to play. Let\'s mix a wake-up potion!', done: 'The bunny is hopping around again!', who: 'rabbit' },
  { line: 'The peacock\'s feathers lost their colors. Let\'s sort a rainbow potion!', done: 'Her feathers are bright again!', who: 'peacock' },
  { line: 'The squirrel\'s tail lost its fluff. Let\'s brew a fluffy potion!', done: 'What a fluffy tail!', who: 'squirrel' },
  { line: 'The parrots are having a party! Let\'s make a bubble potion.', done: 'Bubbles everywhere! What a party.', who: 'parrot' },
  { line: 'The raccoon\'s books flew off the shelf. Let\'s make a tidy-up potion!', done: 'Every book is back on its shelf!', who: 'raccoon' },
  { line: 'The deer wants to see in the dark. Let\'s brew a glow potion!', done: 'The deer is glowing like a star!', who: 'deer' },
  { line: 'The hedgehog is too hot in the sun. Quick, a cool-down potion!', done: 'Brrr! The hedgehog feels cool again.', who: 'hedgehog' },
  { line: 'The bees are too tired to make honey. Let\'s mix a buzzy potion!', done: 'Buzz, buzz! The bees are busy again.', who: 'bee' },
  { line: 'The swan lost her singing voice. Let\'s brew a song potion!', done: 'La la la! The swan is singing again.', who: 'swan' },
  { line: 'The koala wants to be extra cuddly. Let\'s make a cuddly potion!', done: 'Aww! The softest hug ever.', who: 'koala' },
  { line: 'The rabbit wants to fly like a bird. Let\'s brew a flying potion!', done: 'Whoosh! The rabbit is floating!', who: 'rabbit' },
];

// The level curve: more bottles, faster falls and more colors each
// level, with every round of a level a little busier than the last. Which
// colors show up (and the order of the cauldrons) changes level to level.
function planRounds(level: number, maxChoices = 4, tapToMove = false): RoundCfg[] {
  const L = Math.max(1, level);
  const n = L <= 2 ? 3 : 4;
  const stories = levelStories(ORDERS, 'potion-sort', L, 4);
  const palette = seededShuffle(COLORS.map(c => c.key), roundRandom('potion-sort:colors', L));
  const pace = endlessRamp(L, 1, 0.5, 14);           // 1 → slower, 0.5 → twice as fast
  // never more cauldrons than the age band's choices (under 3: 2, 3–4: 3)
  const maxColors = Math.min(Math.max(2, maxChoices), L <= 6 ? 3 : 4);
  const counts = Array.from({ length: n }, (_, r) => Math.min(maxColors, 2 + Math.floor((L - 1) / 4) + (r >= Math.max(1, n - 2) ? 1 : 0)));
  return Array.from({ length: n }, (_, r) => {
    const colorCount = counts[r];
    const f = pace * (1 - r * 0.07);
    const instr = r === 0 ? (tapToMove ? 'Tap a potion, then tap the cauldron with the SAME color!' : 'Drag each potion into the cauldron with the SAME color!')
      : colorCount > counts[r - 1] ? 'A new color joined the shelf. Keep those cauldrons matching!'
        : r === n - 1 ? 'Last batch! Quick hands, matching colors!' : 'Faster potions! Quick hands, matching colors!';
    return {
      colors: palette.slice(0, colorCount),
      fallMs: Math.round(5200 * f),
      spawnMs: Math.round(1500 * f),
      bottles: Math.min(18, 6 + Math.floor((L - 1) / 2) + r),
      noel: `${stories[r].line} ${instr}`,
      done: stories[r].done,
      who: stories[r].who,
    };
  });
}

const COMBO_LINES = ['Nice!', 'Great!', 'Fantastic!', 'Amazing!', "You're on a roll!"];

const TIER_TUNING: Record<DifficultyTier, { fall: number; spawn: number }> = {
  tiny:  { fall: 1.65, spawn: 1.55 },
  small: { fall: 1.25, spawn: 1.2 },
  big:   { fall: 1, spawn: 1 },
};

// The room, in % of the play area's height: potions land on the cauldron
// rims, the cauldrons stand on a stone hearth, and Kailia and the friend
// stand on the floor in front of it.
const LAND_Y = 0.63;     // where a falling bottle's middle reaches the rims
const DROP_Y = 0.5;      // let go anywhere below this to drop into a cauldron
const GROUND = 98;       // feet of Kailia and the friend

function playNotes(notes: { f: number; t: number; d: number }[]) {
  if (!soundEnabled()) return;
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    notes.forEach(({ f, t, d }) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.12, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + d);
      o.connect(g).connect(sfxOut(ctx)); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + d);
    });
  } catch { /* sound is a bonus */ }
}
const sfx = {
  correct: () => { buzzGood(); playNotes([{ f: 784, t: 0, d: 0.1 }, { f: 1047, t: 0.07, d: 0.16 }]); },
  wrong:   () => playNotes([{ f: 330, t: 0, d: 0.14 }]),
  round:   () => playNotes([{ f: 659, t: 0, d: 0.12 }, { f: 880, t: 0.1, d: 0.2 }]),
  fanfare: () => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.12, d: 0.15 }, { f: 784, t: 0.24, d: 0.15 }, { f: 1047, t: 0.36, d: 0.45 }]),
};

export default function PotionSortPage() {
  const fit = useGameFit('potion-sort');
  // falls slower for younger age bands, a little quicker from 9 (lib/ageBands.ts)
  const bandPace = Math.min(2.2, 1 / fit.look.speed);
  const tuning = { fall: Math.max(TIER_TUNING[fit.tier].fall, bandPace), spawn: Math.max(TIER_TUNING[fit.tier].spawn, bandPace) };
  if (fit.band === 'older') { tuning.fall = bandPace; tuning.spawn = bandPace; }
  const [phase, setPhase] = useState<'intro' | 'playing' | 'roundDone' | 'done'>('intro');
  const [level, setLevel] = useState(1);
  // a new player starts on their own level (hooks/useGameFit.ts)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('potion-sort', fit.startLevel)); }, [fit.startLevel]);

  const [roundIdx, setRoundIdx] = useState(0);
  const [ROUNDS, setRounds] = useState<RoundCfg[]>(() => planRounds(1));
  const [bottles, setBottles] = useState<Bottle[]>([]);
  const [combo, setCombo] = useState(0);
  const [comboLine, setComboLine] = useState('');
  const [noelLine, setNoelLine] = useState(ROUNDS[0].noel);
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('happy');
  const [earned, setEarned] = useState(0);

  // Kailia, the friend and the cauldrons
  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const [kailiaX, setKailiaX] = useState(30);
  const [kailiaHop, setKailiaHop] = useState(0);
  const [petX, setPetX] = useState(62);
  const [hintColor, setHintColor] = useState<string | null>(null);
  const hintAtRef = useRef(-Infinity);
  // the last cauldron that got a potion (jelly gulp) or a wrong one (wobble)
  const [splashes, setSplashes] = useState<{ id: number; hex: string; fromX: number; fromY: number; toX: number; toY: number }[]>([]);
  const [potFx, setPotFx] = useState<{ idx: number; n: number; kind: 'gulp' | 'wobble' }>({ idx: -1, n: 0, kind: 'gulp' });
  const { layer: burstLayer, fire } = useBursts();

  const areaRef = useRef<HTMLDivElement>(null);
  // the room is taller on a computer (round 11 QA): everyone in it, and the
  // potions, grow with its height so they keep the phone's proportions
  const [roomK, setRoomK] = useState(1);
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoomK(Math.max(1, Math.min(1.6, el.getBoundingClientRect().height / 594))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);
  const sizeRef = useRef({ w: 360, h: 480 });
  const idRef = useRef(0);
  const spawnedRef = useRef(0);
  const roundMissesRef = useRef(0);
  const slipStreakRef = useRef(0);   // slips (fallen or wrong cauldron) since the last good sort
  const spawnTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // dx/dy: where on the potion the finger or mouse took hold, so the potion
  // stays under it instead of jumping to centre itself (Muse: it floated
  // ~70px above the cursor on a computer)
  const dragRef = useRef<{ id: number; startedAt: number; dx: number; dy: number } | null>(null);
  const bottlesRef = useRef<Bottle[]>([]);
  useEffect(() => { bottlesRef.current = bottles; }, [bottles]);
  const metricsRef = useRef({ correct: 0, wrong: 0, missed: 0, sortMs: [] as number[], bestCombo: 0, startedAt: 0 });

  const activeColors = () => ROUNDS[roundIdx].colors.map(k => COLORS.find(c => c.key === k)!);
  const zoneCenter = (i: number, n: number) => ((i + 0.5) / n) * 100;

  // Round 11 QA: Noel saves the spot after every potion (round, potions
  // done in it, the tallies), so a reload or a crashed tab comes back to
  // the same round with the same potions done, never to level start.
  const roundIdxRef = useRef(0);
  const handledRef = useRef(0);
  const levelRef = useRef(level);
  levelRef.current = level;
  const saveHere = useCallback(() => {
    const m = metricsRef.current;
    saveSpot('potion-sort', { level: levelRef.current, part: roundIdxRef.current, caught: handledRef.current, correct: m.correct, wrong: m.wrong, missed: m.missed, bestCombo: m.bestCombo });
  }, []);
  const potionDone = useCallback(() => { handledRef.current += 1; saveHere(); }, [saveHere]);

  const startRound = useCallback((idx: number, rs: RoundCfg[], done = 0) => {
    roundMissesRef.current = 0;
    slipStreakRef.current = 0;
    hintAtRef.current = -Infinity;
    spawnedRef.current = done;
    handledRef.current = done;
    roundIdxRef.current = idx;
    saveHere();
    setBottles([]);
    setHintColor(null);
    setRoundIdx(idx);
    setNoelLine(rs[idx].noel);
    setNoelMood('excited');
    setPhase('playing');
  }, [saveHere]);

  // where the child left this level last time
  const [saved, setSaved] = useState<{ part: number; done: number } | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved spot is only readable after mount
  useEffect(() => { const sp = loadSpot('potion-sort', level); setSaved(sp ? { part: sp.part, done: sp.caught ?? 0 } : null); }, [level, phase]);

  function startGame() {
    const rs = planRounds(level, fit.look.maxChoices, fit.look.tapToMove);
    const sp = loadSpot('potion-sort', level);
    const from = sp && sp.part < rs.length ? sp.part : 0;
    const done = sp && sp.part === from ? Math.max(0, Math.min(rs[from].bottles - 1, sp.caught ?? 0)) : 0;
    metricsRef.current = { correct: sp?.correct ?? 0, wrong: sp?.wrong ?? 0, missed: sp?.missed ?? 0, sortMs: [], bestCombo: sp?.bestCombo ?? 0, startedAt: Date.now() };
    setCombo(0);
    setKailiaX(30); setPetX(62);
    sfx.round();
    setRounds(rs);
    startRound(from, rs, done);
  }

  // after two slips the friend runs to the cauldron the next potion
  // belongs in, and that cauldron starts to glow
  const slip = useCallback((landedId?: number) => {
    setPetMood('oops');
    slipStreakRef.current += 1;
    // a hint stays put long enough for Noel to say it to the end (Kelvin
    // 2026-11-26: no cut-off voices; each slip used to restart the line)
    if (slipStreakRef.current >= 2 && performance.now() - hintAtRef.current > 4500) {
      hintAtRef.current = performance.now();
      const left = bottlesRef.current.filter(b => b.id !== landedId);
      const next = left.find(b => b.dragging) ?? left[0];
      if (next) {
        setHintColor(next.color);
        setNoelLine(`Look, ${pet.name} is at the ${next.color} cauldron. Drop the ${next.color} potion there!`);
        setNoelMood('thinking');
      }
    }
  }, [pet.name, setPetMood]);

  // ── Spawn bottles on a timer, capped at this round's total ──
  useEffect(() => {
    if (phase !== 'playing') return;
    // Measure here (not in startRound) — the play area's DOM node only
    // exists once this effect runs post-commit, not synchronously from
    // the button's onClick handler.
    const area = areaRef.current;
    if (area) sizeRef.current = { w: area.getBoundingClientRect().width, h: area.getBoundingClientRect().height };
    const cfg = ROUNDS[roundIdx];
    const spawnMs = cfg.spawnMs * tuning.spawn;
    let lastAt = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const spawnOne = () => {
      if (spawnedRef.current >= cfg.bottles) return;
      spawnedRef.current += 1;
      lastAt = performance.now();
      const colors = activeColors();
      const color = colors[Math.floor(Math.random() * colors.length)].key;
      const { w, h } = sizeRef.current;
      const x = 40 + Math.random() * (w - 80);
      idRef.current += 1;
      // Spawn just below the shelf (not at y:0) so the bottle's own height
      // never clips against the container's overflow:hidden top edge.
      // while the child is dragging a potion, a new one waits on the shelf
      // (round 12 QA: nothing moves under a child who is aiming)
      const holding = !!dragRef.current;
      // Round 13 (animation review): a new potion first teeters and glows on
      // the shelf for a moment, so the child sees where the next one comes
      // from before it falls (no more potions popping out of nowhere)
      const bottle: Bottle = { id: idRef.current, color, x, y: 56, dragging: false, held: holding, teeter: !holding };
      setBottles(prev => [...prev, bottle]);
      if (holding) return;
      const bottleId = bottle.id;
      const fallMs = cfg.fallMs * tuning.fall;
      timers.push(setTimeout(() => {
        // a potion picked up (or held still by another drag) while teetering
        // follows the drag rules instead
        // (dragRef too: bottlesRef can be a beat behind a drag that just began,
        // and a fall scheduled then would carry a held potion away)
        const now = bottlesRef.current.find(b => b.id === bottleId);
        // already taken over by a drag (a hold stops the teeter for good)
        if (now && !now.teeter) return;
        if (!now || now.dragging || now.held || dragRef.current) {
          setBottles(prev => prev.map(b => b.id === bottleId ? { ...b, teeter: false, held: b.dragging ? b.held : !!dragRef.current || b.held } : b));
          return;
        }
        setBottles(prev => prev.map(b => b.id === bottleId ? { ...b, teeter: false } : b));
        // One frame later, move the target down: the CSS `transition: top`
        // on the bottle animates this into the actual falling motion.
        requestAnimationFrame(() => {
          setBottles(prev => prev.map(b => (b.id === bottleId && !b.dragging && !b.held) ? { ...b, y: h * LAND_Y } : b));
        });
        // schedule its fall onto the cauldron rims (a slip) unless caught first
        scheduleLanding(bottleId, fallMs);
      }, TEETER_MS));
    };
    // the first potion comes right away, then one every spawnMs; and the
    // board is never left empty for long (Muse once waited ~15 s)
    timers.push(setTimeout(spawnOne, 450));
    spawnTimerRef.current = setInterval(() => {
      if (spawnedRef.current >= cfg.bottles) { if (spawnTimerRef.current) clearInterval(spawnTimerRef.current); return; }
      const empty = bottlesRef.current.length === 0 && !dragRef.current;
      if (performance.now() - lastAt >= spawnMs || (empty && performance.now() - lastAt > 900)) spawnOne();
    }, 150);
    return () => { if (spawnTimerRef.current) clearInterval(spawnTimerRef.current); timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundIdx]);

  // when a bottle reaches the cauldron rims without being caught
  // only the newest landing timer of a bottle counts: a bottle caught and
  // let go again falls anew, and its first timer must not knock it out mid-air
  const landingRef = useRef<Record<number, number>>({});
  function scheduleLanding(bottleId: number, ms: number) {
      const token = (landingRef.current[bottleId] ?? 0) + 1;
      landingRef.current[bottleId] = token;
      setTimeout(() => {
        if (landingRef.current[bottleId] !== token) return;
        const { w } = sizeRef.current;
        const landed = bottlesRef.current.find(b => b.id === bottleId);
        if (landed && !landed.dragging) {
          // it lands with a little splash of its own color, never a "fail"
          const hex = COLORS.find(c => c.key === landed.color)!.hex;
          fire((landed.x / w) * 100, LAND_Y * 100, [hex, '#FFFFFF'], 6, 26);
          slip(bottleId);
        }
        if (!landed || landed.dragging) return;
        // missed — gentle, resets combo, no punishment language
        metricsRef.current.missed += 1;
        roundMissesRef.current += 1;
        setCombo(0);
        potionDone();
        setBottles(prev => prev.filter(b => b.id !== bottleId));
      }, ms);
  }

  // ── Round completion: every spawned bottle has left the board ──
  useEffect(() => {
    if (phase !== 'playing') return;
    if (spawnedRef.current >= ROUNDS[roundIdx].bottles && bottles.length === 0) {
      setPhase('roundDone');
      setNoelMood('celebrating');
      setHintColor(null);
      setPetMood('cheer');
      setNoelLine(ROUNDS[roundIdx].done);
    }
  }, [bottles, phase, roundIdx, setPetMood, ROUNDS]);

  useEffect(() => {
    if (phase !== 'roundDone') return;
    if (roundIdx + 1 < ROUNDS.length) {
      sfx.round();
      const t = setTimeout(() => startRound(roundIdx + 1, ROUNDS), 2200);
      return () => clearTimeout(t);
    }
    sfx.fanfare();
    clearSpot('potion-sort');
    const m = metricsRef.current;
    const totalTries = m.correct + m.wrong;
    logQuestMetric('processing', 'potion-sort', {
      level,
      sortAccuracy: totalTries ? Math.round((m.correct / totalTries) * 100) : 0,
      avgSortMs: m.sortMs.length ? Math.round(m.sortMs.reduce((s, v) => s + v, 0) / m.sortMs.length) : 0,
      missed: m.missed,
      bestCombo: m.bestCombo,
      totalMs: Date.now() - m.startedAt,
    });
    const light = levelStarlight(level, m.missed);
    awardStarlight(light);
    setEarned(light);
    recordGameLevel('potion-sort', level, roundEase(m.missed + m.wrong, m.correct + m.missed + m.wrong));
    const t = setTimeout(() => setPhase('done'), 1600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundIdx, level]);

  // ── Round 12 QA: steady potions while the child drags one ──
  // Muse saw potions drifting during a drag, so a grab could land where a
  // potion was a moment ago. While a potion is held, every other potion
  // hovers exactly where it is (its fall and its landing timer stop), and
  // they all carry on falling from there once it is let go.
  function holdOthers(exceptId: number) {
    const area = areaRef.current?.getBoundingClientRect();
    if (!area) return;
    const now: Record<number, number> = {};
    areaRef.current!.querySelectorAll<HTMLElement>('[data-bottle-id]').forEach(el => {
      const r = el.getBoundingClientRect();
      now[Number(el.dataset.bottleId)] = r.top + r.height / 2 - area.top;
    });
    for (const b of bottlesRef.current) {
      if (b.id === exceptId || b.dragging) continue;
      landingRef.current[b.id] = (landingRef.current[b.id] ?? 0) + 1; // its landing timer no longer counts
    }
    setBottles(prev => prev.map(b => (b.id === exceptId || b.dragging || b.held) ? b
      : { ...b, held: true, teeter: false, y: now[b.id] ?? b.y }));
  }
  function releaseOthers() {
    const { h } = sizeRef.current;
    const fallTo = h * LAND_Y;
    const full = ROUNDS[roundIdx].fallMs * tuning.fall;
    const timing: Record<number, number> = {};
    for (const b of bottlesRef.current) {
      if (!b.held) continue;
      timing[b.id] = Math.max(300, full * Math.max(0, fallTo - b.y) / Math.max(1, fallTo - 56));
    }
    const ids = Object.keys(timing).map(Number);
    if (!ids.length) return;
    setBottles(prev => prev.map(b => b.held ? { ...b, held: false, ms: timing[b.id] ?? b.ms } : b));
    requestAnimationFrame(() => {
      setBottles(prev => prev.map(b => (ids.includes(b.id) && !b.dragging && !b.held) ? { ...b, y: fallTo } : b));
    });
    for (const id of ids) scheduleLanding(id, timing[id] + 30);
  }

  function pointerPos(e: React.PointerEvent) {
    const rect = areaRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onDragStart(e: React.PointerEvent, id: number, target?: HTMLElement) {
    e.preventDefault();
    // hold it where it is right now (it was mid-fall)
    const el = target ?? e.currentTarget as HTMLElement;
    const rect = areaRef.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const y = rect ? r.top + r.height / 2 - rect.top : undefined;
    // a press on the potion keeps its grip point; a press beside it (grabNear)
    // brings the potion to the finger
    const onIt = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    const dx = onIt ? r.left + r.width / 2 - e.clientX : 0;
    const dy = onIt ? r.top + r.height / 2 - e.clientY : 0;
    dragRef.current = { id, startedAt: Date.now(), dx, dy };
    setBottles(prev => prev.map(b => b.id === id ? { ...b, dragging: true, held: false, teeter: false, y: y ?? b.y } : b));
    holdOthers(id);
  }

  // a press just beside a potion (a small finger missed), or where a potion
  // WAS a moment ago (it kept falling while the child aimed: Muse round 12),
  // picks up the nearest potion within reach. Reach goes further downwards:
  // about 1.2 s of falling, because that is where an aimed-at potion went.
  function grabNear(e: React.PointerEvent) {
    if (dragRef.current) return; // a potion's own press got there first
    const p = { x: e.clientX, y: e.clientY };
    const { h } = sizeRef.current;
    const pxPerMs = Math.max(0, h * LAND_Y - 56) / Math.max(1, ROUNDS[roundIdx].fallMs * tuning.fall);
    const fell = pxPerMs * 1200;
    let best: { id: number; el: HTMLElement; d: number } | null = null;
    areaRef.current?.querySelectorAll<HTMLElement>('[data-bottle-id]').forEach(el => {
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - p.x;
      const dy = r.top + r.height / 2 - p.y; // + = the potion is below the press
      const reachX = r.width * 0.9, reachUp = r.height * 0.9, reachDown = r.height * 0.9 + fell;
      if (Math.abs(dx) > reachX || dy < -reachUp || dy > reachDown) return;
      // measured as if the potion were back where the child saw it
      const d = Math.hypot(dx, dy > 0 ? dy * (r.height * 0.9) / reachDown : dy);
      if (!best || d < best.d) best = { id: Number(el.dataset.bottleId), el, d };
    });
    const hit = best as { id: number; el: HTMLElement; d: number } | null;
    if (hit) onDragStart(e, hit.id, hit.el);
  }

  function onDragMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const p = pointerPos(e);
    // Round 13 QA (the "This page couldn't load" crash, seen twice): read the
    // potion's id NOW. React runs this update a moment later, and a drop in
    // the same beat had already emptied dragRef, so `dragRef.current!.id`
    // threw and took the whole page down.
    const { id, dx, dy } = drag;
    setBottles(prev => prev.map(b => b.id === id ? { ...b, x: p.x + dx, y: p.y + dy } : b));
  }

  function onDragEnd(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    // where the potion is drawn (it keeps the grip point), which is what the child aims
    const at = pointerPos(e);
    const p = { x: at.x + drag.dx, y: at.y + drag.dy };
    const { w, h } = sizeRef.current;
    const zoneCount = activeColors().length;
    const zoneW = w / zoneCount;
    const inZoneY = p.y > h * DROP_Y;
    const zoneIdx = Math.min(zoneCount - 1, Math.max(0, Math.floor(p.x / zoneW)));
    const bottle = bottles.find(b => b.id === drag.id);
    if (!bottle) { releaseOthers(); return; }
    // little ones (age bands under 5, lib/ageBands.ts): tap a potion, then tap
    // its cauldron; a tap up high keeps holding the potion, no dragging needed
    if (fit.look.tapToMove && !inZoneY) { dragRef.current = drag; return; }
    // the others carry on falling from where they hovered
    releaseOthers();

    if (inZoneY) {
      const targetColor = activeColors()[zoneIdx].key;
      const ok = targetColor === bottle.color;
      if (ok) {
        sfx.correct();
        metricsRef.current.correct += 1;
        metricsRef.current.sortMs.push(Date.now() - drag.startedAt);
        setCombo(c => {
          const next = c + 1;
          metricsRef.current.bestCombo = Math.max(metricsRef.current.bestCombo, next);
          if (next >= 2) setComboLine(COMBO_LINES[Math.min(COMBO_LINES.length - 1, next - 2)]);
          return next;
        });
        setBottles(prev => prev.filter(b => b.id !== drag.id));
        potionDone();
        // Kailia runs to that cauldron and hops to stir it in; the friend
        // cheers beside her; the brew bubbles up in sparkles
        const cx = zoneCenter(zoneIdx, zoneCount);
        setKailiaX(cx);
        setKailiaHop(n => n + 1);
        setPetX(px => besideKailia(px, cx));
        setPetMood('cheer');
        setPotFx(f => ({ idx: zoneIdx, n: f.n + 1, kind: 'gulp' }));
        {
          const sid = bottle.id;
          const area = areaRef.current?.getBoundingClientRect();
          const pot = areaRef.current?.querySelector(`[data-pot="${bottle.color}"]`)?.getBoundingClientRect();
          const mouth = pot && area ? { x: pot.left + pot.width / 2 - area.left, y: pot.top + pot.height * 0.3 - area.top } : { x: (cx / 100) * w, y: h * 0.7 };
          setSplashes(list => [...list.slice(-3), { id: sid, hex: COLORS.find(c => c.key === bottle.color)!.hex, fromX: p.x, fromY: p.y, toX: mouth.x, toY: mouth.y }]);
          setTimeout(() => setSplashes(list => list.filter(x => x.id !== sid)), 1100);
        }
        fire(cx, 66, ['#FFE066', '#FFFFFF', COLORS.find(c => c.key === bottle.color)!.hex], 12, 56);
        slipStreakRef.current = 0;
        hintAtRef.current = -Infinity;
        setHintColor(null);
        setNoelLine(['Splash! Perfect match!', 'Into the pot it goes!', 'Bubble bubble!', 'Just right!'][metricsRef.current.correct % 4]);
        setNoelMood('excited');
        return;
      }
      sfx.wrong();
      metricsRef.current.wrong += 1;
      setCombo(0);
      setPotFx(f => ({ idx: zoneIdx, n: f.n + 1, kind: 'wobble' }));
      setNoelLine("Close! Try matching the COLOR, you've got this!");
      setNoelMood('thinking');
      slip();
    }
    // released outside any zone, or in the wrong one — let it carry on
    // falling from where it was let go, never a dead end
    const fallTo = h * LAND_Y;
    const from = Math.min(p.y, fallTo - 30);
    const ms = Math.max(600, ROUNDS[roundIdx].fallMs * tuning.fall * (fallTo - from) / (fallTo - 56));
    setBottles(prev => prev.map(b => b.id === drag.id ? { ...b, dragging: false, y: from, ms } : b));
    requestAnimationFrame(() => {
      setBottles(prev => prev.map(b => (b.id === drag.id && !b.dragging) ? { ...b, y: fallTo } : b));
    });
    scheduleLanding(drag.id, ms + 30);
  }

  function tickle() {
    setPetMood('dance');
    setTimeout(() => setPetMood('idle'), 1300);
  }

  const colorsNow = activeColors();
  const hintIdx = hintColor ? colorsNow.findIndex(c => c.key === hintColor) : -1;
  // during a hint the friend stands right under the cauldron to use and
  // Kailia steps aside for it
  const petAt = hintIdx >= 0 ? zoneCenter(hintIdx, colorsNow.length) : besideKailia(petX, kailiaX);
  const kailiaAt = hintIdx >= 0 ? besideKailia(kailiaX, petAt) : kailiaX;

  const theme = { bg: 'radial-gradient(120% 80% at 50% 0%, #4c3a9e 0%, #2a1f6b 45%, #160f3d 100%)', accent: '#A855F7', accent2: '#7C3AED' };

  if (phase === 'intro') return (
    <GameIntro
      title="Potion Sort"
      theme={theme}
      pet={pet}
      story={<p>The owl&apos;s potions are tumbling off the shelf! Drag each one into the cauldron with the
        <strong> same color</strong> before it lands. Kailia will stir them in!</p>}
      extras={
        <div className="flex justify-center items-end gap-3">
          {planRounds(level, fit.look.maxChoices, fit.look.tapToMove).at(-1)!.colors.map(k => COLORS.find(c => c.key === k)!).map((c, i) => (
            <span key={c.key} className="float inline-block" style={{ animationDelay: `${i * 0.25}s` }}><PotionBottle color={c.hex} size={38} /></span>
          ))}
        </div>
      }
      levels={<LevelPath gameId="potion-sort" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
      startLabel={saved && (saved.part > 0 || saved.done > 0) ? <>Keep going: Round {saved.part + 1}!</> : <>Play level {level}</>}
      onStart={() => { setPhase('playing'); startGame(); }}
      footer={<SkillIntro gameId="potion-sort" />}
    />
  );

  if (phase === 'done') return (
    <GameFinish
      title={`Level ${level} complete!`}
      theme={theme}
      pet={pet}
      trophy={<span className="inline-flex items-end gap-2">{COLORS.map(c => <PotionBottle key={c.key} color={c.hex} size={34} />)}</span>}
      message={<>Every cauldron is bubbling. {pet.name} is doing a potion dance!</>}
      earned={earned}
      actions={<>
        <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('potion-sort', level)); setPhase('intro'); }}>{nextLabel('potion-sort', level)} <GoArrow /></PlayButton>
        <SoftButton href="/play">Back to the map</SoftButton>
      </>}
    />
  );

  const fallMs = ROUNDS[roundIdx].fallMs * tuning.fall;

  return (
    <main className="relative overflow-hidden min-h-screen pb-6" style={{ background: 'linear-gradient(180deg,#1e1b4b,#312e81)', isolation: 'isolate' }}>
      <GameBackdrop mode="play" />
      {/* Round 11 QA: on a computer the potion room uses the screen's width
          (like Kailia's Trail), not a ~420px phone column; on a phone it is
          the same tall room as before */}
      <div data-play-col data-potion-col className="max-w-md [@media(min-width:1024px)_and_(min-height:601px)]:max-w-[1400px] mx-auto px-3 lg:px-6">
        <div className="flex items-center justify-between pt-4 pb-2 px-1">
          <Link href="/play" className="kp-back font-bold text-sm text-purple-200">← Map</Link>
          <h1 className="text-xl font-extrabold text-white drop-shadow">
            Potion Sort <span className="text-xs font-bold text-yellow-300 align-middle ml-1 px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(253,224,71,0.15)', border: '1px solid rgba(253,224,71,0.4)' }}>Lv {level}</span>
          </h1>
          <span className="flex justify-end gap-1 w-16" aria-hidden>
            {ROUNDS.map((_, i) => (
              <span key={i} className="inline-block w-2.5 h-2.5 rounded-full"
                style={{ background: '#FDE047', boxShadow: '0 0 8px #FDE047', opacity: i < roundIdx || (i === roundIdx && phase === 'roundDone') ? 1 : 0.25 }} />
            ))}
          </span>
        </div>

        <div ref={areaRef} data-play-field data-potion-round={roundIdx} data-potion-done={handledRef.current} onPointerDown={grabNear} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerLeave={onDragEnd}
          className="relative w-full rounded-[28px] overflow-hidden select-none aspect-[3/4.2] [@media(min-width:1024px)_and_(min-height:601px)]:aspect-auto [@media(min-width:1024px)_and_(min-height:601px)]:h-[max(480px,calc(100dvh-190px))]"
          style={{ touchAction: 'none', boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.3), 0 10px 0 rgba(0,0,0,0.25)' }}>

          <PotionRoom />

          {/* the cauldrons on the hearth, one per color */}
          {colorsNow.map((c, i) => {
            const n = colorsNow.length;
            const wPct = Math.min(30, 92 / n);
            return (
              <div key={`${c.key}-${n}`} data-pot={c.key} className="absolute pointer-events-none" style={{
                left: `${zoneCenter(i, n)}%`, top: '83.5%', width: `${wPct}%`, maxWidth: 210, transform: 'translate(-50%, -100%)', zIndex: 3,
              }}>
                <div key={potFx.idx === i ? potFx.n : 'still'}
                  className={`${potFx.idx === i ? (potFx.kind === 'wobble' ? 'soft-wobble' : 'kp-jelly') : ''} ${hintIdx === i ? 'hint-glow' : ''}`}
                  style={{ transformOrigin: '50% 100%' }}>
                  <Cauldron color={c.hex} dark={c.dark} seed={i} />
                </div>
              </div>
            );
          })}

          {/* bottles tumbling off the shelf */}
          {bottles.map(b => {
            const c = COLORS.find(x => x.key === b.color)!;
            return (
              <div key={b.id} onPointerDown={e => onDragStart(e, b.id)} data-bottle={b.color} data-bottle-id={b.id}
                data-bottle-held={b.held ? '' : undefined}
                className="absolute cursor-grab active:cursor-grabbing flex items-center justify-center"
                style={{
                  left: b.x, top: b.y, width: 76 * roomK, height: 92 * roomK, transform: 'translate(-50%, -50%)',
                  transition: (b.dragging || b.held) ? 'none' : `top ${b.ms ?? fallMs}ms linear`,
                  zIndex: b.dragging ? 20 : 10, touchAction: 'none',
                }}>
                <div data-potion-teeter={b.teeter ? '' : undefined} className={b.teeter ? 'potion-teeter' : (b.dragging || b.held) ? '' : 'wiggle'}
                  style={{ transform: b.dragging ? 'scale(1.12) rotate(-8deg)' : undefined, transition: 'transform 0.15s', transformOrigin: '50% 90%',
                    ['--glow' as string]: c.hex } as CSSProperties}>
                  <PotionBottle color={c.hex} size={50 * roomK} />
                </div>
              </div>
            );
          })}

          <StoryGuest who={ROUNDS[roundIdx]?.who} x={92} y={GROUND} size={Math.round(46 * roomK)} z={11} cheer={phase === 'roundDone'} />
          <KailiaActor x={kailiaAt} y={GROUND} h={Math.round(68 * roomK)} hop={kailiaHop} z={12} />
          <div data-pet>
            <Actor art={pet.art} name={pet.name} x={petAt} y={GROUND - 0.5} h={Math.round(50 * roomK)}
              mood={hintIdx >= 0 ? 'talk' : petMood} moodKey={petMoodKey} moveMs={800}
              flip={petAt < kailiaAt} onTap={tickle} z={13} />
          </div>
          {/* a sorted potion tips into its cauldron: the bottle dives in, the
              brew splashes up in its own color and a burst of bubbles rises */}
          {splashes.map(sp => (
            <div key={sp.id} data-potion-splash className="absolute pointer-events-none" style={{ left: 0, top: 0, width: '100%', height: '100%', zIndex: 14 }}>
              <div className="potion-dive absolute" style={{ left: sp.fromX, top: sp.fromY,
                ['--dx' as string]: `${sp.toX - sp.fromX}px`, ['--dy' as string]: `${sp.toY - sp.fromY}px` } as CSSProperties}>
                <div style={{ transform: 'translate(-50%,-50%)' }}><PotionBottle color={sp.hex} size={50 * roomK} /></div>
              </div>
              <div className="absolute" style={{ left: sp.toX, top: sp.toY }}>
                <span className="potion-ring absolute rounded-[50%]" style={{ width: 90 * roomK, height: 26 * roomK, marginLeft: -45 * roomK, marginTop: -13 * roomK, border: `4px solid ${sp.hex}` }} />
                {[-60, -30, -8, 14, 38, 64].map((deg, k) => (
                  <span key={k} className="potion-drop absolute rounded-full" style={{
                    width: (8 + (k % 3) * 3) * roomK, height: (8 + (k % 3) * 3) * roomK, background: sp.hex, border: '2px solid #FFF8E7',
                    ['--a' as string]: `${deg}deg`, ['--h' as string]: `${(46 + (k % 2) * 22) * roomK}px`, animationDelay: `${k * 25}ms`,
                  } as CSSProperties} />
                ))}
                {[0, 1, 2, 3, 4].map(k => (
                  <span key={`b${k}`} className="potion-bubble absolute rounded-full" style={{
                    left: (k - 2) * 14 * roomK, width: (10 + (k % 2) * 6) * roomK, height: (10 + (k % 2) * 6) * roomK,
                    border: `2px solid ${sp.hex}`, background: 'rgba(255,255,255,0.35)', animationDelay: `${180 + k * 70}ms`,
                  } as CSSProperties} />
                ))}
              </div>
            </div>
          ))}
          {burstLayer}

          {phase === 'roundDone' && roundIdx + 1 < ROUNDS.length && (
            <div className="absolute inset-x-0 top-[24%] flex justify-center pointer-events-none" style={{ zIndex: 40 }}>
              <p className="bounce-in px-5 py-2 rounded-full text-xl font-extrabold text-purple-950" style={{ background: '#FFF8E7', border: '3px solid #3b2416' }}>
                Round {roundIdx + 2} next!
              </p>
            </div>
          )}
        </div>

        {/* Noel's guide bar */}
        <div className="flex items-center gap-3 mt-3 rounded-2xl p-2.5"
          style={{ background: 'rgba(255,255,255,0.1)', border: '1.5px solid rgba(255,255,255,0.18)' }}>
          <PandaSprite size={46} expression={noelMood} style={{ flexShrink: 0 }} />
          <div data-read-aloud className="rounded-2xl px-3 py-2 text-lg font-bold text-gray-900 bg-white">
            {noelLine}
            {combo >= 2 && <span key={combo} className="block text-base text-purple-700 bounce-in">{comboLine}</span>}
          </div>
        </div>
      </div>
    </main>
  );
}

// the friend stands beside Kailia on the floor, never on top of her
function besideKailia(petX: number, kx: number) {
  const x = Math.abs(petX - kx) >= 18 ? petX : kx + (kx > 50 ? -19 : 19);
  return Math.max(9, Math.min(91, x));
}

// ── A painted potion bottle ──
// Round flask, cork, bright brew with a light rim, so every color reads
// on the dark tower room.
function PotionBottle({ color, size }: { color: string; size: number }) {
  const sk = '#3b2416';
  return (
    <svg viewBox="0 0 40 50" width={size} height={size * 1.25} aria-hidden="true"
      style={{ overflow: 'visible', filter: `drop-shadow(0 0 2px #FFF8E1) drop-shadow(0 0 8px ${color}aa)` }}>
      <g filter="url(#kp-brush)" strokeLinejoin="round">
        <rect x="14.5" y="2" width="11" height="8" rx="2" fill="#B07A45" stroke={sk} strokeWidth="1.8" />
        <path d="M15 10 H25 V17 Q35 21 35 32 A15 15 0 0 1 5 32 Q5 21 15 17z" fill="#EAF6FF" stroke={sk} strokeWidth="2" />
        <path d="M7 30 Q20 25 33 30 A13 13 0 0 1 7 30z" fill={color} />
        <path d="M7.4 32 A13 13 0 0 0 32.6 32" fill={color} />
        <circle cx="16" cy="36" r="2" fill="#FFFFFF" opacity="0.6" /><circle cx="24" cy="39" r="1.3" fill="#FFFFFF" opacity="0.6" />
        <path d="M11 22 Q8 27 9 31" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.8" />
        <path d="M15 10 H25 V17 Q35 21 35 32 A15 15 0 0 1 5 32 Q5 21 15 17z" fill="none" stroke={sk} strokeWidth="2" />
      </g>
    </svg>
  );
}

// ── A bubbling cauldron ──
// Warm copper (not black) so it stands out on the dark room, with the
// brew's color on top and little bubbles rising out of it.
function Cauldron({ color, dark, seed }: { color: string; dark: string; seed: number }) {
  const sk = '#3b2416';
  return (
    <div className="relative w-full">
      {[0, 1, 2].map(i => (
        <span key={i} className="fg-rise absolute rounded-full" style={{
          left: `${30 + i * 18 + seeded(seed, i) * 6}%`, top: '14%', width: 8 + i * 2, height: 8 + i * 2,
          background: color, border: '1.5px solid rgba(255,255,255,0.8)',
          animationDuration: `${1.8 + seeded(seed, i + 3) * 1.2}s`, animationDelay: `${-seeded(seed, i + 6) * 2}s`,
          ['--rise' as string]: '30px', ['--sway' as string]: `${(seeded(seed, i + 9) - 0.5) * 12}px`,
        } as CSSProperties} />
      ))}
      <svg viewBox="0 0 80 60" width="100%" aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
        <ellipse cx="40" cy="12" rx="36" ry="10" fill={color} opacity="0.35" className="fg-glow" />
        <g filter="url(#kp-brush)" stroke={sk} strokeLinejoin="round">
          <path d="M14 52 L10 59 M66 52 L70 59" strokeWidth="4" strokeLinecap="round" />
          <path d="M6 14 Q4 50 40 54 Q76 50 74 14z" fill="#C27C4A" strokeWidth="2.2" />
          <path d="M14 22 Q14 42 30 48" stroke="#E8A774" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="40" cy="14" rx="36" ry="9" fill="#8F5532" strokeWidth="2.2" />
          <ellipse cx="40" cy="14.5" rx="31" ry="6.5" fill={color} stroke={dark} strokeWidth="1.2" />
          <ellipse cx="30" cy="13" rx="7" ry="2" fill="#FFFFFF" opacity="0.45" stroke="none" />
        </g>
      </svg>
    </div>
  );
}

// ── The owl's potion room ──
// Purple stone walls, a round window with the moon and twinkling stars,
// the high shelf of books and jars the potions tumble from, candles, a
// stone hearth for the cauldrons and a wooden floor.
function PotionRoom() {
  const sk = '#3b2416';
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 140" preserveAspectRatio="none">
        <defs>
          <linearGradient id="pr-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2A2466" /><stop offset="1" stopColor="#3D2F7E" />
          </linearGradient>
          <radialGradient id="pr-candle"><stop offset="0" stopColor="#FFD86B" stopOpacity="0.55" /><stop offset="1" stopColor="#FFD86B" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="100" height="140" fill="url(#pr-wall)" />
        {/* stone blocks */}
        <g stroke="#221D55" strokeWidth="0.5" fill="none" opacity="0.8">
          {Array.from({ length: 10 }, (_, r) => (
            <g key={r}>
              <path d={`M0 ${16 + r * 10} H100`} />
              {Array.from({ length: 5 }, (_, c) => <path key={c} d={`M${(c * 22 + (r % 2) * 11) % 100} ${16 + r * 10} v10`} />)}
            </g>
          ))}
        </g>
        <g filter="url(#kp-brush)">
          {/* the high shelf with books and jars */}
          <rect x="0" y="9" width="100" height="3.2" fill="#8A5A32" stroke={sk} strokeWidth="0.6" />
          {/* the stone hearth the cauldrons stand on */}
          <rect x="0" y="116.5" width="100" height="8" fill="#5B4A86" stroke={sk} strokeWidth="0.6" />
          <path d="M0 116.5 H100" stroke="#8F7BC4" strokeWidth="0.8" />
          {/* wooden floor */}
          <rect x="0" y="124.5" width="100" height="15.5" fill="#6B4A2E" />
          <path d="M0 129 H100 M0 134 H100 M18 124.5 v4.5 M52 124.5 v4.5 M80 124.5 v4.5 M34 129 v5 M68 129 v5" stroke="#4E341F" strokeWidth="0.5" />
        </g>
      </svg>
      {/* books, jars and the candle keep their own shape on a wide room
          (computers): each is drawn in its own box, in the room's units */}
      <svg className="absolute" viewBox="0 2 20 7" aria-hidden="true" style={{ left: 0, top: `${2 / 1.4}%`, height: `${7 / 1.4}%`, aspectRatio: '20 / 7' }}>
        <g filter="url(#kp-brush)">
          {[[3, 5.5, '#E57373'], [7.5, 6.5, '#64B5F6'], [11.5, 5, '#FFD54F'], [15, 6, '#81C784']].map(([x, hgt, col], i) => (
            <rect key={i} x={x as number} y={9 - (hgt as number)} width="3.6" height={hgt as number} rx="0.5" fill={col as string} stroke={sk} strokeWidth="0.5" />
          ))}
        </g>
      </svg>
      <svg className="absolute" viewBox="83 2 16 7" aria-hidden="true" style={{ right: '1%', top: `${2 / 1.4}%`, height: `${7 / 1.4}%`, aspectRatio: '16 / 7' }}>
        <g filter="url(#kp-brush)">
          <path d="M84 9 v-4 q0 -1.5 2 -1.5 h3 q2 0 2 1.5 v4z" fill="#B39DDB" stroke={sk} strokeWidth="0.5" />
          <path d="M93 9 v-5 h4 v5z" fill="#80CBC4" stroke={sk} strokeWidth="0.5" />
        </g>
      </svg>
      <svg className="absolute" viewBox="0 41 15 20" aria-hidden="true" style={{ left: 0, top: `${41 / 1.4}%`, height: `${20 / 1.4}%`, aspectRatio: '15 / 20' }}>
        <g filter="url(#kp-brush)">
          <rect x="6" y="52" width="3" height="8" fill="#FFF3E0" stroke={sk} strokeWidth="0.4" />
          <path d="M7.5 52 q-1.4 -2 0 -4 q1.4 2 0 4z" fill="#FFB74D" />
        </g>
        <circle cx="7.5" cy="49" r="7" fill="url(#pr-candle)" className="fg-glow" />
      </svg>
      {/* the round window with the moon and twinkling stars: drawn in its own
          square, so it stays round when the room is wide (computers) */}
      <svg className="absolute" viewBox="58 26 32 32" aria-hidden="true"
        style={{ left: '74%', top: '30%', height: '20%', aspectRatio: '1', transform: 'translate(-50%, -50%)' }}>
        <defs><radialGradient id="pr-sky"><stop offset="0" stopColor="#3B4AA0" /><stop offset="1" stopColor="#151A4A" /></radialGradient></defs>
        <g filter="url(#kp-brush)">
          <circle cx="74" cy="42" r="13" fill="url(#pr-sky)" stroke={sk} strokeWidth="1.2" />
          <circle cx="78" cy="38" r="4.5" fill="#FFF1B8" stroke={sk} strokeWidth="0.5" />
          <path d="M61 42 H87 M74 29 V55" stroke="#6B4A2E" strokeWidth="1.4" />
          <circle cx="74" cy="42" r="13" fill="none" stroke="#8A6239" strokeWidth="2" />
        </g>
        {[[68, 36], [70, 47], [80, 49], [66, 41]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="0.6" fill="#FFFFFF" className="fg-twinkle" style={{ animationDelay: `${-i * 0.7}s` }} />
        ))}
      </svg>
      {/* magic motes drifting up */}
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} className="fg-rise absolute rounded-full" style={{
          left: `${6 + seeded(i, 50) * 88}%`, bottom: `${30 + seeded(i, 51) * 20}%`, width: 6, height: 6,
          background: `radial-gradient(circle, #FFFFFF 0%, ${['#C4B5FD', '#F9A8D4', '#FDE68A', '#86EFAC'][i % 4]} 50%, transparent 75%)`,
          animationDuration: `${6 + seeded(i, 52) * 5}s`, animationDelay: `${-seeded(i, 53) * 8}s`,
          ['--rise' as string]: `${120 + seeded(i, 54) * 120}px`, ['--sway' as string]: `${(seeded(i, 55) - 0.5) * 30}px`,
        } as CSSProperties} />
      ))}
    </div>
  );
}
