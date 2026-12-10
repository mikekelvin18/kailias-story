'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import LiveCharacter from '@/components/characters/LiveCharacter';
import { CHARACTER_IMAGES, characterArt } from '@/components/characters/characters.config';
import { NoelRollView } from '@/components/characters/RollingNoel';
import SkillIntro from '@/components/SkillIntro';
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
type Popup = { id: number; kind: 'pin' | 'strike' | 'jackpot' | 'streak'; text: string; x: number; y: number };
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

interface Sim {
  t: number; mode: Mode; modeT: number;
  aim: number; dragFrom: { x: number; y: number } | null; drag: number; held: boolean; release: boolean;
  s: number; len: number; a: number; endX: number; endY: number;
  standing: Set<number>; fx: Map<number, PinFx>; knocked: number; rollPins: number[];
  frame: number; roll: number; streak: number; total: number;
  slowUntil: number; shakeAt: number; glowAt: number; ringAt: number; ringPin: number; confettiAt: number;
  kailia: React_; kailiaAt: number; face: 'happy' | 'rolling' | 'closed' | 'encourage';
  counterFrom: number; counterAt: number;
  pace: number;
}
type View = Omit<Sim, 'standing' | 'fx' | 'dragFrom'> & { standing: Set<number>; fx: Map<number, PinFx>; real: number };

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
  const [popups, setPopups] = useState<Popup[]>([]);
  const [confetti, setConfetti] = useState(0); // bump to rain a new burst
  const [earned, setEarned] = useState(0);
  const events = useRef<string[]>([]);
  const note = useCallback((e: string) => { events.current.push(e); }, []);

  const fresh = (): Sim => ({
    t: 0, mode: 'stand', modeT: 0, aim: 0, dragFrom: null, drag: 0, held: false, release: false,
    s: 0, len: 1, a: 0, endX: STOP_X, endY: START.y,
    standing: new Set(pins.map(p => p.id)), fx: new Map(), knocked: 0, rollPins: [],
    frame: 1, roll: 1, streak: 0, total: 0,
    slowUntil: -1, shakeAt: -9, glowAt: -9, ringAt: -9, ringPin: -1, confettiAt: -9,
    kailia: 'idle', kailiaAt: -9, face: 'happy', counterFrom: 0, counterAt: -9, pace: 1,
  });
  const sim = useRef<Sim>(fresh());
  const metrics = useRef({ rolls: 0, pins: 0, strikes: 0, jackpots: 0, zero: 0, aimOff: [] as number[], startedAt: 0 });
  const snap = (m: Sim, real: number): View => ({ ...m, standing: new Set(m.standing), fx: new Map(m.fx), real });
  const [view, setView] = useState<View>(() => snap(fresh(), 0));
  const phaseRef = useRef<Phase>('intro');
  useEffect(() => { phaseRef.current = phase; }, [phase]);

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

  const popupId = useRef(1);
  const popup = useCallback((kind: Popup['kind'], text: string, x: number, y: number) => {
    const p = { id: popupId.current++, kind, text, x, y };
    setPopups(list => [...list, p]);
    setTimeout(() => setPopups(list => list.filter(q => q.id !== p.id)), 900);
    note(`popup:${kind}`);
  }, [note]);

  function startGame() {
    sim.current = fresh();
    sim.current.standing = new Set(pins.map(p => p.id));
    metrics.current = { rolls: 0, pins: 0, strikes: 0, jackpots: 0, zero: 0, aimOff: [], startedAt: Date.now() };
    events.current = [];
    setNoelLine(`${story} ${AIM_LINE}`);
    setPetMood('idle');
    setView(snap(sim.current, 0));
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
      m.t += dt; m.modeT += dt;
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
        popup('pin', '+1 ✨', p.x, p.y - PIN_H);
        if (p.gold) {
          m.total += STAR.jackpot; metrics.current.jackpots += 1;
          m.ringAt = m.t; m.ringPin = id; m.glowAt = m.t;
          sfx.jackpot();
          popup('jackpot', 'Jackpot +10 ✨', p.x, p.y - PIN_H - 22);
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
          popup('strike', 'Strike! +10 ✨', 330, LANE.top - 40);
          setNoelLine(LINES.strike);
          setPetMood('dance');
          note('strike');
          m.counterFrom = shownCount(m); m.counterAt = m.t;
        }
      }
      if (m.mode === 'uncurl' && m.modeT >= T.uncurl) { go('wave'); note('wave'); }
      if (m.mode === 'wave' && m.modeT >= T.wave) {
        // the roll's result
        const all = m.standing.size === 0;
        m.streak = m.knocked > 0 ? m.streak + 1 : 0;
        if (m.knocked === 0) { m.face = 'encourage'; metrics.current.zero += 1; setNoelLine(LINES.zero); note('zero'); }
        else if (m.face !== 'closed') { m.face = 'happy'; if (!all) setNoelLine(m.roll === 1 ? LINES.again : LINES.good); }
        if (m.kailia !== 'dance') { m.kailia = 'cheer'; m.kailiaAt = m.t; sfx.cheer(); note('kailia-cheer'); }
        if (m.streak > 0 && m.streak % STREAK_AT === 0) {
          m.total += STAR.streak;
          popup('streak', `Streak ${m.streak}`, 300, LANE.top - 70);
          if (m.face !== 'closed') setNoelLine(LINES.streak);
          m.counterFrom = shownCount(m); m.counterAt = m.t;
        }
        go('rest');
      }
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
          awardStarlight(total);
          setEarned(total);
          recordGameLevel('noel-bowling', level, roundEase(mt.zero, mt.rolls));
          note('clear');
          setPhase('clear');
          return;
        }
        if (frameDone) {
          m.frame += 1; m.roll = 1;
          m.standing = new Set(pins.map(p => p.id)); m.fx = new Map();
          setNoelLine(LINES.frame);
          note('new-frame');
        } else {
          m.roll = 2;
          // fallen pins are swept away
          for (const [id, f] of m.fx) if (f.kind === 'fall') m.fx.set(id, { ...f, kind: 'fall' });
        }
        m.face = m.face === 'encourage' ? 'encourage' : 'happy';
        sfx.land();
        go('land'); note('land');
      }
      if (m.mode === 'land' && m.modeT >= T.land) {
        // swept pins disappear for the next roll
        if (m.roll === 2) for (const [id, f] of [...m.fx]) if (f.kind === 'fall') m.fx.delete(id);
        for (const [id, f] of [...m.fx]) if (f.kind === 'wobble' && m.t - f.t0 > 0.4) m.fx.delete(id);
        m.release = false;
        go('stand');
      }
      if (m.kailia !== 'idle' && m.t - m.kailiaAt > (m.kailia === 'dance' ? 0.9 : 0.6)) m.kailia = 'idle';
      setView(snap(m, real));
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
                <PinArt w={20} /><PinArt w={20} gold /><PinArt w={20} />
              </div>}
              levels={<LevelPath gameId="noel-bowling" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Let&apos;s bowl!</>}
              onStart={startGame}
              footer={<SkillIntro gameId="noel-bowling" />}
            />
          </div>
        )}

        {phase === 'play' && (
          <>
            <div ref={fieldRef} data-play-field data-wide data-bowl-field data-mode={m.mode}
              onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
              className="relative w-full rounded-[28px] overflow-hidden select-none"
              style={{ aspectRatio: '1 / 1', ['--kp-ar' as string]: '1', touchAction: 'none', cursor: 'pointer',
                transform: shake ? `translate(${shake}px, ${-shake * 0.5}px)` : undefined,
                boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.3), 0 10px 0 rgba(0,0,0,0.25)', background: '#13243a' } as CSSProperties}>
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
                {/* the lane */}
                <Lane />
                {/* the golden glow that fills the lane on a Jackpot (spec: 500 ms) */}
                {glow > 0 && <div data-bowl-glow className="absolute pointer-events-none" style={{ left: LANE.x0, top: LANE.top - 6, width: LANE.x1 - LANE.x0, height: LANE.bottom - LANE.top + 12, borderRadius: 18, background: 'radial-gradient(60% 80% at 80% 50%, rgba(253,224,71,0.75), rgba(251,191,36,0.25) 60%, transparent)', opacity: glow }} />}
                {/* the lantern at the end of the lane: its glow pulses (spec: 0.85 to 1 over 2 s) */}
                <div className="absolute pointer-events-none" style={{ left: 352, top: 168 }}><Lantern /></div>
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
                  <svg data-bowl-arrow className="bowl-arrow absolute pointer-events-none" style={{ left: 0, top: 0, overflow: 'visible', zIndex: 390 }} width={FIELD} height={FIELD}>
                    <g transform={`translate(${START.x} ${START.y - 6}) rotate(${(m.aim * 180) / Math.PI})`}>
                      <line x1={R + 4} y1={0} x2={arrowLen} y2={0} stroke="#FFF7E6" strokeWidth={5} strokeLinecap="round" strokeDasharray="0.1 12" />
                      <path d={`M ${arrowLen + 14} 0 L ${arrowLen} -9 L ${arrowLen} 9 Z`} fill="#FDE68A" stroke="#3b2416" strokeWidth={2} strokeLinejoin="round" />
                    </g>
                  </svg>
                )}

                {/* pins */}
                {pins.map(p => {
                  const f = m.fx.get(p.id);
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
                    <div key={p.id} data-pin={p.id} data-gold={p.gold || undefined} data-state={f?.kind ?? 'up'} className="absolute pointer-events-none" style={{
                      left: p.x - PIN_W / 2 + lx, top: p.y - PIN_H + ly - lift, width: PIN_W, height: PIN_H, zIndex: 10 + Math.round(p.y + ly),
                      transform: `rotate(${rot}deg)`, transformOrigin: rot > 45 || rot < -45 ? '50% 85%' : '50% 100%',
                      opacity: swept ? 0 : 1, transition: 'opacity 0.25s',
                    }}>
                      <PinArt w={PIN_W} gold={p.gold} />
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

                {/* the friend watches from the end of the lane */}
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

              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={93} y={(LANE.top - 2) / FIELD * 100} h={44 * k} mood={petMood} moodKey={petMoodKey} z={4} />
              </div>

              {/* Noel */}
              <div className="absolute pointer-events-none" style={{ left: noelAt.x * k, top: noelAt.y * k, width: 0, height: 0, zIndex: 10 + Math.round(noelAt.y) }}>
                <NoelRollView size={noelSize} pose={pose} from={noelAt.back ? 'right' : 'left'} style={{ position: 'absolute', left: -noelSize * 0.8, bottom: 0, width: noelSize * 1.6, height: noelSize * 1.6 }} />
              </div>

              {/* starlight popups (spec: rise 48 over 700 ms ease-out; fade in 100 ms, out over the last 200 ms; pop 0.8 to 1.1) */}
              {popups.map(p => (
                <div key={p.id} data-bowl-popup={p.kind} className="bowl-rise absolute pointer-events-none" style={{ left: Math.min(330, Math.max(70, p.x)) * k, top: p.y * k, zIndex: 600, ['--rise' as string]: `${-48}px` }}>
                  <div className="bowl-pop" style={{ transform: 'translate(-50%, -50%)' }}>
                    {p.kind === 'jackpot' && <span className="bowl-starburst" aria-hidden />}
                    <span className={`bowl-pop-text bowl-${p.kind}`}>{p.text}</span>
                    {p.kind === 'streak' && <span className="block text-center leading-none" style={{ color: '#FDE047', fontSize: 14 }}>★ ★ ★</span>}
                  </div>
                </div>
              ))}

              {/* confetti on a strike (spec: 40 pieces falling with gravity for 1.2 s) */}
              {confetti > 0 && m.real - m.confettiAt < 1.3 && <Confetti key={confetti} n={40} ms={1200} />}
              {burstLayer}
              {/* starlight, counting up smoothly (spec: 600 ms ease-out, never jumps) */}
              <div data-bowl-counter={m.total} aria-label={`${shown} starlight`} className="absolute font-extrabold" style={{ right: 10, top: 8, zIndex: 650, padding: '4px 12px', borderRadius: '14px 4px 14px 4px', background: 'rgba(31,35,64,0.78)', border: '2px solid #FDE68A', color: '#FDE68A', fontSize: 18 }}>
                ✨ {shown}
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
        <div data-bowl-clear className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4" style={{ background: 'linear-gradient(160deg, #1C2E4A, #2B4C7E)' }}>
          <Confetti n={60} ms={1500} rain />
          <div className="relative w-full max-w-md text-center rounded-[22px_6px_22px_6px] p-6" style={{ background: '#FFF7E6', border: '3px solid #1F2340', boxShadow: '6px 6px 0 #1F2340' }}>
            <div className="flex justify-center items-end gap-2" style={{ height: 120 }}>
              <div className="kp-hop" style={{ width: 70, height: 110, backgroundImage: `url(${characterArt('kailia', 'cheer')})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%' }} />
              <div className="kp-hop" style={{ width: 80, height: 100, animationDelay: '0.2s', backgroundImage: `url(${characterArt('noel', 'roll/tada')})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%' }} />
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
function Confetti({ n, ms, rain = false }: { n: number; ms: number; rain?: boolean }) {
  const colors = ['#FDE047', '#F472B6', '#60A5FA', '#34D399', '#FB923C', '#FFFFFF'];
  return (
    <div data-bowl-confetti={n} className="absolute inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 700 }}>
      {Array.from({ length: n }, (_, i) => {
        const r = (j: number) => { const x = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return x - Math.floor(x); };
        const style = {
          left: `${(rain ? r(1) * 100 : 35 + r(1) * 30)}%`, top: rain ? '-4%' : '45%',
          width: 6 + r(2) * 6, height: 9 + r(3) * 7, background: colors[i % colors.length],
          animationDuration: `${ms}ms`, animationDelay: rain ? `${r(4) * 300}ms` : '0ms',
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

function PinArt({ w, gold = false }: { w: number; gold?: boolean }) {
  const body = gold ? '#FCD34D' : '#FFFDF7';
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
.bowl-rise { animation: bowl-rise 700ms ease-out forwards; }
@keyframes bowl-rise { from { translate: 0 0; } to { translate: 0 var(--rise, -48px); } }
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
  .bowl-lantern, .bowl-flyglow { animation-duration: 2s !important; animation-iteration-count: infinite !important; }
}
`;
