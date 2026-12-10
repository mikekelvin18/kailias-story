'use client';

import { buzzGood } from '@/lib/haptics';
import Link from 'next/link';
import { useEffect, useId, useLayoutEffect, useRef, useState, useCallback, useMemo, memo } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import SkillIntro from '@/components/SkillIntro';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import LevelPath from '@/components/LevelPath';
import { logQuestMetric } from '@/lib/metrics';
import { roundEase } from '@/lib/ageBands';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { DifficultyTier } from '@/lib/difficulty';
import { awardStarlight, recordGameLevel, levelStarlight, levelAfter, nextLabel } from '@/lib/rewards';
import NightForestArt from '@/components/games/NightForest';
import GlowBug from '@/components/games/GlowBug';
import { levelStories, randInt, roundRandom } from '@/lib/variety';
import KailiaActorArt from '@/components/games/KailiaActor';
import { usePlayPet } from '@/components/games/playPet';
import ActorArt, { usePetMood } from '@/components/friends/kit/Actor';

// The scene and characters only redraw when their own props change, not on
// every frame the fireflies move (keeps phones smooth).
const NightForest = memo(NightForestArt);
const KailiaActor = memo(KailiaActorArt);
const Actor = memo(ActorArt);
import { loadSpot, saveSpot, clearSpot } from '@/lib/gameSpot';
import { useBursts } from '@/components/friends/kit/Burst';
import { chime } from '@/components/friends/voice';
import { CritterSprite, type SpeciesKey } from '@/components/characters/CritterSprite';
import StoryGuest from '@/components/games/StoryGuest';

// ─── Firefly Catch ────────────────────────────────────────────────────────────
// A real fine-motor exercise: tap drifting fireflies (targeting, speed),
// then drag sleepy ones into the lantern (controlled drag, placement).
// Difficulty ramps gently; a struggling round makes the next one easier.
// All measurement is invisible — the child only sees the story.

// `rest`/`move`: zippy fireflies dart, then hover in place for a moment
// (round 10 QA: they drifted between being seen and the tap landing, so
// half of a 6-year-old's aimed taps missed). Seconds left in each.
interface Firefly { id: number; x: number; y: number; vx: number; vy: number; caught: boolean; rest?: number; move?: number; }
// a caught firefly on its way into the lantern (start spot, px)
interface Homing { id: number; x: number; y: number; }

interface RoundCfg {
  label: string;
  noel: string;
  count: number;
  r: number;       // firefly radius, px
  speed: number;   // drift speed, px/s
  jitter: number;  // random direction changes (zippy round)
  mode: 'tap' | 'drag';
  done?: string;   // the round's happy ending
  who?: Guest | null; // the story's friend, drawn in the glade
}

const BASE_ROUNDS: RoundCfg[] = [
  { label: 'Sleepy fireflies',  noel: 'Tap the fireflies gently to catch them!',                      count: 5, r: 34, speed: 26, jitter: 0,  mode: 'tap' },
  { label: 'Playful fireflies', noel: 'Ooh, these ones like to wander — follow the glow!',            count: 6, r: 26, speed: 55, jitter: 0,  mode: 'tap' },
  { label: 'Zippy fireflies',   noel: 'Whoa, speedy ones! Watch closely and tap right on them!',      count: 6, r: 20, speed: 92, jitter: 70, mode: 'tap' },
  { label: 'Carry them home',   noel: 'These ones are sleepy. Drag each firefly to the lamp!', count: 4, r: 30, speed: 0, jitter: 0, mode: 'drag' },
];

// ── Why Kailia needs the fireflies tonight: a new little story every round ──
// (Kelvin 2026-11-23.) Dealt fairly from this deck (lib/variety.ts).
// Every story names a friend that really shows up in the glade (Kelvin
// 2026-11-23: "it says the deer are safe, but it's only Noel"). `who` is the
// friend drawn on the hill all round and cheering at the round's end; the
// two sky stories have no animal, and the moon/sky is what lights up.
type Guest = Exclude<SpeciesKey, 'dragon' | 'fox' | 'owl' | 'turtle'>;
const NIGHTS: { line: string; done: string; who: Guest | null }[] = [
  { line: 'The peacock wants to show off her feathers tonight. Let\'s make them sparkle!', done: 'Her feathers are sparkling!', who: 'peacock' },
  { line: 'A little bunny is lost in the dark. Let\'s light the way home!', done: 'The bunny found her way home!', who: 'rabbit' },
  { line: 'The parrots are having a night party. Let\'s fill the lanterns!', done: 'The parrots are dancing by the lanterns!', who: 'parrot' },
  { line: 'The baby frog is scared of the dark. Let\'s make his pond glow!', done: 'The baby frog is smiling now!', who: 'frog' },
  { line: 'The squirrel dropped her acorns in the dark. Let\'s light up the forest floor!', done: 'She found every acorn!', who: 'squirrel' },
  { line: 'The moon is hiding behind the clouds. Let\'s make our own moonlight!', done: 'What a bright, glowing night!', who: null },
  { line: 'The deer family is going for a night walk. Let\'s light their path!', done: 'The deer family is walking safely!', who: 'deer' },
  { line: 'The little hedgehog wants a night light for his bedroom.', done: 'Sweet dreams, little hedgehog!', who: 'hedgehog' },
  { line: 'The bees want to see their flowers at night!', done: 'The flowers are twinkling for the bees!', who: 'bee' },
  { line: 'It\'s the koala\'s birthday! Let\'s make a glowing birthday cake.', done: 'Happy birthday, koala!', who: 'koala' },
  { line: 'The swan wants to dance on a sparkly lake!', done: 'The swan is dancing in the light!', who: 'swan' },
  { line: 'Let\'s draw a twinkly picture in the sky!', done: 'What a beautiful sky picture!', who: null },
  { line: 'The raccoon is building a fort and needs some light!', done: 'The raccoon\'s fort is glowing!', who: 'raccoon' },
  { line: 'The butterflies are having a sleepover. Let\'s light their tent!', done: 'Good night, butterflies!', who: 'butterfly' },
];

// The level's rounds: how many fireflies, where the "carry them home"
// round falls, and the story of each round, all changing level to level.
function planFor(level: number): RoundCfg[] {
  const L = Math.max(1, level);
  const nights = levelStories(NIGHTS, 'firefly-catch', L, 4);
  const taps = BASE_ROUNDS.filter(r => r.mode === 'tap');
  const drag = BASE_ROUNDS.find(r => r.mode === 'drag')!;
  const rand = roundRandom('firefly-catch:plan', L);
  // early levels end with the carry round; later the carry round can come
  // anywhere after the first
  const dragAt = L <= 3 ? 3 : randInt(rand, 1, 3);
  const order: RoundCfg[] = [...taps];
  order.splice(dragAt, 0, drag);
  return order.map((r, i) => {
    const extra = r.mode === 'drag' ? Math.floor((L - 1) / 4) : Math.floor((L - 1) / 3);
    const count = Math.min(r.mode === 'drag' ? 7 : 12, r.count + extra + randInt(rand, 0, 1));
    return { ...r, count, noel: `${nights[i].line} ${r.noel}`, done: nights[i].done, who: nights[i].who };
  });
}

const PRAISE = [
  'Amazing catching!', 'The forest is getting brighter!', 'Wow, quick fingers!',
  'Kailia is cheering for you!', 'Beautiful! The fireflies like you!',
];

