'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import LiveCharacter from '@/components/characters/LiveCharacter';
import { CHARACTER_IMAGES, characterArt } from '@/components/characters/characters.config';
import { NoelRollView } from '@/components/characters/RollingNoel';
import SkillIntro from '@/components/SkillIntro';
import { setTapToStartHowTo } from '@/components/TapToStart';
import { GameBackdrop, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import LevelPath from '@/components/LevelPath';
import GlowBug from '@/components/games/GlowBug';
import { usePlayPet } from '@/components/games/playPet';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import { Cloud } from '@/components/scenery/Scenery';
import { tones } from '@/components/friends/voice';
import { buzzGood } from '@/lib/haptics';
import { levelStories } from '@/lib/variety';
import { logQuestMetric } from '@/lib/metrics';
import { roundEase } from '@/lib/ageBands';
import { testHook } from '@/lib/testHooks';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { noelBowlingPlan } from '@/lib/gameCurves';
import { type RollPose } from '@/lib/noelRoll';
import {
  BALL, FIELD, LANE, PIN_H, PIN_W, R, SLIDE, START, STAR, STOP_X, STREAK_AT,
  aimAtPins, aimFor, assistAim, ballAt, ballHits, makePins, nearMiss, pinHits, rollLength, speedAt,
} from '@/lib/noelBowling';
import { awardStarlight, recordGameLevel, levelAfter, nextLabel } from '@/lib/rewards';

// ─── Noel's Bowling (Firefly Forest) ──────────────────────────────────────────
// Kelvin 2026-12-10 ("Animation build for Noel Bowling"): Noel curls into his
// panda ball and the child flicks him down a lantern-lit lane at the pins.
// Every animation follows Kelvin's spec (timings and easing below, marked
// "spec"). Points are STARLIGHT, never a score (Kelvin's pick, 2026-12-10):
// +1 ✨ a pin, Strike! +10 ✨, Jackpot +10 ✨ (the golden pin), Streak 3 +3 ✨;
// the Cleared card banks exactly the starlight it shows.
// Skill: aiming a controlled drag-and-release at a target (visual-motor
// planning). Measured quietly: pins per roll, how far each aim was from the
// pins, strikes. Rules: lib/noelBowling.ts; level curve: noelBowlingPlan.
// A 0-pin roll is never a fail: Noel smiles, "Let's try again together!".

type Phase = 'intro' | 'play' | 'clear';
type Mode = 'stand' | 'curl' | 'aim' | 'squash' | 'roll' | 'uncurl' | 'wave' | 'rest' | 'curlback' | 'return' | 'land';
type PinFx = { kind: 'wobble' | 'fall'; t0: number; dx: number; dy: number; burst?: boolean };
type PopKind = 'pin' | 'strike' | 'jackpot' | 'streak';
/** a starlight popup: where it wants to be (field units), when it came, and where the layout put it (px) */
type Pop = { id: number; kind: PopKind; text: string; ux: number; uy: number; at: number; w: number; h: number; lift: number; px: number; py: number; dx: number };
type React_ = 'idle' | 'cheer' | 'dance';

const STORIES = [
  'The fireflies lit up the lane for us!',
  'The lanterns are glowing. Time to bowl!',
  'Moonlight bowling! Let\'s knock down the pins!',
  'The forest set up the pins just for us!',
  'Look how the lanterns sparkle on the lane!',
  'A golden pin is hiding in there. Can we find it?',
];
const AIM_LINE = 'Drag to aim, then let go to roll me!';
const LINES = {
  strike: 'STRIKE! Wheee, they all fell down!',
  jackpot: 'Jackpot! The golden pin!',
  zero: "Ooh, so close! Let's try again together!",
  again: "Let's knock down the rest!",
  frame: 'New pins! Here we go!',
  streak: "Three in a row! You're on a roll!",
  good: 'Bonk bonk! Great rolling!',
};

// ── sounds: gentle only (spec) ──
const sfx = {
  // a soft boing, pitch rising with the roll's speed
  boing: (speed: number) => { const f = 220 + (speed - 230) * 0.9; tones([{ f, t: 0, d: 0.09 }, { f: f * 1.5, t: 0.07, d: 0.14 }], 'triangle'); },
  pin: (n: number) => tones([{ f: 660 * Math.pow(1.06, Math.min(12, n)), t: 0, d: 0.12 }]),
  strike: () => { buzzGood(); tones([523, 659, 784, 1047, 1319].map((f, i) => ({ f, t: i * 0.08, d: 0.22 }))); },
  jackpot: () => tones([{ f: 1319, t: 0, d: 0.3 }, { f: 1760, t: 0.1, d: 0.45 }, { f: 2093, t: 0.22, d: 0.5 }], 'sine'),
  cheer: () => tones([{ f: 880, t: 0, d: 0.16 }, { f: 1175, t: 0.1, d: 0.2 }], 'sine'),
  land: () => tones([{ f: 300, t: 0, d: 0.06 }], 'sine'),
};

// easing (spec names)
const easeIn = (q: number) => q * q;
const easeOut = (q: number) => 1 - (1 - q) * (1 - q);
const easeOutBack = (q: number) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(q - 1, 3) + c * Math.pow(q - 1, 2); };
const clamp01 = (q: number) => Math.max(0, Math.min(1, q));

// how long each step of Noel's turn takes, seconds (spec where given)
const T = { squash: 0.15, tuck: 0.06, pop: 0.12, flick: 0.1, uncurl: 0.2, wave: 0.5, rest: 0.45, curlback: 0.22, ret: 0.75, land: 0.2 };
const CURL_ALL = T.squash + T.tuck + T.pop;
// the three lights on the lane (x, field units) that glow as the ball rolls past
const MARKS = [120, 200, 270];
const MARK_Y = LANE.top + 38;
const TRAIL = 0.3; // the ball's soft trail fades over 300 ms
const CLEAR_FADE = 0.2; // fallen pins fade out over 200 ms before new ones drop in
const DROP_GAP = 0.06, DROP_FALL = 0.42; // new pins drop in one at a time, 60 ms apart
const dropTime = (n: number) => (n - 1) * DROP_GAP + DROP_FALL;
// the big words (Jackpot, Strike, Streak) sit centred above the lane
const BIG_X = (LANE.x0 + LANE.x1) / 2, BIG_Y = LANE.top - 30; // low enough that Jackpot, stacked above, clears the starlight box
const POP_LIFE = 0.7, POP_RISE = 48, POP_GAP = 12;
const POP_FONT: Record<PopKind, number> = { pin: 18, jackpot: 26, strike: 30, streak: 22 };

interface Sim {
  t: number; mode: Mode; modeT: number;
  aim: number; dragFrom: { x: number; y: number } | null; drag: number; held: boolean; release: boolean;
  s: number; len: number; a: number; endX: number; endY: number;
  standing: Set<number>; fx: Map<number, PinFx>; knocked: number; rollPins: number[];
  frame: number; roll: number; streak: number; total: number;
  slowUntil: number; shakeAt: number; glowAt: number; ringAt: number; ringPin: number; confettiAt: number;
  pops: Pop[]; trail: { x: number; y: number; t: number }[]; markAt: number[];
  dropAt: number; clearAt: number; goal: number; real: number;
  kailia: React_; kailiaAt: number; face: 'happy' | 'rolling' | 'closed' | 'encourage';
  counterFrom: number; counterAt: number;
  pace: number;
}
type View = Omit<Sim, 'standing' | 'fx' | 'dragFrom'> & { standing: Set<number>; fx: Map<number, PinFx> };