const noop = () => {};
const clampPct = (v: number) => Math.max(10, Math.min(90, v));
// the friend never stands right on top of Kailia: nudge it beside her
const besideLamp = (x: number) => (Math.abs(x - 50) >= 14 ? x : x < 50 ? 34 : 66);
// …and never onto the lantern either: then it waits on the lamp's other side
const besideKailia = (petX: number, kailiaX: number) => {
  const x = Math.abs(petX - kailiaX) >= 14 ? petX : clampPct(kailiaX + (kailiaX > 50 ? -16 : 16));
  return Math.abs(x - 50) >= 16 ? x : kailiaX < 50 ? 68 : 32;
};

// tap-moving-targets: the fastest a firefly ever drifts (px/s), and how far
// from a firefly a tap still snaps to it (catch assist, round 9 QA)
const MAX_SPEED = 120;
const ZIPPY_MAX_SPEED = 85;
const ASSIST_R = 78;
const ZIPPY_ASSIST_R = 100;
// how far back a tap may aim at where a firefly WAS (a slow finger, or a
// grown-up's mouse, lands up to a second and a half after the eye saw it)
const TRAIL_MS = 1500;
// after a missed tap, every firefly stops to listen for a moment
const FREEZE_MS = 1600;

const LANTERN_ZONE = 84; // drop radius around the lantern, px

// developmental scaling: littler kids get bigger, slower fireflies
const TIER_TUNING: Record<DifficultyTier, { r: number; speed: number; zone: number }> = {
  tiny:  { r: 1.5,  speed: 0.5,  zone: 120 },
  small: { r: 1.15, speed: 0.85, zone: 96 },
  big:   { r: 1,    speed: 1,    zone: LANTERN_ZONE },
};

import { soundEnabled } from '@/lib/accessibility';
import { audioCtx, sfxOut } from '@/lib/sfx';
function playNotes(notes: { f: number; t: number; d: number }[]) {
  if (!soundEnabled()) return;
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    notes.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.12, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + d);
      osc.connect(gain).connect(sfxOut(ctx));
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + d);
    });
  } catch { /* sound is a bonus */ }
}

const sfx = {
  catch:   () => { buzzGood(); playNotes([{ f: 880, t: 0, d: 0.12 }, { f: 1175, t: 0.06, d: 0.18 }]); },
  home:    () => playNotes([{ f: 523, t: 0, d: 0.1 }, { f: 784, t: 0.08, d: 0.22 }]),
  round:   () => playNotes([{ f: 659, t: 0, d: 0.12 }, { f: 784, t: 0.1, d: 0.12 }, { f: 988, t: 0.2, d: 0.25 }]),
  fanfare: () => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.12, d: 0.15 }, { f: 784, t: 0.24, d: 0.15 }, { f: 1047, t: 0.36, d: 0.45 }]),
};

export default function FireflyCatchPage() {
  const fit = useGameFit('firefly-catch');
  const tuning = TIER_TUNING[fit.tier];
  const [phase, setPhase] = useState<'intro' | 'playing' | 'roundDone' | 'done'>('intro');
  // video-game levels: each one a touch faster and trickier; the game
  // remembers the highest level beaten and offers the next one
  const [level, setLevel] = useState(1);
  // a new player starts on their own level (hooks/useGameFit.ts)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('firefly-catch', fit.startLevel)); }, [fit.startLevel]);
  const [roundIdx, setRoundIdx] = useState(0);
  const ROUNDS = useMemo(() => planFor(level), [level]);
  const [cfg, setCfg] = useState<RoundCfg>(BASE_ROUNDS[0]);
  const [fireflies, setFireflies] = useState<Firefly[]>([]);
  const [homing, setHoming] = useState<Homing[]>([]);
  const [gulp, setGulp] = useState(0);
  // Kailia and the friend live in the glade (x, y = % of the scene, at the feet)
  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const [petPos, setPetPos] = useState({ x: 72, y: 93 });
  const [kailiaPos, setKailiaPos] = useState({ x: 30, y: 94 });
  const kailiaXRef = useRef(30);
  useEffect(() => { kailiaXRef.current = kailiaPos.x; }, [kailiaPos.x]);
  const [kailiaHop, setKailiaHop] = useState(0);
  const [hintId, setHintId] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const { layer: burstLayer, fire } = useBursts();
  const [totalCaught, setTotalCaught] = useState(0);
  const [noelLine, setNoelLine] = useState(BASE_ROUNDS[0].noel);
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('happy');
  const [praise, setPraise] = useState(PRAISE[0]);

  const areaRef = useRef<HTMLDivElement>(null);
  /** the starlight this level gave, worked out once (round 15 QA) */
  const [awarded, setAwarded] = useState(0);
  const sizeRef = useRef({ w: 360, h: 480 });
  const rafRef = useRef(0);
  const lastTickRef = useRef(0);
  const lastCatchRef = useRef(0);
  const consecMissRef = useRef(0);
  // catch assist: after misses the whole round drifts slower, and the
  // firefly with the white ring holds still until it is caught
  const slowRef = useRef(1);
  const freezeUntilRef = useRef(0);
  const hintIdRef = useRef<number | null>(null);
  useEffect(() => { hintIdRef.current = hintId; }, [hintId]);
  const roundMissesRef = useRef(0);
  const burstIdRef = useRef(0);
  const dragRef = useRef<{ id: number; path: number; lx: number; ly: number; sx: number; sy: number; cx: number; cy: number } | null>(null);
  // the firefly being carried is moved straight on screen (no re-render per
  // finger move), so dragging stays smooth on phones; its spot is saved
  // when the finger lifts
  const flyEls = useRef(new Map<number, HTMLDivElement>());
  const lastPetMoveRef = useRef(0);
  const [carried, setCarried] = useState(0); // drops made this round (hides the "to the lamp" guide)
  // the carried firefly is over the lamp's ring: "Drop in light!"
  const [nearLamp, setNearLamp] = useState(false);
  const nearLampRef = useRef(false);
  // where the light beads start: the carried firefly, or the sleepy one nearest the lamp
  const beadFromRef = useRef<{ x: number; y: number } | null>(null);
  const metricsRef = useRef({
    tapOffsets: [] as number[], catchMs: [] as number[], misses: 0,
    dragRatios: [] as number[], dropOffsets: [] as number[], startedAt: 0,
  });

  const totalNeeded = ROUNDS.reduce((s, r) => s + r.count, 0);

  const lanternPos = useCallback(() => {
    const { w, h } = sizeRef.current;
    return { x: w / 2, y: h - 64 };
  }, []);

  // ── Round setup ──
  const startRound = useCallback((idx: number, already = 0) => {
    const area = areaRef.current;
    if (area) {
      const rect = area.getBoundingClientRect();
      sizeRef.current = { w: rect.width, h: rect.height };
    }
    const { w, h } = sizeRef.current;

    // developmental tier sets the baseline; a tough previous round
    // makes this one gentler still
    const struggled = roundMissesRef.current > 4;
    const base = ROUNDS[idx];
    // level curve: +12% speed and slightly smaller fireflies per level,
    // capped so it stays fun rather than frantic
    const lvlSpeed = 1 + Math.min(2.2, (level - 1) * 0.12);
    const lvlSize = Math.max(0.72, 1 - (level - 1) * 0.035);
    const round: RoundCfg = {
      ...base,
      // never smaller than the age band's smallest tap (lib/ageBands.ts),
      // and as fast as the band's speed (under 3: 0.4×, 3–4: 0.6× … 9–12: 1.2×)
      r: Math.max(Math.round(fit.look.minTap / 2), Math.round(base.r * tuning.r * lvlSize * (struggled ? 1.3 : 1))),
      // Round 9 QA: zippy fireflies at higher levels drifted too far
      // between seeing and tapping. Never faster than a small hand can follow.
      speed: Math.min(base.jitter ? ZIPPY_MAX_SPEED : MAX_SPEED, base.speed * fit.look.speed * lvlSpeed * (struggled ? 0.75 : 1)),
      jitter: Math.min(40, base.jitter),
    };
    slowRef.current = 1;

    roundMissesRef.current = 0;
    consecMissRef.current = 0;
    lastCatchRef.current = performance.now();

    // spread out: no firefly starts on top of another (Kelvin 2026-12-02
    // saw two drawn as one doubled bug)
    const flies: Firefly[] = [];
    for (let i = 0; i < round.count; i++) {
      const angle = Math.random() * Math.PI * 2;
      let x = 0, y = 0;
      for (let tries = 0; tries < 30; tries++) {
        x = round.r + 12 + Math.random() * (w - 2 * (round.r + 12));
        y = round.r + 12 + Math.random() * (h - 170 - round.r);
        if (flies.every(o => Math.hypot(o.x - x, o.y - y) > round.r * 2.6)) break;
      }
      flies.push({ id: idx * 100 + i, x, y, vx: Math.cos(angle) * round.speed, vy: Math.sin(angle) * round.speed,
        // coming back to a part: the fireflies already caught stay caught
        caught: i < already,
        // zippy ones start at different moments of their dart-and-hover
        ...(round.jitter ? { rest: Math.random() * 1.4, move: 0.5 + Math.random() * 0.5 } : {}) });
    }

    setCfg(round);
    setHintId(null);
    setHoming([]);
    setKailiaPos({ x: 30, y: 94 });
    setPetPos({ x: 72, y: 93 });
    setRoundIdx(idx);
    setFireflies(flies);
    setCarried(0);
    // Noel saves the spot: coming back later carries on from this part
    saveSpot('firefly-catch', { level, part: idx, caught: Math.min(already, round.count), misses: metricsRef.current.misses });
    // little ones send a sleepy firefly home with one tap (no dragging needed)
    setNoelLine(round.mode === 'drag' && fit.look.tapToMove ? round.noel.replace('Drag each firefly to the lamp!', 'Tap each sleepy firefly to send it home to the lamp!') : round.noel);
    setNoelMood('excited');
    setPhase('playing');
  }, [tuning, level, ROUNDS, fit.look]);

  // The first round waits until the play area is really on screen, so the
  // fireflies are placed in its true size from the start (before, they were
  // placed in a guessed 360×480 box and then stretched, and for a moment the
  // drawing and the taps could disagree: Kelvin 2026-12-02, Lv 11).
  const [pendingStart, setPendingStart] = useState<{ part: number; caught: number } | null>(null);
  // where the child left this level last time (round 9 QA: quitting at
  // Part 3 used to restart at Part 1)
  const [savedPart, setSavedPart] = useState<number | null>(null);
  const [savedCaught, setSavedCaught] = useState(0);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved spot is only readable after mount
  useEffect(() => { const s = loadSpot('firefly-catch', level); setSavedPart(s?.part ?? null); setSavedCaught(s?.caught ?? 0); }, [level]);
  function startGame() {
    const spot = loadSpot('firefly-catch', level);
    const from = spot && spot.part < ROUNDS.length ? spot.part : 0;
    // round 10 QA: the fireflies caught inside the part come back too
    const inPart = spot && spot.part === from ? Math.max(0, Math.min(ROUNDS[from].count, spot.caught ?? 0)) : 0;
    metricsRef.current = { tapOffsets: [], catchMs: [], misses: spot ? spot.misses ?? 0 : 0, dragRatios: [], dropOffsets: [], startedAt: Date.now() };
    setTotalCaught(ROUNDS.slice(0, from).reduce((n, r) => n + r.count, 0) + inPart);
    sfx.round();
    setFireflies([]);
    setPendingStart({ part: from, caught: inPart });
    setPhase('playing');
  }
  useLayoutEffect(() => {
    if (pendingStart === null || phase !== 'playing' || !areaRef.current) return;
    const from = pendingStart;
    setPendingStart(null);
    startRound(from.part, from.caught);
  }, [pendingStart, phase, startRound]);

  // The play area is sized to fit the screen (a phone turned sideways makes
  // it shorter), and the first round starts before it is on screen. Keep the
  // fireflies' world the same size as the play area: when it changes, every
  // firefly moves with it, so none is ever left outside the frame.
  useEffect(() => {
    if (phase === 'intro') return;
    const el = areaRef.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const { w, h } = sizeRef.current;
      if (!r.width || !r.height || (Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1)) return;
      const sx = r.width / w, sy = r.height / h;
      sizeRef.current = { w: r.width, h: r.height };
      setFireflies(prev => prev.map(f => ({ ...f, x: f.x * sx, y: f.y * sy })));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  // ── Drift physics ──
  useEffect(() => {
    if (phase !== 'playing' || cfg.mode !== 'tap' || cfg.speed === 0) return;
    lastTickRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;
      const { w, h } = sizeRef.current;
      setFireflies(prev => prev.map(f => {
        if (f.caught || f.id === hintIdRef.current) return f;
        // stopped to listen after a missed tap
        if (now < freezeUntilRef.current) return f;
        // zippy: dart, then hover still for a moment (a fair chance to tap)
        if (f.rest !== undefined) {
          if (f.rest > 0) return { ...f, rest: f.rest - dt };
          const move = (f.move ?? 0) - dt;
          if (move <= 0) return { ...f, rest: 0.9 + Math.random() * 0.7, move: 0.6 + Math.random() * 0.5 };
          f = { ...f, move };
        }
        let { vx, vy } = f;
        // two fireflies that drift together gently push apart, so they
        // never sit on top of each other looking like one doubled bug
        for (const o of prev) {
          if (o === f || o.caught) continue;
          const dx = f.x - o.x, dy = f.y - o.y, dist = Math.hypot(dx, dy);
          if (dist < cfg.r * 2.2) {
            const sp = Math.hypot(vx, vy) || cfg.speed || 1;
            const ux = dist ? dx / dist : 1, uy = dist ? dy / dist : 0;
            vx = ux * sp; vy = uy * sp;
            break;
          }
        }
        if (cfg.jitter && Math.random() < 0.02) {
          vx += (Math.random() - 0.5) * cfg.jitter;
          vy += (Math.random() - 0.5) * cfg.jitter;
          const sp = Math.hypot(vx, vy) || 1;
          vx = (vx / sp) * cfg.speed;
          vy = (vy / sp) * cfg.speed;
        }
        let x = f.x + vx * dt * slowRef.current;
        let y = f.y + vy * dt * slowRef.current;
        if (x < cfg.r) { x = cfg.r; vx = Math.abs(vx); }
        if (x > w - cfg.r) { x = w - cfg.r; vx = -Math.abs(vx); }
        if (y < cfg.r) { y = cfg.r; vy = Math.abs(vy); }
        if (y > h - 150) { y = h - 150; vy = -Math.abs(vy); }
        return { ...f, x, y, vx, vy };
      }));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase, cfg]);

  // the light beads start at the sleepy firefly nearest the lamp (or, while
  // one is carried, follow it: onPointerMove)
  useEffect(() => {
    if (draggingId !== null) return;
    const lamp = lanternPos();
    let best: Firefly | null = null;
    for (const f of fireflies) {
      if (f.caught) continue;
      if (!best || Math.hypot(f.x - lamp.x, f.y - lamp.y) < Math.hypot(best.x - lamp.x, best.y - lamp.y)) best = f;
    }
    beadFromRef.current = best ? { x: best.x, y: best.y } : null;
  }, [fireflies, draggingId, lanternPos]);

  // ── Round completion detection ──
  useEffect(() => {
    if (phase !== 'playing' || fireflies.length === 0) return;
    if (fireflies.every(f => f.caught)) {
      setPhase('roundDone');
      setPraise(cfg.done ?? PRAISE[Math.floor(Math.random() * PRAISE.length)]);
      setNoelMood('celebrating');
    }
  }, [fireflies, phase, cfg.done]);

  // ── Advance to the next round (or finish) ──
  // Kept separate from detection so the timer survives the phase change.
  useEffect(() => {
    if (phase !== 'roundDone') return;
    if (roundIdx + 1 < ROUNDS.length) {
      sfx.round();
      const t = setTimeout(() => startRound(roundIdx + 1), 2400);
      return () => clearTimeout(t);
    }
    // game finished — log the quiet metrics
    clearSpot('firefly-catch');
    setSavedPart(null);
    setSavedCaught(0);
    sfx.fanfare();
    const m = metricsRef.current;
    const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
    logQuestMetric('fine motor', 'firefly-catch', {
      level,
      tapAccuracy: Math.round((1 - avg(m.tapOffsets)) * 100),
      avgCatchMs: Math.round(avg(m.catchMs)),
      misses: m.misses,
      dragEfficiency: Math.round(avg(m.dragRatios) * 100),
      dropAccuracy: Math.round((1 - avg(m.dropOffsets)) * 100),
      totalMs: Date.now() - m.startedAt,
    });
    // ✨ higher levels shine brighter
    // round 15: worked out once; the party badge shows this same number
    const gave = levelStarlight(level, m.misses);
    awardStarlight(gave);
    setAwarded(gave);
    recordGameLevel('firefly-catch', level, roundEase(m.misses, totalNeeded));
    const t = setTimeout(() => setPhase('done'), 1500);
    return () => clearTimeout(t);
  }, [phase, roundIdx, startRound, level, ROUNDS.length]);

  // ── The friend plays along ──
  // While fireflies drift, the friend scampers along the ground after
  // them (it wants to catch one too). Fireflies are tracked in a ref so
  // this timer doesn't restart every animation frame.
  const fliesRef = useRef<Firefly[]>([]);
  // where each firefly was over the last half second (see the tap check)
  const trailRef = useRef<{ at: number; pts: Map<number, { x: number; y: number }> }[]>([]);
  useEffect(() => {
    fliesRef.current = fireflies;
    const at = performance.now();
    trailRef.current = [...trailRef.current.filter(t => at - t.at <= TRAIL_MS + 50),
      { at, pts: new Map(fireflies.map(f => [f.id, { x: f.x, y: f.y }])) }];
  }, [fireflies]);
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      const { w } = sizeRef.current;
      const free = fliesRef.current.filter(f => !f.caught);
      if (!free.length || dragRef.current) return;
      const f = free[Math.floor(Math.random() * free.length)];
      setPetPos({ x: besideKailia(clampPct((f.x / w) * 100 + 8), kailiaXRef.current), y: 93 });
    }, 2600);
    return () => clearInterval(id);
  }, [phase]);

  // a catch: Kailia dashes under it and jumps, the friend cheers, the
  // firefly zooms into the lantern and sparkles pop
  function cheer(x: number, y: number) {
    const { w, h } = sizeRef.current;
    // she runs under the catch, but never onto the lantern in the middle
    // (in the carry round every catch is at the lamp)
    const kx = besideLamp(clampPct((x / w) * 100));
    setKailiaPos({ x: kx, y: 94 });
    setPetPos(p => ({ ...p, x: besideKailia(p.x, kx), y: 93 }));
    setKailiaHop(n => n + 1);
    setPetMood('cheer');
    setHintId(null);
    fire((x / w) * 100, (y / h) * 100);
    const id = ++burstIdRef.current;
    setHoming(prev => [...prev, { id, x, y }]);
    // the swoop home takes a little longer in Calm mode (HomingBug)
    const homeMs = document.documentElement.dataset.calm === 'true' ? HOME_MS * 1.4 : HOME_MS;
    setTimeout(() => {
      setHoming(prev => prev.filter(b => b.id !== id));
      setGulp(n => n + 1);
      const l = lanternPos();
      fire((l.x / w) * 100, ((l.y - 30) / h) * 100, ['#FFE066', '#FFF7B0', '#FFFFFF'], 8, 44);
    }, homeMs);
  }

  // after a few misses the friend runs under a firefly to point it out
  function friendHint(x: number, y: number) {
    const { w, h } = sizeRef.current;
    let best: Firefly | null = null;
    for (const f of fireflies) {
      if (f.caught) continue;
      if (!best || Math.hypot(f.x - x, f.y - y) < Math.hypot(best.x - x, best.y - y)) best = f;
    }
    if (!best) return;
    setHintId(best.id);
    // the friends are drawn sitting, so they stay on the ground: it runs
    // underneath the firefly and bounces to point it out
    setPetMood('talk');
    setPetPos({ x: besideKailia(clampPct((best.x / w) * 100), kailiaPos.x), y: 93 });
  }

  // tapping the friend asks for help (Muse round 7): it runs under a firefly
  // and a white ring circles it
  const tickle = () => {
    chime.tap();
    if (phase === 'playing' && cfg.mode === 'tap') {
      const { w, h } = sizeRef.current;
      friendHint(w / 2, h / 2);
      setNoelLine(`${pet.name} found one! Tap the firefly with the white ring.`);
      return;
    }
    setPetMood('dance');
    setTimeout(() => setPetMood('idle'), 1300);
  };

  // Noel saves the spot after every catch, not only at the start of a part
  // (round 10 QA: quitting at 1 of 11 came back at 0 of 11)
  function keepSpot(caughtInPart: number) {
    if (caughtInPart >= fireflies.length) {
      // the part is done: coming back starts the next part fresh
      if (roundIdx + 1 < ROUNDS.length) saveSpot('firefly-catch', { level, part: roundIdx + 1, caught: 0, misses: metricsRef.current.misses });
      return;
    }
    saveSpot('firefly-catch', { level, part: roundIdx, caught: caughtInPart, misses: metricsRef.current.misses });
  }

  function pointerPos(e: React.PointerEvent): { x: number; y: number } {
    const rect = areaRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  // ── Tap & drag handling ──
  function onPointerDown(e: React.PointerEvent) {
    if (phase !== 'playing') return;
    // tickling the friend is play, not a missed catch
    if ((e.target as HTMLElement).closest?.('[data-pet]')) return;
    const { x, y } = pointerPos(e);

    if (cfg.mode === 'drag') {
      const target = fireflies.find(f => !f.caught && Math.hypot(f.x - x, f.y - y) <= cfg.r + 18);
      if (target && fit.look.tapToMove) {
        // tap to move: the firefly floats straight home to the lamp
        const home = lanternPos();
        dragRef.current = { id: target.id, path: Math.hypot(home.x - target.x, home.y - target.y), lx: home.x, ly: home.y, sx: target.x, sy: target.y, cx: home.x, cy: home.y };
        chime.tap();
        onPointerUp();
        return;
      }
      if (target) {
        dragRef.current = { id: target.id, path: 0, lx: x, ly: y, sx: target.x, sy: target.y, cx: target.x, cy: target.y };
        setDraggingId(target.id);
        chime.tap();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* keep dragging even if capture fails */ }
      }
      return;
    }

    // tap mode: forgiving halo around each firefly, and around where it was
    // a moment ago (Muse round 7: on Lv16 a firefly moved 20–50px between
    // being seen and the tap landing, so aimed taps missed). A finger aims at
    // what the eye saw about a third of a second earlier.
    let best: Firefly | null = null;
    let bestDist = Infinity;
    const recent = trailRef.current.filter(t => performance.now() - t.at <= TRAIL_MS);
    const reach = cfg.jitter ? ZIPPY_ASSIST_R : ASSIST_R;
    let bestLive = Infinity;
    // Kelvin 2026-12-02 (Lv 11, tablet): tapping right on a firefly did
    // nothing. Where each firefly is DRAWN right now is measured too, so a
    // tap on what the child sees always counts, even when the drawing and
    // the game's numbers drift apart for a moment on a busy device.
    const drawnAt = new Map<number, { x: number; y: number }>();
    flyEls.current.forEach((el, id) => {
      const r = el.getBoundingClientRect();
      if (r.width) drawnAt.set(id, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    });
    for (const f of fireflies) {
      if (f.caught) continue;
      let d = Math.hypot(f.x - x, f.y - y);
      const seen = drawnAt.get(f.id);
      if (seen) d = Math.min(d, Math.hypot(seen.x - e.clientX, seen.y - e.clientY));
      const live = d; // how close the tap really was (for the quiet measurement)
      for (const t of recent) {
        const p = t.pts.get(f.id);
        if (p) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      }
      // at least a 48px radius (a 96px circle) so fast, small ones are still fair for little fingers
      // catch assist (round 9 QA): a near miss snaps to the nearest firefly,
      // so a child never fails a level because of tap precision
      if (d <= Math.max(reach, cfg.r + 44) && d < bestDist) { best = f; bestDist = d; bestLive = live; }
    }
    if (best) {
      const now = performance.now();
      // measured from where the firefly really is, so the help never hides a wobbly tap
      metricsRef.current.tapOffsets.push(Math.min(1, bestLive / cfg.r));
      metricsRef.current.catchMs.push(now - lastCatchRef.current);
      lastCatchRef.current = now;
      consecMissRef.current = 0;
      const caught = best;
      setFireflies(prev => prev.map(f => (f.id === caught.id ? { ...f, caught: true } : f)));
      setTotalCaught(n => n + 1);
      keepSpot(fireflies.filter(f => f.caught).length + 1);
      sfx.catch();
      cheer(caught.x, caught.y);
    } else {
      metricsRef.current.misses += 1;
      roundMissesRef.current += 1;
      consecMissRef.current += 1;
      // the fireflies stop to listen for a moment, so the next tap lands
      freezeUntilRef.current = performance.now() + FREEZE_MS;
      if (cfg.jitter) slowRef.current = Math.min(slowRef.current, 0.6);
      if (consecMissRef.current === 2) {
        slowRef.current = 0.5;
        setPetMood('oops');
        friendHint(x, y);
      }
      if (consecMissRef.current >= 3) {
        setNoelLine("Try a soft tap right on the glow — we'll catch it together!");
        setNoelMood('thinking');
        consecMissRef.current = 0;
      }
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag || phase !== 'playing') return;
    const { x, y } = pointerPos(e);
    drag.path += Math.hypot(x - drag.lx, y - drag.ly);
    drag.lx = x; drag.ly = y;
    const { w, h } = sizeRef.current;
    const cx = Math.max(cfg.r, Math.min(w - cfg.r, x));
    const cy = Math.max(cfg.r, Math.min(h - cfg.r, y));
    drag.cx = cx; drag.cy = cy;
    const el = flyEls.current.get(drag.id);
    if (el) { el.style.transform = `translate(${cx - drag.sx}px, ${cy - drag.sy}px)`; }
    beadFromRef.current = { x: cx, y: cy };
    const lamp = lanternPos();
    const near = Math.hypot(cx - lamp.x, cy - lamp.y) <= tuning.zone;
    if (near !== nearLampRef.current) { nearLampRef.current = near; setNearLamp(near); }
    // the friend trots along underneath the sleepy firefly (a few times a
    // second is plenty; it walks there smoothly by itself)
    const now = performance.now();
    if (now - lastPetMoveRef.current > 300) {
      lastPetMoveRef.current = now;
      setPetPos({ x: besideKailia(clampPct((cx / w) * 100 + 9), kailiaXRef.current), y: 93 });
    }
  }

  function onPointerUp() {
    const drag = dragRef.current;
    if (!drag || phase !== 'playing') return;
    dragRef.current = null;
    setDraggingId(null);
    nearLampRef.current = false;
    setNearLamp(false);
    const found = fireflies.find(f => f.id === drag.id);
    if (!found) return;
    const fly = { ...found, x: drag.cx, y: drag.cy };
    // save where it was let go, and clear the on-screen nudge
    const el = flyEls.current.get(drag.id);
    if (el) el.style.transform = '';
    setFireflies(prev => prev.map(f => (f.id === drag.id ? { ...f, x: fly.x, y: fly.y } : f)));
    const { x: lx, y: ly } = lanternPos();
    const dropDist = Math.hypot(fly.x - lx, fly.y - ly);
    if (dropDist <= tuning.zone) {
      const straight = Math.hypot(lx - drag.sx, ly - drag.sy) || 1;
      metricsRef.current.dragRatios.push(Math.min(1, straight / Math.max(straight, drag.path)));
      metricsRef.current.dropOffsets.push(Math.min(1, dropDist / tuning.zone));
      setFireflies(prev => prev.map(f => (f.id === drag.id ? { ...f, caught: true } : f)));
      setTotalCaught(n => n + 1);
      keepSpot(fireflies.filter(f => f.caught).length + 1);
      setCarried(n => n + 1);
      sfx.home();
      cheer(fly.x, fly.y);
    } else {
      setNoelLine('Almost! Carry it all the way to the lamp!');
      setNoelMood('thinking');
      setPetMood('oops');
    }
  }

  const glow = totalCaught / totalNeeded; // 0 → 1 as the lantern fills
  const { x: lanternX, y: lanternY } = lanternPos();

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <main className="min-h-screen pb-6 relative overflow-hidden" style={{ background: 'linear-gradient(180deg, #04100a 0%, #07271a 55%, #0a3323 100%)', isolation: 'isolate' }}>
      <GameBackdrop mode="play" />
      <div data-play-col className="max-w-md mx-auto px-3">

        {/* Header */}
        <div className="flex items-center justify-between pt-4 pb-2 px-1">
          <Link href="/play" className="kp-back text-sm font-bold text-emerald-300">← Map</Link>
          <h1 className="text-xl font-extrabold text-white drop-shadow">
            Firefly Catch <span className="text-xs font-bold text-yellow-300 align-middle ml-1 px-2 py-0.5 rounded-full" style={{ background: 'rgba(253,224,71,0.15)', border: '1px solid rgba(253,224,71,0.4)' }}>Lv {level}</span>
          </h1>
          <span className="flex flex-none justify-end items-center gap-1 w-16" aria-label={phase !== 'intro' ? `Part ${roundIdx + 1} of ${ROUNDS.length}` : undefined}>
            {Array.from({ length: ROUNDS.length }).map((_, i) => (
              <span key={i} className="inline-block flex-none w-2.5 h-2.5 rounded-full" style={{ background: '#FDE047', boxShadow: '0 0 8px #FDE047', opacity: i <= roundIdx && phase !== 'intro' ? 1 : 0.25 }} />
            ))}
          </span>
        </div>

        {/* ── Intro ── */}
        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Firefly Catch"
              theme={{ bg: 'radial-gradient(130% 85% at 50% 0%, #0f766e 0%, #065f46 50%, #022c22 100%)', accent: '#34D399', accent2: '#059669' }}
              pet={pet}
              story={<><p>
                Oh no — <strong>Kailia&apos;s lantern went dark</strong> on the forest trail!
              </p>
              <p>
                I know the <strong>fireflies</strong> can light it again! Catch them with your finger, gently!
              </p></>}
              extras={<div className="flex flex-col items-center gap-2">
                <Lantern glow={0} size={58} />
                {/* round 10 QA: say the REAL number for the whole level, part by part */}
                <p data-total-goal={totalNeeded} className="text-white font-extrabold text-lg leading-snug drop-shadow">
                  Catch <span className="text-yellow-300">{totalNeeded} fireflies</span> to light the lantern!
                </p>
                <div className="flex flex-wrap justify-center gap-1.5" aria-label={`${ROUNDS.length} parts: ${ROUNDS.map(r => r.count).join(', ')}`}>
                  {ROUNDS.map((r, i) => (
                    <span key={i} data-part-goal={r.count} className="px-2.5 py-0.5 rounded-full text-sm font-extrabold"
                      style={{ background: 'rgba(253,224,71,0.16)', border: '1.5px solid rgba(253,224,71,0.55)', color: '#FEF9C3' }}>
                      Part {i + 1}: {r.count}
                    </span>
                  ))}
                </div>
              </div>}
              levels={<LevelPath gameId="firefly-catch" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={savedPart != null && (savedPart > 0 || savedCaught > 0) ? <>Keep going: Part {savedPart + 1}!</> : <>Catch fireflies!</>}
              onStart={startGame}
              footer={<SkillIntro gameId="firefly-catch" />}
            />
          </div>
        )}

        {/* ── Game area ── */}
        {phase !== 'intro' && (
          <>
            <div className="text-center mb-2">
              {/* Round 9 QA: the count is per part, so say which part it is */}
              <span data-part-label className="px-4 py-1 rounded-full text-xs font-extrabold text-emerald-200"
                style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(110,231,183,0.3)' }}>
                Part {roundIdx + 1} of {ROUNDS.length}: {cfg.label}
              </span>
              {/* round 10 QA: the whole level's count, so the number matches the intro */}
              <div data-total-count={`${totalCaught}/${totalNeeded}`} className="mt-1.5 text-sm font-extrabold text-yellow-100">
                <span className="tabular-nums">{totalCaught} of {totalNeeded}</span> fireflies home
              </div>
              {/* Caught so far: one little glow per firefly, lit as each is caught */}
              <div data-part-count={`${fireflies.filter(f => f.caught).length}/${fireflies.length}`} className="flex justify-center items-center gap-1.5 mt-2" aria-label={`${fireflies.filter(f => f.caught).length} of ${fireflies.length} caught in this part`}>
                {fireflies.map(f => (
                  <span key={f.id} className={`inline-block w-3.5 h-3.5 rounded-full transition-all ${f.caught ? 'pop' : ''}`}
                    style={f.caught
                      ? { background: '#FDE047', boxShadow: '0 0 10px #FDE047' }
                      : { background: 'transparent', border: '2px solid rgba(253,224,71,0.45)' }} />
                ))}
              </div>
            </div>

            <div ref={areaRef} data-play-field data-mode={cfg.mode}
              onPointerDown={onPointerDown} onPointerMove={onPointerMove}
              onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
              className="relative w-full rounded-[28px] overflow-hidden select-none"
              style={{ aspectRatio: '3 / 4', touchAction: 'none', cursor: 'pointer',
                boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.3), 0 10px 0 rgba(0,0,0,0.25)' }}>

              <NightForest glow={glow} painting="/art/bg/firefly-pine-glade.webp" />

              {/* the carry round: a glowing ring around the lamp, the size of
                  the drop zone for this child's age (TIER_TUNING zone), with a
                  soft ripple going out and light beads flowing into it */}
              {cfg.mode === 'drag' && phase === 'playing' && (
                <div data-lamp-ring={tuning.zone * 2} className="absolute" style={{ left: lanternX, top: lanternY, width: 0, height: 0, pointerEvents: 'none', zIndex: 3 }}>
                  <span className="absolute rounded-full" style={{ left: 0, top: 0, width: tuning.zone * 2 + 16, height: tuning.zone * 2 + 16, transform: 'translate(-50%, -50%)',
                    background: nearLamp
                      ? 'radial-gradient(circle, rgba(168,245,227,0.3) 0%, rgba(253,224,71,0.26) 70%, rgba(253,224,71,0) 100%)'
                      : 'radial-gradient(circle, rgba(254,240,138,0.22) 0%, rgba(253,224,71,0.1) 70%, rgba(253,224,71,0) 100%)',
                    transition: 'background 0.3s' }} />
                  <span className="absolute rounded-full lamp-ripple" style={{ left: 0, top: 0, width: tuning.zone * 2, height: tuning.zone * 2, transform: 'translate(-50%, -50%)',
                    border: `2.4px solid ${nearLamp ? '#A8F5E3' : '#FEF08A'}` }} />
                  <span className={`absolute rounded-full lamp-ring${draggingId !== null ? ' near' : ''}`} style={{ left: 0, top: 0, width: tuning.zone * 2, height: tuning.zone * 2, transform: 'translate(-50%, -50%)',
                    border: `${draggingId !== null ? 3.5 : 3}px dashed ${nearLamp ? '#A8F5E3' : 'rgba(253,224,71,0.85)'}`,
                    boxShadow: '0 0 14px rgba(253,224,71,0.35), inset 0 0 14px rgba(253,224,71,0.2)' }}>
                    {[0, 90, 180, 270].map(a => (
                      <span key={a} className="absolute rounded-full" style={{ left: '50%', top: '50%', width: 6, height: 6, background: '#FFFFFF', opacity: 0.85,
                        transform: `translate(-50%, -50%) rotate(${a}deg) translateY(${-tuning.zone}px)` }} />
                    ))}
                  </span>
                </div>
              )}
              {cfg.mode === 'drag' && phase === 'playing' && (
                <LightBeads from={beadFromRef} to={{ x: lanternX, y: lanternY - tuning.zone + 4 }} active={draggingId !== null} />
              )}

              {/* the lantern: fills with light as fireflies arrive */}
              <div data-lantern className="absolute" style={{ left: lanternX, top: lanternY, transform: 'translate(-50%, -50%)', pointerEvents: 'none', zIndex: 4 }}>
                <Lantern glow={glow} size={64} gulp={gulp} />
              </div>

              {/* the story's friend, waiting at the edge of the glade for the light */}
              <StoryGuest who={cfg.who} x={86} y={78} size={58} glow={glow} cheer={phase === 'roundDone'} say={totalCaught} />

              {/* how to carry: a ghost firefly glides from a sleepy one to the lamp, with a label */}
              {cfg.mode === 'drag' && phase === 'playing' && carried === 0 && draggingId === null && (() => {
                const first = fireflies.find(f => !f.caught);
                if (!first) return null;
                return (
                  <>
                    <div className="absolute ff-guide" style={{ left: first.x - 16, top: first.y - 16, width: 32, height: 32, pointerEvents: 'none', zIndex: 9, opacity: 0.8,
                      ['--fx' as string]: `${lanternX - first.x}px`, ['--fy' as string]: `${lanternY - 30 - first.y}px` } as React.CSSProperties}>
                      <GlowBug size={32} seed={3} lit={1} />
                    </div>
                  </>
                );
              })()}
              {cfg.mode === 'drag' && phase === 'playing' && (carried === 0 || draggingId !== null) && (
                <div data-lamp-label={nearLamp ? 'drop' : 'bring'} className="absolute font-extrabold text-sm rounded-full px-3 py-1 bounce-in" style={{ left: lanternX, top: lanternY - Math.max(74, tuning.zone + 10), transform: 'translate(-50%, -100%)',
                  background: nearLamp ? '#D5FBF1' : '#FEF3C7', color: nearLamp ? '#0F5A4C' : '#78350F', border: '2px solid #3b2416', whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 12 }}>
                  {nearLamp ? 'Drop in light!' : 'Bring it to the lamp!'}
                </div>
              )}

              {/* Kailia and the friend, in the glade */}
              <KailiaActor x={kailiaPos.x} y={kailiaPos.y} h={84} hop={kailiaHop} />
              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={petPos.x} y={petPos.y} h={62}
                  mood={petMood} moodKey={petMoodKey} moveMs={petMood === 'fly' ? 700 : 1100}
                  onTap={tickle} z={7} tapLabel={`Ask ${pet.name} for a hint`} />
              </div>

              {/* fireflies */}
              {fireflies.filter(f => !f.caught).map((f, i) => {
                // drawn a little smaller than the (forgiving) tap area, and never giant
                const size = Math.min(64, cfg.r * 1.7);
                const dragging = draggingId === f.id;
                return (
                  <div key={f.id} data-firefly className="absolute"
                    ref={el => { if (el) flyEls.current.set(f.id, el); else flyEls.current.delete(f.id); }}
                    style={{ left: f.x - size / 2, top: f.y - size / 2, width: size, height: size, pointerEvents: 'none', zIndex: 10, willChange: cfg.mode === 'drag' ? 'transform' : undefined }}>
                    {hintId === f.id && (
                      <span className="absolute inset-[-10%] rounded-full hint-glow" style={{ border: '3px solid rgba(255,255,255,0.85)' }} />
                    )}
                    <GlowBug size={size} seed={f.id % 17 + i}
                      angle={cfg.mode === 'drag' ? 0 : Math.atan2(f.vy, f.vx) * 180 / Math.PI}
                      sleepy={cfg.mode === 'drag' && !dragging} lit={dragging ? 1 : 0} />
                  </div>
                );
              })}

              {/* caught fireflies zooming home into the lantern */}
              {homing.map(b => (
                <HomingBug key={b.id} from={{ x: b.x, y: b.y }} to={{ x: lanternX, y: lanternY - 18 }} onHome={noop} />
              ))}

              {burstLayer}

              {/* round interstitial */}
              {phase === 'roundDone' && roundIdx + 1 < ROUNDS.length && (
                <div className="absolute inset-0 flex items-center justify-center" style={{ background: 'rgba(8,12,40,0.35)', zIndex: 40 }}>
                  <div className="text-center bounce-in">
                    {cfg.who
                      ? <span className="inline-block kp-hop"><CheeringCritter who={cfg.who} size={96} /></span>
                      : <PandaSprite size={90} expression="celebrating" />}
                    <p className="text-xl font-extrabold text-white drop-shadow mt-1">{praise}</p>
                    {/* Muse round 7: after the first 6 a reviewer thought the level had
                        silently restarted. Say plainly it is one part of the level. */}
                    <p data-round-done className="text-lg font-extrabold text-yellow-200 drop-shadow mt-1">
                      Part {roundIdx + 1} of {ROUNDS.length} done! {ROUNDS.length - roundIdx - 1 === 1 ? 'One more to go!' : `${ROUNDS.length - roundIdx - 1} more to go!`}
                    </p>
                    <div className="flex justify-center gap-2 mt-2" aria-hidden="true">
                      {ROUNDS.map((_, i) => (
                        <span key={i} className="inline-block w-4 h-4 rounded-full"
                          style={i <= roundIdx ? { background: '#FDE047', boxShadow: '0 0 10px #FDE047' } : { border: '2px solid #FDE68A' }} />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Noel's guide bar */}
            <div className="flex items-center gap-3 mt-3 rounded-2xl p-2.5"
              style={{ background: 'rgba(255,255,255,0.08)', border: '1.5px solid rgba(255,255,255,0.15)' }}>
              <PandaSprite size={46} expression={noelMood} style={{ flexShrink: 0 }} />
              <div data-read-aloud className="rounded-2xl px-3 py-2 text-lg font-bold text-gray-900 bg-white relative">
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0"
                  style={{ borderTop: '7px solid transparent', borderBottom: '7px solid transparent', borderRight: '9px solid white' }} />
                {noelLine}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Finale ── */}
      {phase === 'done' && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <GameFinish
            title={`Level ${level} complete!`}
            theme={{ bg: 'linear-gradient(135deg, #065f46, #0f766e)', accent: '#34D399', accent2: '#059669' }}
            pet={pet}
            trophy={<span className="inline-block"><Lantern glow={1} size={96} /></span>}
            message={<>Every firefly made it home. {pet.name} is doing a happy dance!</>}
            earned={awarded}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('firefly-catch', level)); setPhase('intro'); }}>{nextLabel('firefly-catch', level)} <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}

// ── Kailia's lantern ──
// A drawn paper-and-brass lantern (64×83 in the game) that swings a little
// on its handle and glows brighter with every firefly. When one lands it
// does an elastic gulp (squash, stretch up, settle), and the fireflies
// already home bob about inside the glass: none at the start, then more and
// more until it is full (Neon's art pack, 2026-12-10: five glow stages,
// empty → warm → bright → radiant → dazzling).
const INSIDE_SPOTS = [
  [30, 46, 4], [24, 38, 3], [36, 52, 5], [27, 54, 3.5], [34, 36, 4.5],
  [22, 47, 3], [38, 43, 4], [30, 30, 3], [26, 31, 4.5],
] as const;
function lanternBugs(glow: number) {
  return Math.min(INSIDE_SPOTS.length, Math.round(Math.max(0, Math.min(1, glow)) * INSIDE_SPOTS.length));
}
function Lantern({ glow, size, gulp = 0 }: { glow: number; size: number; gulp?: number }) {
  const sk = '#3b2416';
  const g = Math.max(0, Math.min(1, glow));
  const bugs = lanternBugs(g);
  const id = useId().replace(/:/g, '');
  return (
    <div data-lantern-glow={g.toFixed(2)} data-lantern-bugs={bugs} style={{ width: size, height: size * 1.3 }}>
      <div className={gulp ? (gulp % 2 ? 'lantern-gulp' : 'lantern-gulp2') : undefined} style={{ width: size, height: size * 1.3 }}>
        <svg viewBox="0 0 60 78" width={size} height={size * 1.3} className="lantern-swing" aria-hidden="true" style={{ overflow: 'visible' }}>
          <defs>
            <radialGradient id={`lantern-halo-${id}`}>
              <stop offset="0" stopColor="#FFFDD7" stopOpacity="0.95" />
              <stop offset="0.48" stopColor="#FDE047" stopOpacity="0.5" />
              <stop offset="1" stopColor="#FACC15" stopOpacity="0" />
            </radialGradient>
            <clipPath id={`lantern-glass-${id}`}><path d="M16 21 H44 L47 60 H13z" /></clipPath>
          </defs>
          <circle cx="30" cy="44" r={20 + g * 32} fill={`url(#lantern-halo-${id})`} opacity={0.14 + g * 0.8} style={{ transition: 'all 0.6s' }} />
          <g filter="url(#kp-brush)">
            <path d="M18 14 Q30 -2 42 14" stroke={sk} strokeWidth="3" fill="none" strokeLinecap="round" />
            <rect x="14" y="13" width="32" height="8" rx="3" fill="#C9822F" stroke={sk} strokeWidth="2.4" />
            <path d="M16 21 H44 L47 60 H13z" fill={`rgb(${Math.round(205 + g * 50)}, ${Math.round(165 + g * 75)}, ${Math.round(115 + g * 40)})`} stroke={sk} strokeWidth="2.6" strokeLinejoin="round" style={{ transition: 'fill 0.6s' }} />
          </g>
          {/* the warm core grows with each stage */}
          <ellipse cx="30" cy={48 - g * 6} rx={4 + g * 9} ry={6 + g * 11} fill="#FFFBE0" opacity={0.2 + g * 0.75} className="gb-pulse" style={{ transition: 'all 0.6s' }} />
          {/* the fireflies already home, bobbing about in the glass */}
          <g clipPath={`url(#lantern-glass-${id})`}>
            {INSIDE_SPOTS.slice(0, bugs).map(([x, y, bx], i) => (
              <g key={i} data-lantern-bug className="lantern-bug" style={{ ['--bx' as string]: `${bx}px`, animationDelay: `${-i * 0.37}s`, animationDuration: `${2.1 + i * 0.22}s` } as React.CSSProperties}>
                <circle cx={x} cy={y} r="4.4" fill="#FEF08A" opacity={0.5 + g * 0.35} />
                <circle cx={x} cy={y} r="1.9" fill="#FFFFFF" />
              </g>
            ))}
          </g>
          <g filter="url(#kp-brush)">
            <path d="M23 22 L21 59 M37 22 L39 59" stroke={sk} strokeWidth="1.6" opacity="0.6" />
            <rect x="11" y="59" width="38" height="8" rx="3" fill="#C9822F" stroke={sk} strokeWidth="2.4" />
            <path d="M22 26 Q19 40 21 54" stroke="#FFFFFF" strokeWidth="2" opacity="0.5" fill="none" strokeLinecap="round" />
          </g>
          {/* radiant and dazzling stages: little star glints around it */}
          {g >= 0.72 && (
            <g data-lantern-glints opacity={g >= 0.95 ? 0.95 : 0.65}>
              <circle cx="6" cy="34" r="1.8" fill="#FEF08A" /><circle cx="55" cy="44" r="2" fill="#FFFFFF" /><circle cx="51" cy="18" r="1.6" fill="#FEF08A" />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

// the part's friend in the "Part done!" card says its happy line as it appears
function CheeringCritter({ who, size }: { who: SpeciesKey; size: number }) {
  const [say, setSay] = useState(0);
  useEffect(() => { const t = setTimeout(() => setSay(1), 150); return () => clearTimeout(t); }, []);
  return <CritterSprite species={who} size={size} say={say} />;
}

// ── A caught firefly flying home ──
// It swoops up in a smooth curve and dives into the lantern (a curved
// path, not a straight line), shrinking as it goes in. Calm mode flies a
// little slower; Reduce motion just fades it into the lamp.
const HOME_MS = 900;
function HomingBug({ from, to, onHome }: { from: { x: number; y: number }; to: { x: number; y: number }; onHome: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(onHome);
  useEffect(() => { done.current = onHome; }, [onHome]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const still = root.dataset.reducedMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = root.dataset.calm === 'true' ? HOME_MS * 1.4 : HOME_MS;
    // a curve that rises above both ends, bowing toward the middle
    const cx = (from.x + to.x) / 2 + (from.x < to.x ? -40 : 40);
    const cy = Math.min(from.y, to.y) - 70;
    const frames: Keyframe[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, u = 1 - t;
      const x = u * u * from.x + 2 * u * t * cx + t * t * to.x;
      const y = u * u * from.y + 2 * u * t * cy + t * t * to.y;
      const tilt = Math.atan2(2 * u * (cy - from.y) + 2 * t * (to.y - cy), 2 * u * (cx - from.x) + 2 * t * (to.x - cx)) * 180 / Math.PI;
      frames.push({ transform: `translate(${x}px, ${y}px) rotate(${tilt * 0.35}deg) scale(${1 - t * 0.7})`, opacity: t > 0.88 ? (1 - t) / 0.12 : 1, offset: t });
    }
    const anim = still
      ? el.animate([{ transform: `translate(${to.x}px, ${to.y}px) scale(0.6)`, opacity: 1 }, { transform: `translate(${to.x}px, ${to.y}px) scale(0.3)`, opacity: 0 }], { duration: ms, fill: 'forwards' })
      : el.animate(frames, { duration: ms, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' });
    anim.onfinish = () => done.current();
    return () => anim.cancel();
  }, [from.x, from.y, to.x, to.y]);
  return (
    <div ref={ref} data-homing className="absolute" style={{ left: -20, top: -20, width: 40, height: 40, pointerEvents: 'none', zIndex: 11, transform: `translate(${from.x}px, ${from.y}px)` }}>
      <GlowBug size={40} seed={7} lit={1} happy />
    </div>
  );
}

// ── The carry round's light path ──
// Golden light beads flow along a curve from the sleepy firefly (or the one
// being carried) down into the lamp, with a little arrow bobbing above the
// ring. The start point is read from a ref each frame, so a firefly being
// dragged is followed without re-rendering the page.
function LightBeads({ from, to, active }: { from: React.RefObject<{ x: number; y: number } | null>; to: { x: number; y: number }; active: boolean }) {
  const pathRef = useRef<SVGPathElement>(null);
  const beadRefs = useRef<(SVGCircleElement | null)[]>([]);
  const arrowRef = useRef<SVGPathElement>(null);
  useEffect(() => {
    const root = document.documentElement;
    const still = root.dataset.reducedMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const speed = root.dataset.calm === 'true' ? 0.34 : 0.65;
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const s = from.current;
      const path = pathRef.current;
      if (s && path) {
        const sx = s.x, sy = s.y + 12, ex = to.x, ey = to.y;
        const cx = (sx + ex) / 2 + (sx < ex ? -18 : 18), cy = (sy + ey) / 2 - 8;
        path.setAttribute('d', `M${sx} ${sy} Q${cx} ${cy} ${ex} ${ey}`);
        path.style.visibility = 'visible';
        const tSec = still ? 0 : (now - t0) / 1000;
        beadRefs.current.forEach((b, i) => {
          if (!b) return;
          const p = (tSec * speed + i / beadRefs.current.length) % 1, u = 1 - p;
          b.setAttribute('cx', String(u * u * sx + 2 * u * p * cx + p * p * ex));
          b.setAttribute('cy', String(u * u * sy + 2 * u * p * cy + p * p * ey));
          const fade = Math.sin(p * Math.PI);
          b.setAttribute('opacity', String(fade * (active ? 0.92 : 0.78)));
          b.setAttribute('r', String((active ? 3.8 : 3.2) * (0.65 + fade * 0.45)));
          b.style.visibility = 'visible';
        });
        if (arrowRef.current) {
          const bob = still ? 0 : Math.sin(tSec * 4.6) * 4;
          arrowRef.current.setAttribute('d', `M${ex - 8} ${ey - 12 + bob} L${ex} ${ey - 5 + bob} L${ex + 8} ${ey - 12 + bob}`);
        }
      } else if (path) {
        path.style.visibility = 'hidden';
        beadRefs.current.forEach(b => { if (b) b.style.visibility = 'hidden'; });
      }
      if (!still) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // with Reduce motion the beads stand still, but still follow a carried firefly
    const iv = still ? window.setInterval(() => frame(performance.now()), 120) : 0;
    return () => { cancelAnimationFrame(raf); window.clearInterval(iv); };
  }, [from, to.x, to.y, active]);
  return (
    <svg data-light-beads className="absolute inset-0 pointer-events-none" width="100%" height="100%" style={{ zIndex: 5, overflow: 'visible' }} aria-hidden="true">
      <path ref={pathRef} fill="none" stroke={`rgba(254,240,138,${active ? 0.58 : 0.4})`} strokeWidth={active ? 2.6 : 2} strokeDasharray="4 9" strokeLinecap="round" style={{ visibility: 'hidden' }} />
      {[0, 1, 2, 3, 4].map(i => (
        <circle key={i} ref={el => { beadRefs.current[i] = el; }} r="3" fill="#FEF08A" style={{ visibility: 'hidden' }} />
      ))}
      <path ref={arrowRef} fill="none" stroke="#FEF08A" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
    </svg>
  );
}