export default function NoelBowlingPage() {
  const fit = useGameFit('noel-bowling');
  const tier = fit.tier;
  const [phase, setPhase] = useState<Phase>('intro');
  const [level, setLevel] = useState(1);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('noel-bowling', fit.startLevel)); }, [fit.startLevel]);
  const plan = useMemo(() => noelBowlingPlan(level, tier), [level, tier]);
  const pins = useMemo(() => makePins(plan, level), [plan, level]);
  const story = useMemo(() => levelStories(STORIES, 'noel-bowling', level, 1)[0], [level]);

  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const { layer: burstLayer, fire } = useBursts();
  const [noelLine, setNoelLine] = useState('');
  const [confetti, setConfetti] = useState(0); // bump to rain a new burst
  const [earned, setEarned] = useState(0);
  const events = useRef<string[]>([]);
  const note = useCallback((e: string) => { events.current.push(e); }, []);

  const fresh = (): Sim => ({
    t: 0, mode: 'land', modeT: T.land, aim: 0, dragFrom: null, drag: 0, held: false, release: false,
    s: 0, len: 1, a: 0, endX: STOP_X, endY: START.y,
    standing: new Set(pins.map(p => p.id)), fx: new Map(), knocked: 0, rollPins: [],
    frame: 1, roll: 1, streak: 0, total: 0,
    slowUntil: -1, shakeAt: -9, glowAt: -9, ringAt: -9, ringPin: -1, confettiAt: -9,
    pops: [], trail: [], markAt: MARKS.map(() => -9),
    // the first pins drop in while Noel lands at the start
    dropAt: 0, clearAt: -1, goal: 0, real: 0,
    kailia: 'idle', kailiaAt: -9, face: 'happy', counterFrom: 0, counterAt: -9, pace: 1,
  });
  const sim = useRef<Sim>(fresh());
  const metrics = useRef({ rolls: 0, pins: 0, strikes: 0, jackpots: 0, zero: 0, aimOff: [] as number[], startedAt: 0 });
  const snap = (m: Sim): View => ({ ...m, standing: new Set(m.standing), fx: new Map(m.fx), pops: m.pops.map(p => ({ ...p })), trail: [...m.trail], markAt: [...m.markAt] });
  const [view, setView] = useState<View>(() => snap(fresh()));
  const phaseRef = useRef<Phase>('intro');
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  // the start screen shows the how-to card above the start button (Kelvin 2026-12-10, item 2)
  useEffect(() => {
    setTapToStartHowTo(<>I curl up into a ball and roll down the lane! <strong>Drag to aim</strong>, then let go to roll me at the pins. Find the <strong style={{ color: '#B45309' }}>golden pin</strong> for a Jackpot!</>);
    return () => setTapToStartHowTo(null);
  }, []);

  // field size: draw in 400 × 400 units, scaled to the field
  const fieldRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(el.clientWidth / FIELD));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  // starlight popups live in the game loop, so the loop can lay them out
  // every frame and no two ever overlap (Kelvin 2026-12-10, item 1)
  const popupId = useRef(1);
  const popup = useCallback((kind: PopKind, text: string, ux: number, uy: number) => {
    const m = sim.current;
    m.pops.push({ id: popupId.current++, kind, text, ux, uy, at: m.real, w: 0, h: 0, lift: 0, px: 0, py: 0, dx: 0 });
    note(`popup:${kind}`);
  }, [note]);

  function startGame() {
    sim.current = fresh();
    sim.current.standing = new Set(pins.map(p => p.id));
    metrics.current = { rolls: 0, pins: 0, strikes: 0, jackpots: 0, zero: 0, aimOff: [], startedAt: Date.now() };
    events.current = [];
    setNoelLine(`${story} ${AIM_LINE}`);
    setPetMood('idle');
    setView(snap(sim.current));
    setPhase('play');
  }

  // ── the finger: press to curl up and aim, drag to lean the arrow, let go to roll ──
  const toField = (e: { clientX: number; clientY: number }) => {
    const r = fieldRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * FIELD, y: ((e.clientY - r.top) / r.height) * FIELD };
  };
  const press = (e: React.PointerEvent) => {
    const m = sim.current;
    if (phaseRef.current !== 'play' || m.mode !== 'stand') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = toField(e);
    m.dragFrom = p; m.drag = 0; m.held = true; m.release = false;
    m.aim = p.x - START.x > 30 ? aimFor(p.x, p.y) : aimAtPins(pins, m.standing);
    m.mode = 'curl'; m.modeT = 0;
    note('curl');
  };
  const move = (e: React.PointerEvent) => {
    const m = sim.current;
    if (!m.held || !m.dragFrom) return;
    const p = toField(e);
    m.drag = Math.hypot(p.x - m.dragFrom.x, p.y - m.dragFrom.y);
    if (p.x - START.x > 30) m.aim = aimFor(p.x, p.y);
  };
  const release = () => {
    const m = sim.current;
    if (!m.held) return;
    m.held = false; m.release = true;
  };

  // ── the game loop ──
  useEffect(() => {
    if (phase !== 'play') return;
    let raf = 0;
    let last = performance.now();
    let real = 0;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tick = (now: number) => {
      const m = sim.current;
      const rdt = Math.min(0.05, (now - last) / 1000);
      last = now;
      real += rdt;
      // strike slow motion (spec: time scale 0.35 for 600 ms)
      const scale = real < m.slowUntil ? 0.35 : 1;
      const dt = rdt * scale * m.pace;
      m.t += dt; m.modeT += dt; m.real = real;
      const go = (mode: Mode) => { m.mode = mode; m.modeT = 0; };

      if (m.mode === 'curl' && m.modeT >= CURL_ALL) { go('aim'); note('arrow'); }
      if (m.mode === 'aim' && m.release) { go('squash'); note('squash'); }
      if (m.mode === 'squash' && m.modeT >= T.flick) {
        // launch
        m.a = assistAim(m.aim, pins, m.standing, plan.assist);
        m.len = rollLength(m.a); m.s = 0; m.knocked = 0; m.rollPins = [];
        metrics.current.rolls += 1;
        metrics.current.aimOff.push(Math.abs(m.aim - aimAtPins(pins, m.standing)));
        sfx.boing(plan.speed);
        m.face = 'rolling';
        go('roll'); note('roll');
      }
      if (m.mode === 'roll') {
        m.s += speedAt(plan, m.s, m.len) * dt;
        const b = ballAt(Math.min(m.s, m.len), m.a);
        const ux = Math.cos(m.a), uy = Math.sin(m.a);
        // a soft trail behind the ball (fades over 300 ms) and the lane's lights wake as it passes
        m.trail.push({ x: b.x, y: b.y - R, t: m.t });
        MARKS.forEach((mx, i) => { if (Math.abs(b.x - mx) < 12 && m.t - m.markAt[i] > 0.7) { m.markAt[i] = m.t; note('mark'); } });
        const fall = (h: { id: number; dx: number; dy: number }) => {
          if (!m.standing.has(h.id)) return;
          m.standing.delete(h.id);
          m.fx.set(h.id, { kind: 'fall', t0: m.t, dx: h.dx, dy: h.dy });
          m.knocked += 1; m.rollPins.push(h.id);
          note('fall');
        };
        for (const h of ballHits(b.x, b.y, ux, uy, pins, m.standing)) fall(h);
        // falling pins knock their neighbours as they slide
        for (const [id, f] of m.fx) {
          if (f.kind !== 'fall') continue;
          const p = pins[id];
          const q = clamp01((m.t - f.t0 - 0.12) / 0.4);
          if (q <= 0 || q >= 1) continue;
          for (const h of pinHits(p.x, p.y, f.dx, f.dy, pins, m.standing)) {
            const pp = pins[h.id];
            if (Math.hypot(pp.x - (p.x + f.dx * SLIDE * q), pp.y - (p.y + f.dy * SLIDE * q)) < 18) fall(h);
          }
        }
        // touched, not knocked: a wobble (spec: ±8°, still in 400 ms)
        for (const p of pins) {
          if (m.standing.has(p.id) && !m.fx.has(p.id) && nearMiss(b.x, b.y, p)) { m.fx.set(p.id, { kind: 'wobble', t0: m.t, dx: 0, dy: 0 }); note('wobble'); }
        }
        if (m.s >= m.len) { m.endX = b.x; m.endY = b.y; go('uncurl'); note('uncurl'); }
      }
      // pin falls: a star burst when it hits the lane; the golden pin's ring and glow
      for (const [id, f] of m.fx) {
        if (f.kind !== 'fall' || f.burst || m.t - f.t0 < 0.3) continue;
        f.burst = true;
        const p = pins[id];
        const x = p.x + f.dx * 8, y = p.y + f.dy * 8;
        fire((x / FIELD) * 100, ((y - 8) / FIELD) * 100, p.gold ? ['#FDE047', '#FBBF24', '#FFFFFF'] : ['#FFFFFF', '#FDE68A', '#BBF7D0'], p.gold ? 18 : 7, p.gold ? 70 : 28);
        note('burst');
        m.total += STAR.pin;
        metrics.current.pins += 1;
        sfx.pin(m.rollPins.indexOf(id));
        popup('pin', '+1 ✨', p.x + f.dx * 20, p.y - PIN_H - 6);
        if (p.gold) {
          m.total += STAR.jackpot; metrics.current.jackpots += 1;
          m.ringAt = m.t; m.ringPin = id; m.glowAt = m.t;
          sfx.jackpot();
          popup('jackpot', 'Jackpot! +10 ✨', BIG_X, BIG_Y);
          setNoelLine(LINES.jackpot);
          setPetMood('cheer');
          note('jackpot');
        }
        m.counterFrom = shownCount(m); m.counterAt = m.t;
        // every pin down on the first roll of a frame: a strike!
        if (m.roll === 1 && m.standing.size === 0 && [...m.fx.values()].every(g => g.kind !== 'fall' || g.burst)) {
          m.total += STAR.strike; metrics.current.strikes += 1;
          m.slowUntil = real + 0.6;
          if (!reduce) m.shakeAt = real;
          m.confettiAt = real;
          setConfetti(c => c + 1);
          m.kailia = 'dance'; m.kailiaAt = m.t; m.face = 'closed';
          sfx.strike();
          // a golden pin in this strike: its Jackpot shows with the Strike, right above it, even when the
          // last pin fell long after the golden one (slow phones run game time slower than real time)
          if (m.rollPins.some(id => pins[id].gold)) {
            m.pops = m.pops.filter(p => p.kind !== 'jackpot');
            popup('jackpot', 'Jackpot! +10 ✨', BIG_X, BIG_Y);
          }
          popup('strike', 'Strike! +10 ✨', BIG_X, BIG_Y);
          setNoelLine(LINES.strike);
          setPetMood('dance');
          note('strike');
          m.counterFrom = shownCount(m); m.counterAt = m.t;
        }
      }
      if (m.mode === 'uncurl' && m.modeT >= T.uncurl) {
        // the roll's result
        const all = m.standing.size === 0;
        m.streak = m.knocked > 0 ? m.streak + 1 : 0;
        if (m.knocked === 0) { m.face = 'encourage'; metrics.current.zero += 1; setNoelLine(LINES.zero); note('zero'); }
        else if (m.face !== 'closed') { m.face = 'happy'; if (!all) setNoelLine(m.roll === 1 ? LINES.again : LINES.good); }
        if (m.kailia !== 'dance') { m.kailia = 'cheer'; m.kailiaAt = m.t; sfx.cheer(); note('kailia-cheer'); }
        if (m.streak > 0 && m.streak % STREAK_AT === 0) {
          m.total += STAR.streak;
          popup('streak', `Streak ${m.streak}`, BIG_X, BIG_Y);
          if (m.face !== 'closed') setNoelLine(LINES.streak);
          m.counterFrom = shownCount(m); m.counterAt = m.t;
        }
        // nothing fell: Noel doesn't stand among the pins, he curls up and rolls straight back (Kelvin 2026-12-10)
        if (m.knocked === 0) go('curlback');
        else { go('wave'); note('wave'); }
      }
      if (m.mode === 'wave' && m.modeT >= T.wave) go('rest');
      // wait until every pin has landed, then roll back to the start
      const settled = [...m.fx.values()].every(f => f.kind !== 'fall' || m.t - f.t0 > 0.75);
      if (m.mode === 'rest' && m.modeT >= T.rest && settled) { go('curlback'); }
      if (m.mode === 'curlback' && m.modeT >= T.curlback) { go('return'); }
      if (m.mode === 'return' && m.modeT >= T.ret) {
        // next roll or next frame
        const frameDone = m.standing.size === 0 || m.roll === 2;
        if (frameDone && m.frame >= plan.frames) {
          // level clear
          const mt = metrics.current;
          const total = Math.max(10, m.total);
          logQuestMetric('fine motor', 'noel-bowling', {
            level, accuracy: Math.round((mt.pins / Math.max(1, plan.pins * plan.frames)) * 100), attempts: mt.rolls,
            strikes: mt.strikes, jackpots: mt.jackpots, zeroRolls: mt.zero,
            aimOffDeg: Math.round((mt.aimOff.reduce((a, b) => a + b, 0) / Math.max(1, mt.aimOff.length)) * 57.3),
            totalMs: Date.now() - mt.startedAt,
          });
          m.goal = 1;
          awardStarlight(total);
          setEarned(total);
          recordGameLevel('noel-bowling', level, roundEase(mt.zero, mt.rolls));
          note('clear');
          setView(snap(m));
          setPhase('clear');
          return;
        }
        if (frameDone) {
          m.frame += 1; m.roll = 1;
          // the fallen pins fade away first (200 ms); the new ones drop in after (in 'land')
          m.clearAt = m.t;
          m.goal = (m.frame - 1) / plan.frames;
          setNoelLine(LINES.frame);
          note('new-frame');
        } else {
          m.roll = 2;
          m.goal = (m.frame - 0.5) / plan.frames;
          // fallen pins are swept away
          for (const [id, f] of m.fx) if (f.kind === 'fall') m.fx.set(id, { ...f, kind: 'fall' });
        }
        m.face = m.face === 'encourage' ? 'encourage' : 'happy';
        sfx.land();
        go('land'); note('land');
      }
      if (m.clearAt >= 0 && m.t - m.clearAt >= CLEAR_FADE) {
        // new pins: they drop in from above the lane one at a time (60 ms apart) and settle
        m.standing = new Set(pins.map(p => p.id)); m.fx = new Map();
        m.clearAt = -1; m.dropAt = m.t;
        note('drop');
      }
      const dropping = m.clearAt >= 0 || m.t - m.dropAt < dropTime(pins.length);
      if (m.mode === 'land' && m.modeT >= T.land && !dropping) {
        // swept pins disappear for the next roll
        if (m.roll === 2) for (const [id, f] of [...m.fx]) if (f.kind === 'fall') m.fx.delete(id);
        for (const [id, f] of [...m.fx]) if (f.kind === 'wobble' && m.t - f.t0 > 0.4) m.fx.delete(id);
        m.release = false;
        go('stand');
      }
      if (m.kailia !== 'idle' && m.t - m.kailiaAt > (m.kailia === 'dance' ? 0.9 : 0.6)) m.kailia = 'idle';
      m.trail = m.trail.filter(p => m.t - p.t < TRAIL);
      if (m.mode !== 'roll' && m.trail.length && m.t - m.trail[m.trail.length - 1].t > TRAIL) m.trail = [];
      layoutPops(m, fieldRef.current, real);
      setView(snap(m));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, plan, pins, level, fire, popup, note, setPetMood]);

  // the robot players (tests/) read the game from here; nothing for real players
  useEffect(() => {
    testHook('noel-bowling', {
      state: () => {
        const m = sim.current;
        const target = pins.filter(p => m.standing.has(p.id));
        const a = aimAtPins(pins, m.standing);
        // a spot on the lane straight along the best aim, for the robot's finger
        const reach = 200;
        return { plan, phase: phaseRef.current, mode: m.mode, frame: m.frame, roll: m.roll, standing: target.length, total: m.total,
          aimAt: { x: START.x + Math.cos(a) * reach, y: START.y + Math.sin(a) * reach }, gold: pins.find(p => p.gold && m.standing.has(p.id)) ?? null };
      },
      events: () => [...events.current],
      pins: () => pins,
      pace: (f: number) => { sim.current.pace = f; },
    });
  }, [pins, plan]);

  // ── what to draw this frame ──
  const m = view;
  const pose = noelPose(m);
  const noelAt = noelSpot(m);
  const shake = m.real - m.shakeAt < 0.2 ? Math.sin(m.real * 120) * 4 : 0; // spec: ±4 px for 200 ms
  const glow = clamp01(1 - (m.t - m.glowAt) / 0.5);
  const ringQ = clamp01((m.t - m.ringAt) / 0.5);
  const shown = Math.round(countShown(m));
  const showArrow = m.mode === 'aim' || (m.mode === 'curl' && m.held);
  const arrowLen = Math.min(260, 70 + m.drag * 2.2);
  const kailiaLift = kailiaJump(m);
  const kailiaH = 100;
  const noelSize = BALL * k;

  return (
    <main className="min-h-screen pb-6 relative overflow-hidden" style={{ background: 'linear-gradient(180deg, #0f1f3a 0%, #14283d 60%, #0c1a2b 100%)', isolation: 'isolate' }}>
      <GameBackdrop mode="play" />
      <style>{BOWL_CSS}</style>
      <div data-play-col className="mx-auto px-3" style={{ width: 'min(100%, calc(100dvh - 190px + 24px), 44rem)' }}>
        <div className="flex items-center justify-between pt-4 pb-2 px-1">
          <Link href="/play" className="kp-back text-sm font-bold text-emerald-100">← Map</Link>
          <h1 className="text-xl font-extrabold text-white drop-shadow">
            Noel&apos;s Bowling <span className="text-xs font-bold text-yellow-300 align-middle ml-1 px-2 py-0.5 rounded-full" style={{ background: 'rgba(253,224,71,0.15)', border: '1px solid rgba(253,224,71,0.4)' }}>Lv {level}</span>
          </h1>
          <span className="w-16" />
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Noel's Bowling"
              theme={{ bg: 'radial-gradient(130% 85% at 50% 0%, #2B4C7E 0%, #1C2E4A 50%, #0B1424 100%)', accent: '#FDE68A', accent2: '#F4AE3F' }}
              pet={pet}
              story={<><p>I curl up into a <strong>panda ball</strong> and roll down the lantern lane!</p>
                <p><strong>Drag to aim</strong>, then let go to roll me at the pins. Find the <strong>golden pin</strong> for a Jackpot!</p></>}
              extras={<div className="flex items-end justify-center gap-2" style={{ height: 80 }}>
                <PinArt w={20} /><PinArt w={23} gold /><PinArt w={20} />
              </div>}
              levels={<LevelPath gameId="noel-bowling" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Let&apos;s bowl!</>}
              onStart={startGame}
              footer={<SkillIntro gameId="noel-bowling" />}
            />
          </div>
        )}

        {/* the lane stays drawn under the Cleared card, dimmed (Kelvin 2026-12-10, item 10) */}
        {(phase === 'play' || phase === 'clear') && (
          <>
            <div ref={fieldRef} data-play-field data-wide data-bowl-field data-mode={m.mode}
              onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
              className="relative w-full rounded-[28px] overflow-hidden select-none"
              style={{ aspectRatio: '1 / 1', ['--kp-ar' as string]: '1', touchAction: 'none', cursor: 'pointer',
                transform: shake ? `translate(${shake}px, ${-shake * 0.5}px)` : undefined,
                boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.3), 0 10px 0 rgba(0,0,0,0.25)', background: '#13243a' } as CSSProperties}>
              {/* the far scene: forest, sky and clouds (the friend stands in front of it, behind the lane and pins) */}
              <div className="absolute left-0 top-0" style={{ width: FIELD, height: FIELD, transform: `scale(${k})`, transformOrigin: '0 0' }}>
                {/* the painted forest path at night */}
                <div className="absolute inset-0" style={{ backgroundImage: 'url(/art/backdrops/forest-path.webp)', backgroundSize: 'cover', backgroundPosition: 'center 28%' }} />
                <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(8,16,36,0.15) 0%, rgba(8,16,36,0) 40%, rgba(8,16,36,0.25) 100%)' }} />
                {/* clouds drift by at 5 units a second (spec) */}
                {[{ top: 18, s: 56, delay: 30 }, { top: 64, s: 40, delay: 85 }].map((c, i) => (
                  <div key={i} data-bowl-cloud className="bowl-cloud absolute left-0 pointer-events-none" style={{ top: c.top, animationDelay: `${-c.delay}s`, opacity: 0.55 }}>
                    <Cloud size={c.s} />
                  </div>
                ))}
                {/* the lantern behind the end of the lane: its glow pulses (spec: 0.85 to 1 over 2 s) */}
                <div className="absolute pointer-events-none" style={{ left: 352, top: 168 }}><Lantern /></div>
              </div>
              {/* the friend watches from behind the end of the lane: the pins stand in front of it (Kelvin 2026-12-10) */}
              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={93} y={(LANE.top - 2) / FIELD * 100} h={44 * k} mood={petMood} moodKey={petMoodKey} z={0} />
              </div>
              {/* the lane and everything on it */}
              <div className="absolute left-0 top-0" style={{ width: FIELD, height: FIELD, transform: `scale(${k})`, transformOrigin: '0 0' }}>
                {/* the lane */}
                <Lane />
                {/* the golden glow that fills the lane on a Jackpot (spec: 500 ms) */}
                {glow > 0 && <div data-bowl-glow className="absolute pointer-events-none" style={{ left: LANE.x0, top: LANE.top - 6, width: LANE.x1 - LANE.x0, height: LANE.bottom - LANE.top + 12, borderRadius: 18, background: 'radial-gradient(60% 80% at 80% 50%, rgba(253,224,71,0.75), rgba(251,191,36,0.25) 60%, transparent)', opacity: glow }} />}
                {/* the lane's three lights glow as the ball rolls past (Kelvin 2026-12-10, item 9) */}
                {MARKS.map((x, i) => {
                  const g = clamp01(1 - (m.t - m.markAt[i]) / 0.6);
                  return g > 0 && (
                    <div key={x} data-bowl-mark={i} className="absolute pointer-events-none" style={{ left: x - 22, top: MARK_Y - 22, width: 44, height: 44, opacity: g, zIndex: 6 }}>
                      <div className="absolute inset-0 rounded-full" style={{ background: 'radial-gradient(circle, rgba(255,247,200,0.95) 0%, rgba(253,224,71,0.55) 35%, transparent 70%)' }} />
                      <svg className="absolute" style={{ left: 16, top: 14 }} width={12} height={16} viewBox="0 0 12 16" aria-hidden><path d="M6 0 L12 8 L6 16 L0 8 Z" fill="#FFFBEA" stroke="#FDE047" strokeWidth={1.4} /></svg>
                    </div>
                  );
                })}
                {/* a soft trail behind the rolling ball, fading over 300 ms */}
                {m.trail.map((p, i) => {
                  const a = clamp01(1 - (m.t - p.t) / TRAIL);
                  const d = R * (0.9 + 0.9 * a);
                  return a > 0 && <div key={i} data-bowl-trail className="absolute pointer-events-none rounded-full" style={{
                    left: p.x - d / 2, top: p.y - d / 2, width: d, height: d,
                    background: 'radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(255,226,120,0.75) 38%, rgba(255,200,80,0) 70%)', opacity: 0.9 * a, zIndex: 9 + Math.round(p.y + R),
                  }} />;
                })}
                {/* grass along the near edge sways (spec: ±2° at 1 cycle a second) */}
                {[30, 70, 118, 170, 226, 270, 320, 366].map((x, i) => (
                  <div key={x} data-bowl-grass className="bowl-grass absolute pointer-events-none" style={{ left: x, top: LANE.bottom - 10, animationDelay: `${-i * 0.17}s`, zIndex: 400 }}><Grass /></div>
                ))}
                {/* fireflies drift on slow sine paths (spec: 10 units, 3-5 s, glow pulse) */}
                {[[40, 120, 3.2], [150, 70, 4.4], [250, 130, 3.7], [330, 96, 4.9], [200, 210, 4.1]].map(([x, y, d], i) => (
                  <div key={i} data-bowl-firefly className="bowl-fly absolute pointer-events-none" style={{ left: x, top: y, animationDuration: `${d}s`, animationDelay: `${-i * 0.9}s` }}>
                    <div className="bowl-flyglow"><GlowBug size={16} seed={i} /></div>
                  </div>
                ))}

                {/* the aim arrow: dotted, grows from Noel toward the pins and leans with the aim; pulses (spec: 0.7 to 1 over 800 ms) */}
                {showArrow && (
                  <svg data-bowl-arrow className="bowl-arrow absolute pointer-events-none" style={{ left: 0, top: 0, overflow: 'visible', zIndex: 390, filter: 'drop-shadow(0 0 3px #FFFFFF) drop-shadow(0 0 6px rgba(253,230,138,0.9))' }} width={FIELD} height={FIELD}>
                    <g transform={`translate(${START.x} ${START.y - 6}) rotate(${(m.aim * 180) / Math.PI})`}>
                      {/* big bright dots a young child can see (Kelvin 2026-12-10, item 8) */}
                      <line x1={R + 6} y1={0} x2={arrowLen} y2={0} stroke="#3b2416" strokeOpacity={0.35} strokeWidth={12} strokeLinecap="round" strokeDasharray="0.1 17" />
                      <line data-bowl-dots x1={R + 6} y1={0} x2={arrowLen} y2={0} stroke="#FFFFFF" strokeWidth={9} strokeLinecap="round" strokeDasharray="0.1 17" />
                      <path d={`M ${arrowLen + 20} 0 L ${arrowLen} -13 L ${arrowLen} 13 Z`} fill="#FFF3B0" stroke="#3b2416" strokeWidth={2.4} strokeLinejoin="round" />
                    </g>
                  </svg>
                )}

                {/* pins */}
                {pins.map((p, i) => {
                  const f = m.fx.get(p.id);
                  const drop = dropOffset(m, i);
                  const fading = m.clearAt >= 0 ? clamp01(1 - (m.t - m.clearAt) / CLEAR_FADE) : 1;
                  const swept = m.roll === 2 && f?.kind === 'fall' && (m.mode === 'land' || m.mode === 'stand' || m.mode === 'curl' || m.mode === 'aim');
                  let rot = 0, lx = 0, ly = 0, lift = 0;
                  if (f?.kind === 'wobble') {
                    const q = clamp01((m.t - f.t0) / 0.4);
                    rot = 8 * Math.sin(q * Math.PI * 6) * (1 - q);
                  } else if (f?.kind === 'fall') {
                    const dt = m.t - f.t0;
                    const dir = f.dx >= 0 ? 1 : -1;
                    rot = dir * 90 * easeIn(clamp01(dt / 0.3)); // spec: to 90° over 300 ms, ease in
                    if (dt > 0.3) lift = 7 * Math.sin(clamp01((dt - 0.3) / 0.18) * Math.PI); // one bounce on the lane
                    const sq = easeOut(clamp01((dt - 0.3) / 0.45)); // then slides 60 units
                    lx = f.dx * SLIDE * sq; ly = f.dy * SLIDE * sq;
                  }
                  return (
                    <div key={p.id} data-pin={p.id} data-gold={p.gold || undefined} data-state={drop && !drop.shown ? 'drop' : f?.kind ?? 'up'} className="absolute pointer-events-none" style={{
                      left: p.x - PIN_W / 2 + lx, top: p.y - PIN_H + ly - lift + (drop?.y ?? 0), width: PIN_W, height: PIN_H,
                      // nearer pins stand in front of farther ones (the golden pin too: its glow shows it)
                      zIndex: 10 + Math.round(p.y + ly),
                      transform: `rotate(${rot}deg)`, transformOrigin: rot > 45 || rot < -45 ? '50% 85%' : '50% 100%',
                      opacity: swept || (drop && !drop.shown) ? 0 : fading, transition: m.clearAt >= 0 || drop?.y ? undefined : 'opacity 0.25s',
                    }}>
                      {p.gold ? <GoldPin /> : <PinArt w={PIN_W} />}
                    </div>
                  );
                })}
                {/* the golden ring (spec: scale 0 to 2.5 over 500 ms, fading out) */}
                {ringQ < 1 && m.ringPin >= 0 && (
                  <div data-bowl-ring className="absolute pointer-events-none rounded-full" style={{
                    left: pins[m.ringPin].x - 20, top: pins[m.ringPin].y - 40, width: 40, height: 40, zIndex: 380,
                    border: '4px solid #FDE047', boxShadow: '0 0 16px #FBBF24', transform: `scale(${2.5 * ringQ})`, opacity: 1 - ringQ,
                  }} />
                )}

              </div>

              {/* Kailia, beside the start of the lane */}
              <div data-actor="Kailia" data-kailia={m.kailia} className="absolute pointer-events-none" style={{ left: 6 * k, top: (LANE.top + 6 - kailiaH) * k, width: kailiaH * 0.62 * k, height: kailiaH * k, zIndex: 3 }}>
                <div className="bowl-kailia-bob absolute inset-0" style={{ transform: `translateY(${-kailiaLift * k}px)`, ['--bob' as string]: `${4 * k}px` }}>
                  {/* idle: her live rig (hair and cape sway behind her); cheering: her cheer picture */}
                  <div className="absolute inset-0" style={{ opacity: m.kailia === 'idle' ? 1 : 0 }}>
                    <LiveCharacter character="kailia" src={CHARACTER_IMAGES.kailia.happy!} size={kailiaH * 0.62 * k} mood="calm" />
                  </div>
                  <div className="absolute inset-0" style={{
                    opacity: m.kailia === 'idle' ? 0 : 1,
                    backgroundImage: `url(${characterArt('kailia', 'cheer')})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%',
                    transform: m.kailia === 'dance' ? `rotate(${Math.sin((m.t - m.kailiaAt) * 21) * 7}deg)` : undefined, transformOrigin: '50% 100%',
                  }} />
                </div>
              </div>


              {/* Noel */}
              <div className="absolute pointer-events-none" style={{ left: noelAt.x * k, top: noelAt.y * k, width: 0, height: 0, zIndex: 10 + Math.round(noelAt.y) }}>
                <NoelRollView size={noelSize} pose={pose} from={noelAt.back ? 'right' : 'left'} style={{ position: 'absolute', left: -noelSize * 0.8, bottom: 0, width: noelSize * 1.6, height: noelSize * 1.6 }} />
              </div>

              {/* starlight popups (spec: rise 48 over 700 ms ease-out; fade in 100 ms, out over the last 200 ms; pop 0.8 to 1.1) */}
              {m.pops.map(p => (
                <div key={p.id} data-pop-id={p.id} data-bowl-popup={p.kind} className="absolute pointer-events-none" style={{ left: p.px, top: p.py, width: 0, height: 0, zIndex: p.kind === 'pin' ? 720 : 730 }}>
                  <div className="bowl-pop absolute" style={{ left: 0, top: 0, translate: '-50% -50%' }}>
                    {p.kind === 'jackpot' && <span className="bowl-starburst" aria-hidden />}
                    <span data-pop-text className={`bowl-pop-text bowl-${p.kind}`}>{p.text}</span>
                    {p.kind === 'streak' && <span className="block text-center leading-none" style={{ color: '#FDE047', fontSize: 14 }}>★ ★ ★</span>}
                  </div>
                </div>
              ))}

              {/* confetti on a strike (spec: 40 pieces falling with gravity for 1.2 s) */}
              {confetti > 0 && m.real - m.confettiAt < 1.3 && <Confetti key={confetti} n={40} ms={1200} />}
              {burstLayer}
              {/* starlight, counting up smoothly (spec: 600 ms ease-out, never jumps) */}
              <div data-bowl-hud className="absolute flex flex-col items-end gap-1" style={{ right: 10, top: 8, zIndex: 650 }}>
                <div data-bowl-counter={m.total} aria-label={`${shown} starlight`} className="font-extrabold" style={{ padding: '4px 12px', borderRadius: '14px 4px 14px 4px', background: 'rgba(31,35,64,0.78)', border: '2px solid #FDE68A', color: '#FDE68A', fontSize: 18 }}>
                  ✨ {shown}
                </div>
                {/* the level goal: how many of the level's frames are bowled; fills smoothly (Kelvin 2026-12-10, item 6) */}
                <div data-bowl-goal={m.goal} aria-label={`Frame ${Math.min(m.frame, plan.frames)} of ${plan.frames}`} className="flex flex-col items-end" style={{ padding: '3px 8px 5px', borderRadius: '10px 3px 10px 3px', background: 'rgba(31,35,64,0.7)' }}>
                  <span className="font-bold leading-none" style={{ color: '#FFF7E6', fontSize: 14 }}>Frame {Math.min(m.frame, plan.frames)} / {plan.frames}</span>
                  <span className="block mt-1 rounded-full overflow-hidden" style={{ width: 86, height: 8, background: 'rgba(255,247,230,0.25)' }}>
                    <span data-bowl-goal-fill className="block h-full rounded-full" style={{ width: `${Math.round(m.goal * 100)}%`, background: 'linear-gradient(90deg, #FDE68A, #F4AE3F)', transition: 'width 0.7s ease-out' }} />
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 mt-2 rounded-2xl p-2.5" style={{ background: 'rgba(255,255,255,0.08)', border: '1.5px solid rgba(255,255,255,0.15)' }}>
              {/* Noel's face: happy eyes rolling, closed happy eyes on a strike, a warm smile on a 0-pin roll; it always breathes and blinks */}
              <div data-noel-face={m.face} className="relative flex-shrink-0" style={{ width: 46, height: 56 }}>
                <div style={{ opacity: m.face === 'closed' ? 0 : 1 }}>
                  <PandaSprite size={46} expression={m.face === 'rolling' ? 'excited' : 'happy'} />
                </div>
                <div className="kp-hop absolute inset-0" style={{
                  opacity: m.face === 'closed' ? 1 : 0, backgroundImage: `url(${characterArt('noel', 'roll/tada')})`,
                  backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%',
                }} />
              </div>
              <div data-read-aloud className="rounded-2xl px-3 py-2 text-lg font-bold text-gray-900 bg-white relative">
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0" style={{ borderTop: '7px solid transparent', borderBottom: '7px solid transparent', borderRight: '9px solid white' }} />
                {noelLine}
              </div>
            </div>
          </>
        )}
      </div>

      {phase === 'clear' && (
        <div data-bowl-clear className="fixed inset-0 overflow-y-auto flex items-center justify-center p-4" style={{ background: 'rgba(12,18,38,0.62)', zIndex: 2000 }}>
          {/* confetti keeps falling for about 4 s */}
          <Confetti n={60} ms={1600} rain loops={2} />
          <div className="relative w-full max-w-md text-center rounded-[22px_6px_22px_6px] p-6" style={{ background: '#FFF7E6', border: '3px solid #1F2340', boxShadow: '6px 6px 0 #1F2340' }}>
            <div className="flex justify-center items-end gap-2" style={{ height: 120 }}>
              {/* both keep a gentle bounce (6 px, 1 s) for as long as the card is up */}
              <div data-bowl-clear-actor="kailia" className="bowl-cheerbob" style={{ width: 70, height: 110, backgroundImage: `url(${characterArt('kailia', 'cheer')})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%' }} />
              <div data-bowl-clear-actor="noel" className="bowl-cheerbob" style={{ width: 80, height: 100, animationDelay: '-0.5s', backgroundImage: `url(${characterArt('noel', 'roll/tada')})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%' }} />
            </div>
            <h2 className="bowl-cleared text-4xl font-extrabold mt-2" style={{ color: '#1F2340' }}>Cleared!</h2>
            <p className="text-lg font-bold mt-1" style={{ color: '#1F2340' }}>Level {level} bowled!</p>
            <p data-bowl-earned={earned} className="text-3xl font-extrabold mt-3" style={{ color: '#B45309' }}>✨ <CountUp to={earned} ms={1000} /></p>
            <div className="bowl-next mt-5 flex flex-col gap-3 items-center">
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('noel-bowling', level)); setPhase('intro'); }}>{nextLabel('noel-bowling', level)} <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// ── Noel's pose for this moment (Kelvin's roll pictures; spec timings) ──
function noelPose(m: View): RollPose {
  const base = { x: 0, lift: 0, angle: 0, sx: 1, sy: 1 };
  const q = m.modeT;
  switch (m.mode) {
    case 'stand': return { ...base, frame: 'ready', ...breathe(m.t) };
    case 'curl': {
      // squash to 1.15 × 0.8 over 150 ms (ease in), tuck, then pop into the ball 1.05 → 1.0 over 120 ms
      if (q < T.squash) { const e = easeIn(q / T.squash); return { ...base, frame: q < T.squash / 2 ? 'ready' : 'squat', sx: 1 + 0.15 * e, sy: 1 - 0.2 * e }; }
      if (q < T.squash + T.tuck) return { ...base, frame: 'tuck', sx: 1.15, sy: 0.8 };
      const p = clamp01((q - T.squash - T.tuck) / T.pop);
      const s = 1.05 - 0.05 * p;
      return { ...base, frame: 'ball', sx: s, sy: s };
    }
    case 'aim': return { ...base, frame: 'ball', ...breathe(m.t * 1.6) };
    case 'squash': return { ...base, frame: 'ball', sx: 1.12, sy: 0.86 }; // anticipation (spec: 100 ms)
    case 'roll': {
      const bob = 1.5 * (1 - Math.cos(2 * Math.PI * 8 * m.t)); // spec: 3 units, 8 cycles a second
      return { ...base, frame: 'ball', angle: m.s / R, lift: bob / R };
    }
    case 'uncurl': {
      // spring back: 1.1 → 1.0 over 200 ms, ease out back
      const s = 1.1 - 0.1 * easeOutBack(clamp01(q / T.uncurl));
      return { ...base, frame: q < 0.06 ? 'getup' : 'ready', sx: s, sy: s };
    }
    case 'wave': {
      // waves once: arms up, a little rock, and back
      const p = clamp01(q / T.wave);
      return { ...base, frame: p < 0.75 ? 'tada' : 'ready', angle: 0, sx: 1, sy: 1, lift: 0.12 * Math.sin(p * Math.PI) };
    }
    case 'rest': return { ...base, frame: 'ready', ...breathe(m.t) };
    case 'curlback': return { ...base, frame: q < T.curlback / 2 ? 'squat' : 'tuck', sx: 1.06, sy: 0.92 };
    case 'return': {
      const p = easeOut(clamp01(q / T.ret));
      const dist = (m.endX - START.x) * p;
      return { ...base, frame: 'ball', angle: dist / R }; // mirrored when rolling back, so it turns the right way
    }
    case 'land': { const s = 1.1 - 0.1 * easeOutBack(clamp01(q / T.land)); return { ...base, frame: 'ready', sx: s, sy: s }; }
  }
}

/** standing still he still breathes: a slow, small rise from the feet (never frozen) */
function breathe(t: number) { const b = Math.sin(t * Math.PI * 2 / 1.5); return { sx: 1 - 0.012 * b, sy: 1 + 0.022 * b }; }

/** where Noel's feet are, in field units */
function noelSpot(m: View): { x: number; y: number; back: boolean } {
  switch (m.mode) {
    case 'roll': { const b = ballAt(Math.min(m.s, m.len), m.a); return { x: b.x, y: b.y, back: false }; }
    case 'uncurl': case 'wave': case 'rest': case 'curlback': return { x: m.endX, y: m.endY, back: false };
    case 'return': {
      // rolls back along the near edge of the lane, in front of the pins
      const p = easeOut(clamp01(m.modeT / T.ret));
      const nearY = LANE.bottom - 4;
      const y = m.endY + (nearY - m.endY) * Math.min(1, p * 4) + (START.y - nearY) * clamp01((p - 0.75) / 0.25);
      return { x: m.endX + (START.x - m.endX) * p, y, back: true };
    }
    default: return { x: START.x, y: START.y, back: false };
  }
}

/** the counter: counts up smoothly over 600 ms, ease out (spec) */
function countShown(m: View) {
  const q = clamp01((m.t - m.counterAt) / 0.6);
  return m.counterFrom + (m.total - m.counterFrom) * easeOut(q);
}
function shownCount(m: Sim) {
  const q = clamp01((m.t - m.counterAt) / 0.6);
  return m.counterFrom + (m.total - m.counterFrom) * easeOut(q);
}

/** Kailia's jumps: two of 20 units over 600 ms after a roll; three over 900 ms on a strike (spec) */
function kailiaJump(m: View) {
  if (m.kailia === 'idle') return 0;
  const n = m.kailia === 'dance' ? 3 : 2;
  const len = m.kailia === 'dance' ? 0.9 : 0.6;
  const q = clamp01((m.t - m.kailiaAt) / len) * n;
  return 20 * Math.sin((q % 1) * Math.PI);
}

function CountUp({ to, ms }: { to: number; ms: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const q = clamp01((now - start) / ms);
      setV(Math.round(to * easeOut(q)));
      if (q < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <span data-count-up>{v}</span>;
}

/** confetti: pieces thrown up that fall with gravity (each one its own CSS path) */
function Confetti({ n, ms, rain = false, loops = 1 }: { n: number; ms: number; rain?: boolean; loops?: number }) {
  const colors = ['#FDE047', '#F472B6', '#60A5FA', '#34D399', '#FB923C', '#FFFFFF'];
  return (
    <div data-bowl-confetti={n} className="absolute inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 700 }}>
      {Array.from({ length: n }, (_, i) => {
        const r = (j: number) => { const x = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return x - Math.floor(x); };
        const style = {
          left: `${(rain ? r(1) * 100 : 35 + r(1) * 30)}%`, top: rain ? '-4%' : '45%',
          width: 6 + r(2) * 6, height: 9 + r(3) * 7, background: colors[i % colors.length],
          animationDuration: `${ms}ms`, animationDelay: rain ? `${r(4) * (loops > 1 ? ms : 300)}ms` : '0ms', animationIterationCount: loops,
          ['--cx' as string]: `${(r(5) - 0.5) * (rain ? 60 : 340)}px`,
          ['--cy' as string]: rain ? '0px' : `${-140 - r(6) * 120}px`,
          ['--spin' as string]: `${(r(7) - 0.5) * 900}deg`,
        } as CSSProperties;
        return <span key={i} className={rain ? 'bowl-rain' : 'bowl-confetti'} style={style} />;
      })}
    </div>
  );
}

// ── painted props (warm brown outline, brush filter) ──
function Lane() {
  return (
    <svg className="absolute pointer-events-none" style={{ left: 0, top: 0, overflow: 'visible' }} width={FIELD} height={FIELD} aria-hidden>
      <g filter="url(#kp-brush)">
        <path d={`M ${LANE.x0 + 14} ${LANE.top} L ${LANE.x1 - 4} ${LANE.top} L ${LANE.x1} ${LANE.bottom} L ${LANE.x0} ${LANE.bottom} Z`} fill="#C99A62" stroke="#3b2416" strokeWidth={3} strokeLinejoin="round" />
        {[0.25, 0.5, 0.75].map(f => <line key={f} x1={LANE.x0 + 12 - 12 * f} y1={LANE.top + (LANE.bottom - LANE.top) * f} x2={LANE.x1 - 2 + 2 * f} y2={LANE.top + (LANE.bottom - LANE.top) * f} stroke="#A87A45" strokeWidth={2} />)}
        {[120, 200, 270].map(x => <path key={x} d={`M ${x} ${LANE.top + 30} l 6 8 l -6 8 l -6 -8 Z`} fill="#FDE68A" stroke="#3b2416" strokeWidth={1.4} opacity={0.85} />)}
        <path d={`M ${LANE.x0} ${LANE.bottom} L ${LANE.x1} ${LANE.bottom} L ${LANE.x1} ${LANE.bottom + 10} L ${LANE.x0} ${LANE.bottom + 10} Z`} fill="#8A5A2E" stroke="#3b2416" strokeWidth={2.5} />
      </g>
    </svg>
  );
}

function Lantern() {
  return (
    <div className="relative" style={{ width: 30, height: 96 }}>
      <span data-bowl-lantern className="bowl-lantern absolute rounded-full" style={{ left: -26, top: -14, width: 82, height: 82, background: 'radial-gradient(circle, rgba(253,224,71,0.85), rgba(251,191,36,0.3) 45%, transparent 70%)' }} />
      <svg width={30} height={96} viewBox="0 0 30 96" style={{ position: 'absolute', overflow: 'visible' }} aria-hidden>
        <g filter="url(#kp-brush)">
          <rect x={13} y={28} width={4} height={68} fill="#5B3A1E" stroke="#3b2416" strokeWidth={1.5} />
          <path d="M6 12 L24 12 L22 32 L8 32 Z" fill="#FDE68A" stroke="#3b2416" strokeWidth={2} strokeLinejoin="round" />
          <path d="M4 12 L26 12 L15 3 Z" fill="#7C4A23" stroke="#3b2416" strokeWidth={2} strokeLinejoin="round" />
        </g>
      </svg>
    </div>
  );
}

function Grass() {
  return (
    <svg width={22} height={20} viewBox="0 0 22 20" aria-hidden style={{ display: 'block', overflow: 'visible' }}>
      <g filter="url(#kp-brush)" fill="#5FA84B" stroke="#3b2416" strokeWidth={1.3} strokeLinejoin="round">
        <path d="M3 20 Q4 9 1 3 Q8 9 8 20 Z" /><path d="M8 20 Q10 6 11 0 Q14 8 13 20 Z" /><path d="M13 20 Q16 10 21 5 Q19 13 18 20 Z" />
      </g>
    </svg>
  );
}

/** the golden pin: bright gold, a soft glow, a slow sparkle, a little bigger than the rest (Kelvin 2026-12-10, item 5) */
function GoldPin() {
  return (
    <div className="relative" style={{ width: PIN_W, height: PIN_H }}>
      <span className="bowl-goldglow absolute rounded-full" style={{ left: -22, top: -16, width: PIN_W + 44, height: PIN_H + 32, background: 'radial-gradient(closest-side, rgba(255,230,120,0.95), rgba(255,217,77,0.55) 45%, rgba(255,217,77,0) 100%)' }} />
      <div className="absolute" style={{ left: 0, bottom: 0, width: PIN_W, height: PIN_H, transform: 'scale(1.18)', transformOrigin: '50% 100%', filter: 'drop-shadow(0 0 3px #FFD94D) drop-shadow(0 0 7px rgba(255,200,40,0.9))' }}>
        <PinArt w={PIN_W} gold />
      </div>
      <svg className="bowl-sparkle absolute" style={{ left: PIN_W - 4, top: -12 }} width={14} height={14} viewBox="0 0 14 14" aria-hidden>
        <path d="M7 0 L8.4 5.6 L14 7 L8.4 8.4 L7 14 L5.6 8.4 L0 7 L5.6 5.6 Z" fill="#FFFBEA" stroke="#F59E0B" strokeWidth={0.8} />
      </svg>
    </div>
  );
}

function PinArt({ w, gold = false }: { w: number; gold?: boolean }) {
  const body = gold ? '#FFD94D' : '#FFFDF7';
  const band = gold ? '#B45309' : '#E85D5D';
  return (
    <svg viewBox="0 0 15 38" width={w} height={(w * 38) / 15} aria-hidden style={{ display: 'block', overflow: 'visible' }}>
      <g filter="url(#kp-brush)">
        <path d="M7.5 1 C11 1 11.2 6 9.8 10 C9 12.5 9 13.5 10.5 17 C13.5 24 13.5 31 11 37 L4 37 C1.5 31 1.5 24 4.5 17 C6 13.5 6 12.5 5.2 10 C3.8 6 4 1 7.5 1 Z" fill={body} stroke="#3b2416" strokeWidth={1.6} strokeLinejoin="round" />
        <path d="M5.4 11.2 L9.6 11.2 M5.1 13.4 L9.9 13.4" stroke={band} strokeWidth={1.6} />
        {gold && <path d="M7.5 21 l1.2 2.5 2.7 .3 -2 1.8 .6 2.7 -2.5 -1.4 -2.5 1.4 .6 -2.7 -2 -1.8 2.7 -.3 Z" fill="#FFF7E6" stroke="#3b2416" strokeWidth={0.7} />}
      </g>
    </svg>
  );
}

// all of this game's own motion (Kelvin's spec); Reduce motion keeps the
// screen gentle but never fully still
const BOWL_CSS = `
.bowl-cloud { animation: bowl-cloud 112s linear infinite; }
@keyframes bowl-cloud { from { transform: translateX(-80px); } to { transform: translateX(480px); } }
.bowl-grass { transform-origin: 50% 100%; animation: bowl-sway 1s ease-in-out infinite; }
@keyframes bowl-sway { 0%, 100% { transform: rotate(-2deg); } 50% { transform: rotate(2deg); } }
.bowl-fly { animation-name: bowl-fly; animation-timing-function: linear; animation-iteration-count: infinite; }
@keyframes bowl-fly {
  0% { transform: translate(0, 0); } 25% { transform: translate(5px, -5px); } 50% { transform: translate(10px, 0); }
  75% { transform: translate(5px, 5px); } 100% { transform: translate(0, 0); } }
.bowl-flyglow { animation: bowl-flyglow 1.6s ease-in-out infinite alternate; filter: drop-shadow(0 0 6px #FDE68A); }
@keyframes bowl-flyglow { from { opacity: 0.65; } to { opacity: 1; } }
.bowl-lantern { animation: bowl-lantern 2s ease-in-out infinite alternate; }
@keyframes bowl-lantern { from { opacity: 0.85; } to { opacity: 1; } }
.bowl-arrow { animation: bowl-arrow 0.8s ease-in-out infinite alternate; }
@keyframes bowl-arrow { from { opacity: 0.7; } to { opacity: 1; } }
.bowl-kailia-bob { animation: bowl-bob 1.2s ease-in-out infinite; }
.bowl-kailia-bob > div:first-child { animation: bowl-bob 1.2s ease-in-out infinite; animation-delay: 0.1s; }
@keyframes bowl-bob { 0%, 100% { translate: 0 0; } 50% { translate: 0 calc(-1 * var(--bob, 4px)); } }
.bowl-goldglow { animation: bowl-goldglow 1.6s ease-in-out infinite alternate; }
@keyframes bowl-goldglow { from { opacity: 0.6; transform: scale(0.92); } to { opacity: 1; transform: scale(1.06); } }
.bowl-sparkle { animation: bowl-sparkle 2.4s ease-in-out infinite; }
@keyframes bowl-sparkle { 0%, 100% { opacity: 0.15; transform: scale(0.5) rotate(0deg); } 45% { opacity: 1; transform: scale(1.1) rotate(45deg); } 70% { opacity: 0.3; transform: scale(0.6) rotate(80deg); } }
.bowl-cheerbob { animation: bowl-cheerbob 1s ease-in-out infinite; }
@keyframes bowl-cheerbob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
.bowl-pop { animation: bowl-pop 700ms linear forwards; }
@keyframes bowl-pop {
  0% { opacity: 0; scale: 0.8; } 14% { opacity: 1; scale: 1.1; } 71% { opacity: 1; scale: 1.1; } 100% { opacity: 0; scale: 1.1; } }
.bowl-pop-text { display: block; white-space: nowrap; font-weight: 800; color: #FFF7E6; font-size: 18px;
  text-shadow: 0 2px 0 #1F2340, 0 0 6px rgba(31,35,64,0.8); position: relative; }
.bowl-strike { font-size: 30px; color: #FDE047; text-shadow: 0 2px 0 #1F2340, 0 0 14px #FBBF24, 0 0 26px #F59E0B; }
.bowl-jackpot { font-size: 26px; color: #FDE047; text-shadow: 0 2px 0 #1F2340, 0 0 12px #FBBF24; }
.bowl-streak { font-size: 22px; }
.bowl-starburst { position: absolute; left: 50%; top: 50%; width: 120px; height: 120px; margin: -60px 0 0 -60px;
  background: repeating-conic-gradient(rgba(253,224,71,0.85) 0 10deg, transparent 10deg 30deg);
  -webkit-mask: radial-gradient(circle, #000 25%, transparent 68%); mask: radial-gradient(circle, #000 25%, transparent 68%);
  animation: bowl-spin 0.7s linear; }
@keyframes bowl-spin { from { rotate: 0deg; } to { rotate: 45deg; } }
.bowl-confetti, .bowl-rain { position: absolute; border-radius: 2px; animation-fill-mode: forwards; }
.bowl-confetti { animation-name: bowl-throw; animation-timing-function: linear; }
@keyframes bowl-throw {
  0% { transform: translate(0, 0) rotate(0); opacity: 1; }
  35% { transform: translate(calc(var(--cx) * 0.5), var(--cy)) rotate(calc(var(--spin) * 0.4)); }
  100% { transform: translate(var(--cx), 260px) rotate(var(--spin)); opacity: 0.9; } }
.bowl-confetti { animation-timing-function: cubic-bezier(0.2, 0.6, 0.6, 1); }
.bowl-rain { animation-name: bowl-rain; animation-timing-function: cubic-bezier(0.45, 0, 0.9, 0.6); }
@keyframes bowl-rain { from { transform: translate(0, 0) rotate(0); } to { transform: translate(var(--cx), 110vh) rotate(var(--spin)); } }
.bowl-cleared { animation: bowl-cleared 400ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
@keyframes bowl-cleared { from { transform: scale(0); } to { transform: scale(1); } }
.bowl-next { animation: bowl-next 300ms ease-out both; animation-delay: 0.2s; }
@keyframes bowl-next { from { transform: translateY(60px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .bowl-cloud { animation-duration: 112s !important; animation-iteration-count: infinite !important; }
  .bowl-lantern, .bowl-flyglow, .bowl-goldglow { animation-duration: 2s !important; animation-iteration-count: infinite !important; }
  .bowl-cheerbob { animation-duration: 1s !important; animation-iteration-count: infinite !important; }
}
`;

/**
 * Lays out every starlight popup for this frame (Kelvin 2026-12-10: "No two
 * texts may ever overlap"). Each popup rises 48 px over 700 ms (spec); the
 * big words keep their order, Jackpot on top and Strike under it, both centred
 * above the lane; a popup that would touch one already placed goes up until it
 * sits 12 px above it, so the "+1"s stack. A popup never moves back down (its
 * lift only grows), so nothing jumps, and it keeps clear of the starlight box.
 */
function layoutPops(m: Sim, field: HTMLElement | null, real: number) {
  m.pops = m.pops.filter(p => real - p.at < POP_LIFE);
  if (!field || !m.pops.length) return;
  const W = field.clientWidth, k = W / FIELD;
  const fr = field.getBoundingClientRect();
  const hudEl = field.querySelector('[data-bowl-hud]');
  const hr = hudEl?.getBoundingClientRect();
  const hud = hr ? { l: hr.left - fr.left, t: hr.top - fr.top, r: hr.right - fr.left, b: hr.bottom - fr.top } : null;
  const est = (kind: PopKind, text: string) => {
    const f = POP_FONT[kind];
    // generous until the popup is drawn and measured: a guess too small could let two touch for a frame
    return { w: [...text].length * f * 0.72 * 1.1, h: f * 1.75 * 1.1 + (kind === 'streak' ? 20 : 0) };
  };
  for (const p of m.pops) {
    const el = field.querySelector<HTMLElement>(`[data-pop-id="${p.id}"] .bowl-pop`);
    // measured as drawn (the pop grows to 1.1)
    if (el && el.offsetWidth) { p.w = el.offsetWidth * 1.1; p.h = el.offsetHeight * 1.1; }
    else if (!p.w) Object.assign(p, est(p.kind, p.text));
  }
  const strikeH = m.pops.find(p => p.kind === 'strike')?.h || est('strike', 'Strike!').h;
  const order = [...m.pops].sort((a, b) => (Number(a.kind === 'pin') - Number(b.kind === 'pin')) || a.at - b.at);
  const placed: { l: number; t: number; r: number; b: number }[] = [];
  const box = (p: Pop) => ({ l: p.px - p.w / 2, t: p.py - p.h / 2, r: p.px + p.w / 2, b: p.py + p.h / 2 });
  const hits = (a: { l: number; t: number; r: number; b: number }, b: { l: number; t: number; r: number; b: number }, gx: number, gy: number) =>
    a.l < b.r + gx && b.l < a.r + gx && a.t < b.b + gy && b.t < a.b + gy;
  for (const p of order) {
    const rise = POP_RISE * easeOut(clamp01((real - p.at) / POP_LIFE));
    let y = p.uy * k;
    if (p.kind === 'jackpot') y -= strikeH / 2 + POP_GAP + p.h / 2; // the Jackpot slot is right above the Strike slot
    p.py = y - rise - p.lift;
    p.px = Math.max(p.w / 2 + 4, Math.min(W - p.w / 2 - 4, p.ux * k + p.dx));
    for (let guard = 0; guard < 40; guard++) {
      const a = box(p);
      if (hud && hits(a, hud, 6, 6)) {
        // keep clear of the starlight box: step left of it
        const shift = a.r - (hud.l - 8);
        p.dx -= shift; p.px -= shift;
        continue;
      }
      const q = placed.find(b => hits(a, b, 6, POP_GAP - 0.5));
      if (!q) break;
      const up = a.b - (q.t - POP_GAP);
      p.lift += up; p.py -= up;
    }
    placed.push(box(p));
  }
}

/** where pin `i` is while new pins drop in: falls from above the lane, one small bounce, settles */
function dropOffset(m: View, i: number) {
  if (m.clearAt >= 0) return null; // the old pins are still fading
  const q = (m.t - m.dropAt - i * DROP_GAP) / DROP_FALL;
  if (q >= 1) return { y: 0, shown: true };
  if (q <= 0) return { y: -120, shown: false };
  if (q < 0.7) return { y: -120 * (1 - easeIn(q / 0.7)), shown: true };
  return { y: -7 * Math.sin(((q - 0.7) / 0.3) * Math.PI), shown: true };
}
