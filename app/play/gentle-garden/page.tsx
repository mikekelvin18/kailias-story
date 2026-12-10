'use client';

import Link from 'next/link';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import LiveCharacter from '@/components/characters/LiveCharacter';
import { CHARACTER_IMAGES, characterArt } from '@/components/characters/characters.config';
import { KAILIA_FRONT, NOEL_FRONT } from '@/components/characters/rigs';
import type { PetRig } from '@/components/characters/meshRig';
import SkillIntro from '@/components/SkillIntro';
import LevelPath from '@/components/LevelPath';
import StarIcon from '@/components/games/StarIcon';
import { GameBackdrop, GameIntro } from '@/components/games/GameFrame';
import { usePlayPet } from '@/components/games/playPet';
import { useBursts } from '@/components/friends/kit/Burst';
import { tones } from '@/components/friends/voice';
import { buzzGood } from '@/lib/haptics';
import { logQuestMetric } from '@/lib/metrics';
import { roundEase } from '@/lib/ageBands';
import { testHook } from '@/lib/testHooks';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { awardStarlight, recordGameLevel, levelAfter } from '@/lib/rewards';
import {
  FIELD_H, FIELD_W, GROUND_Y, LINE_OUT, ROOT, STARS, STREAK_EVERY, TUFT_R,
  easeOut, easeOutBack, gardenPlan, gardenRandom, growSprigs, isCritical, judgeCut, popupAt,
  sceneFor, shapeFor, shapePercent, slicesFruit, stubAfter,
  type CutKind, type GardenPlan, type Pad, type Pt, type Sprig, type TreeShape,
} from '@/lib/gentleGarden';

// ─── Gentle Garden (Firefly Forest) ───────────────────────────────────────────
// Kelvin 2026-12-09: trim a little tree to match its glowing outline. Wild
// sprigs poke out past the line; the child draws a trim line with a finger.
// Right on the line: a clean cut (+1 starlight, chime, Kailia claps). Further
// out: a close cut (the tip falls, a stub stays, "So close! Try again!").
// Inside the line: nothing is lost, the sprig regrows with a green glow and
// Noel says "Gentle hands, try again!". A long sweep that trims a whole row
// is a Critical (+10), three clean cuts in a row a Streak, floating fruit
// gives +1 and the rare golden fruit a Jackpot (+25, slow-motion moment).
// Gather the level's starlight and the tree blooms. No lives, no losing.
// Skill: visual–motor control (cutting along a line, like scissor skills),
// stroke control and planning a long smooth cut. Rules: lib/gentleGarden.ts.

const INK = '#1F2340';
const CREAM = '#FFF7E6';
const LANTERN = '#F4AE3F';
const LEAF_S = '16px 5px 16px 5px';
const GOLDEN = '#FFD45A';

type Phase = 'intro' | 'play' | 'tidy' | 'cleared';
type Mood = 'idle' | 'clap' | 'cheer';

const SCENE_LINES: Record<string, string> = {
  moon: "The moon is out in the courtyard. Let's give our little tree a tidy trim!",
  rain: 'Pitter patter! The rain is watering our tree on the veranda.',
  spring: 'Spring is here and the petals are dancing! Our tree grew so much.',
};
const SHAPE_LINES: Record<string, string> = {
  'cloud-steps': 'Can you trim it into cloud steps?',
  'full-moon': 'Can you trim it into a round full moon?',
  heart: 'Can you trim it into a heart?',
  umbrella: 'Can you trim it into an umbrella?',
  'three-tiers': 'Can you trim it into three little tiers?',
  'twin-clouds': 'Can you trim it into two fluffy clouds?',
  windswept: 'Can you trim it like the wind blew it?',
};
const HOW_LINE = 'Cut the wild leaves right on the glowing line.';
const CLOSE_LINES = ['So close! Try again!'];
const INSIDE_LINES = ['Gentle hands, try again!'];
const CLEAN_LINES = ['Snip! Right on the line!', 'Beautiful trim!', 'Our tree loves that!', 'Neat and tidy!'];
const HINT_LINE = 'Trim right where the glowing line is, like this!';
const CRIT_LINE = 'Wow, one long smooth cut!';
const STREAK_LINE = 'Three in a row! You are a garden star!';
const JACKPOT_LINE = 'A golden fruit! Hooray!';
const CLEAR_LINE = 'Look, our tree is blooming! Thank you for trimming it so gently!';

// Kailia's two quick claps: her drawn arms swing in twice over 400 ms
// (the rig bends her own picture; no drawn hands are added)
const KAILIA_CLAP: PetRig = {
  ...KAILIA_FRONT,
  pokeSeconds: 0.42,
  bones: KAILIA_FRONT.bones.map(b =>
    b.name === 'arm-left' ? { ...b, poke: { deg: -26, period: 0.2 } }
      : b.name === 'arm-right' ? { ...b, poke: { deg: 26, period: 0.2 } }
        : b.name === 'head' ? { ...b, poke: { deg: 3, period: 0.4 } } : b),
};
// Noel's scarf ends flutter all the time (his own drawn scarf, bent gently)
const NOEL_SCARF: PetRig = {
  ...NOEL_FRONT,
  bones: [
    ...NOEL_FRONT.bones,
    { name: 'scarf-left', pivot: [0.36, 0.545], region: { cx: 0.21, cy: 0.55, rx: 0.12, ry: 0.055, soft: 0.45 },
      swing: { deg: 4, period: 1.15 }, poke: { deg: 8, period: 0.3 } },
    { name: 'scarf-right', pivot: [0.64, 0.545], region: { cx: 0.79, cy: 0.55, rx: 0.12, ry: 0.055, soft: 0.45 },
      swing: { deg: -4, period: 1.3, phase: 0.3 }, poke: { deg: -8, period: 0.3 } },
  ],
};

// ── sounds: soft and rising, never a buzzer ──
const sfx = {
  snip: () => tones([{ f: 2200, t: 0, d: 0.035 }, { f: 1650, t: 0.04, d: 0.04 }], 'triangle'),
  chime: () => { buzzGood(); tones([{ f: 1047, t: 0.03, d: 0.14 }, { f: 1319, t: 0.11, d: 0.22 }]); },
  close: () => tones([{ f: 660, t: 0.03, d: 0.1 }, { f: 784, t: 0.11, d: 0.14 }]),
  inside: () => tones([{ f: 523, t: 0.03, d: 0.12 }, { f: 659, t: 0.12, d: 0.18 }]),
  fruit: () => tones([{ f: 880, t: 0, d: 0.08 }, { f: 1175, t: 0.06, d: 0.14 }]),
  golden: () => { buzzGood(); tones([{ f: 1319, t: 0, d: 0.16 }, { f: 1568, t: 0.1, d: 0.16 }, { f: 2093, t: 0.2, d: 0.34 }, { f: 2637, t: 0.32, d: 0.4 }]); },
  crit: () => tones([{ f: 1175, t: 0, d: 0.12 }, { f: 1568, t: 0.08, d: 0.12 }, { f: 2349, t: 0.16, d: 0.3 }]),
  streak: () => tones([{ f: 988, t: 0, d: 0.1 }, { f: 1319, t: 0.09, d: 0.1 }, { f: 1760, t: 0.18, d: 0.22 }]),
  clear: () => tones([{ f: 523, t: 0, d: 0.2 }, { f: 659, t: 0.12, d: 0.2 }, { f: 784, t: 0.24, d: 0.2 }, { f: 1047, t: 0.36, d: 0.45 }, { f: 1319, t: 0.5, d: 0.6 }]),
};

// ── what moves (kept in a ref, drawn every frame) ──
interface Piece { id: number; x: number; y: number; vx: number; vy: number; rot: number; vr: number; len: number; ang: number; born: number; landed: number }
interface Leaf { id: number; x: number; y: number; vx: number; vy: number; rot: number; vr: number; born: number; gold: boolean }
interface Popup { id: number; x: number; y: number; text: string; kind: 'plus' | 'close' | 'crit' | 'streak' | 'jackpot' | 'soft'; born: number }
interface Fruit { id: number; x: number; y0: number; vx: number; golden: boolean; born: number }
interface Sparkle { id: number; pts: Pt[]; born: number }
interface Flower { x: number; y: number; at: number; hue: string }
type GameEvent = { kind: string; t: number; [k: string]: unknown };

const rot = (p: Pt, deg: number, inverse = false): Pt => {
  const a = (inverse ? -deg : deg) * Math.PI / 180;
  const dx = p.x - ROOT.x, dy = p.y - ROOT.y;
  return { x: ROOT.x + dx * Math.cos(a) - dy * Math.sin(a), y: ROOT.y + dx * Math.sin(a) + dy * Math.cos(a) };
};

export default function GentleGardenPage() {
  const fit = useGameFit('gentle-garden');
  const tier = fit.tier;
  const [phase, setPhase] = useState<Phase>('intro');
  const [level, setLevel] = useState(1);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('gentle-garden', fit.startLevel)); }, [fit.startLevel]);
  const plan = useMemo(() => gardenPlan(level, tier, fit.look.pathTolerance), [level, tier, fit.look.pathTolerance]);
  const shape = useMemo(() => shapeFor(level), [level]);
  const scene = sceneFor(level);
  const pet = usePlayPet();
  const { layer: burstLayer, fire } = useBursts();

  const [noel, setNoel] = useState({ line: '', key: 0 });
  const [earned, setEarned] = useState(0);
  const [kailiaClaps, setKailiaClaps] = useState(0);

  const [initial] = useState(makeSim);
  const sim = useRef(initial);
  const [view, setView] = useState(() => snap(initial));
  const phaseRef = useRef<Phase>('intro');
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  const planRef = useRef<GardenPlan>(plan);
  useEffect(() => { planRef.current = plan; }, [plan]);

  const fieldRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(el.clientWidth / FIELD_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  const log = useCallback((kind: string, extra: Record<string, unknown> = {}) => {
    const m = sim.current;
    m.events.push({ kind, t: Math.round(m.real * 1000), ...extra });
  }, []);
  const say = useCallback((line: string) => { setNoel(n => ({ line, key: n.key + 1 })); }, []);

  const swayDeg = (m: { t: number; wobbleAt: number }) => {
    const wob = m.t - m.wobbleAt;
    const extra = wob >= 0 && wob < 0.4 ? 3 * Math.sin((wob / 0.4) * Math.PI * 3) * (1 - wob / 0.4) : 0;
    return 2 * Math.sin(2 * Math.PI * m.t) + extra;
  };

  function startGame() {
    const m = sim.current;
    const rand = gardenRandom(level);
    m.rand = rand;
    Object.assign(m, {
      t: 0, real: 0, slowUntil: -1, phaseAt: 0, pending: [], pieces: [], leaves: [], popups: [], fruits: [], sparkles: [], trail: [],
      stroke: null, forceGold: false, pace: 1, wobbleAt: -9, tally: 0, streak: 0, insideRow: 0, assist: 0, lastClean: 0, hint: -1,
      nextFruit: 2.5, goldenDone: false, goldenNext: 0, kailiaAt: -9, noelCheerUntil: -9, clearedAt: 0, flowers: [], tidyNext: 0,
      events: [], maxStep: 0,
      m: { clean: 0, close: 0, inside: 0, strokes: 0, fruits: 0, golden: 0, crits: 0, offsets: [], startedAt: Date.now() },
    });
    m.grow = new Map(); m.regrow = new Map();
    const id = () => m.nextId++;
    // a row of three to start (one long sweep trims them all), then singles
    const row = growSprigs(shape, [], 3, plan, rand, id, true);
    m.sprigs = [...row, ...growSprigs(shape, row, Math.max(0, plan.sprigs - row.length), plan, rand, id)];
    m.sprigs.forEach((s, i) => m.grow.set(s.id, -i * 0.08));
    const sp = shapePercent(m.sprigs, plan);
    m.shown = sp; m.from = sp; m.to = sp; m.tweenAt = 0;
    say(`${SCENE_LINES[scene.id]} ${SHAPE_LINES[shape.id]} ${HOW_LINE}`);
    setKailiaClaps(0);
    setPhase('play');
    log('start', { level, scene: scene.id, shape: shape.id, target: plan.target });
  }

  // ── a cut ──
  const cutSprig = useCallback((sp: Sprig, kind: CutKind, d: number, at: Pt) => {
    const m = sim.current;
    const deg = swayDeg(m);
    const worldAt = rot(at, deg);
    const outFrom = kind === 'close' ? d : 0;
    const tipTree = { x: sp.b.x + sp.n.x * sp.len, y: sp.b.y + sp.n.y * sp.len };
    const fromTree = { x: sp.b.x + sp.n.x * outFrom, y: sp.b.y + sp.n.y * outFrom };
    const fromW = rot(fromTree, deg), tipW = rot(tipTree, deg);
    const pieceLen = Math.max(6, sp.len - outFrom);
    m.pieces.push({
      id: m.nextId++, x: fromW.x, y: fromW.y, vx: sp.n.x * 50, vy: -60 + sp.n.y * 30, rot: 0, vr: (sp.n.x >= 0 ? 1 : -1) * 160,
      len: pieceLen, ang: Math.atan2(tipW.y - fromW.y, tipW.x - fromW.x) * 180 / Math.PI, born: m.t, landed: -1,
    });
    // a burst of 6 leaves where it was cut
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.5;
      m.leaves.push({ id: m.nextId++, x: worldAt.x, y: worldAt.y, vx: Math.cos(a) * (70 + i * 9), vy: Math.sin(a) * 90 - 20, rot: i * 60, vr: (i % 2 ? 1 : -1) * 300, born: m.t, gold: false });
    }
    sfx.snip();
    m.m.offsets.push(Math.round(d * 10) / 10);
    if (kind === 'clean') {
      m.sprigs = m.sprigs.filter(s => s.id !== sp.id);
      m.pending.push(m.t + 1.0);
      m.tally += STARS.clean; m.streak += 1; m.insideRow = 0; m.lastClean = m.t; m.hint = -1;
      m.m.clean += 1;
      m.popups.push({ id: m.nextId++, x: worldAt.x, y: worldAt.y - 8, text: '+1', kind: 'plus', born: m.real });
      sfx.chime();
      m.kailiaAt = m.real; setKailiaClaps(c => c + 1); log('clap');
      log('clean', { d });
      if (m.streak % STREAK_EVERY === 0) {
        m.tally += STARS.streak;
        m.popups.push({ id: m.nextId++, x: worldAt.x, y: Math.min(FIELD_H - 120, worldAt.y + 50), text: `Streak ${m.streak}`, kind: 'streak', born: m.real });
        m.noelCheerUntil = m.real + 1.3;
        sfx.streak();
        say(STREAK_LINE);
        log('streak', { n: m.streak });
        log('thumbs');
      } else if (m.m.clean % 4 === 1) say(CLEAN_LINES[Math.floor(m.m.clean / 4) % CLEAN_LINES.length]);
    } else if (kind === 'close') {
      sp.len = stubAfter(sp, d);
      m.streak = 0; m.insideRow = 0;
      m.m.close += 1;
      m.wobbleAt = m.t;
      m.popups.push({ id: m.nextId++, x: worldAt.x, y: worldAt.y - 8, text: 'Close cut', kind: 'close', born: m.real });
      sfx.close();
      say(CLOSE_LINES[0]);
      log('close', { d }); log('wobble');
    } else {
      // inside the line: nothing lost, the sprig grows right back
      m.regrow.set(sp.id, { born: m.t, from: 0 });
      m.streak = 0; m.insideRow += 1;
      m.m.inside += 1;
      if (m.insideRow >= 2) m.assist = Math.min(14, m.assist + 6);
      m.popups.push({ id: m.nextId++, x: worldAt.x, y: worldAt.y - 8, text: 'Try again', kind: 'soft', born: m.real });
      sfx.inside();
      say(INSIDE_LINES[0]);
      m.kailiaAt = m.real; setKailiaClaps(c => c + 1); log('clap');
      log('inside', { d }); log('regrow');
    }
  }, [log, say]);

  const sliceFruit = useCallback((f: Fruit, at: Pt) => {
    const m = sim.current;
    m.fruits = m.fruits.filter(x => x.id !== f.id);
    const px = (at.x / FIELD_W) * 100, py = (at.y / FIELD_H) * 100;
    if (f.golden) {
      m.tally += STARS.jackpot;
      m.m.golden += 1;
      m.popups.push({ id: m.nextId++, x: at.x, y: at.y - 10, text: 'Jackpot +25', kind: 'jackpot', born: m.real });
      fire(px, py, [GOLDEN, '#FFFFFF', '#FFE9A8', LANTERN], 18, 90);
      m.slowUntil = m.real + 0.3;
      sfx.golden();
      say(JACKPOT_LINE);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        m.leaves.push({ id: m.nextId++, x: at.x, y: at.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120 - 60, rot: i * 30, vr: 400, born: m.t, gold: true });
      }
      log('jackpot'); log('confetti'); log('slowmo');
    } else {
      m.tally += STARS.fruit;
      m.m.fruits += 1;
      m.popups.push({ id: m.nextId++, x: at.x, y: at.y - 10, text: '+1', kind: 'plus', born: m.real });
      fire(px, py, ['#FFE066', '#FFFFFF', '#FF9EC7'], 10, 50);
      sfx.fruit();
      log('fruit');
    }
  }, [fire, log, say]);

  // ── the finger ──
  const toField = (e: { clientX: number; clientY: number }): Pt => {
    const r = fieldRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * FIELD_W, y: ((e.clientY - r.top) / r.height) * FIELD_H };
  };
  const addPoint = useCallback((q: Pt) => {
    const m = sim.current;
    const st = m.stroke;
    if (!st || phaseRef.current !== 'play') return;
    const p = st.pts[st.pts.length - 1];
    st.pts.push(q);
    m.trail.push({ ...q, at: m.real });
    if (!p) return;
    const seg = Math.hypot(q.x - p.x, q.y - p.y);
    if (seg < 0.5) return;
    st.len += seg;
    // the tree sways, so the line is judged where the tree really is now
    const deg = swayDeg(m);
    const tp = rot(p, deg, true), tq = rot(q, deg, true);
    const pl = { ...planRef.current, insideTol: planRef.current.insideTol + m.assist };
    for (const sp of [...m.sprigs]) {
      if (st.cut.has(sp.id) || m.regrow.has(sp.id) || (m.grow.get(sp.id) ?? 1) < 0.5) continue;
      const res = judgeCut(sp, tp, tq, pl);
      if (!res) continue;
      st.cut.add(sp.id);
      if (res.kind === 'clean') st.clean += 1; else st.other += 1;
      cutSprig(sp, res.kind, res.d, res.at);
    }
    for (const f of [...m.fruits]) {
      const c = fruitPos(f, m.t);
      if (slicesFruit(p, q, c, (f.golden ? 22 : 18))) sliceFruit(f, c);
    }
  }, [cutSprig, sliceFruit]);

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'play') return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ }
    const m = sim.current;
    const q = toField(e);
    m.stroke = { pts: [q], len: 0, cut: new Set(), clean: 0, other: 0 };
    m.trail.push({ ...q, at: m.real });
    m.m.strokes += 1;
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!sim.current.stroke) return;
    const list = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [];
    if (list.length) list.forEach(ev => addPoint(toField(ev))); else addPoint(toField(e));
  };
  const onUp = () => {
    const m = sim.current;
    const st = m.stroke;
    m.stroke = null;
    if (!st || phaseRef.current !== 'play') return;
    if (isCritical(st.clean, st.other, st.len)) {
      m.tally += STARS.critical;
      m.m.crits += 1;
      const mid = st.pts[Math.floor(st.pts.length / 2)];
      m.popups.push({ id: m.nextId++, x: mid.x, y: Math.max(60, mid.y - 56), text: 'Critical +10', kind: 'crit', born: m.real });
      m.sparkles.push({ id: m.nextId++, pts: st.pts.slice(), born: m.real });
      sfx.crit();
      say(CRIT_LINE);
      log('critical'); log('sparkle-trail');
    }
  };

  function finish() {
    const m = sim.current;
    if (phaseRef.current === 'cleared') return;
    phaseRef.current = 'cleared';
    m.clearedAt = m.real;
    // flowers open one by one over 800 ms
    m.flowers = bloomSpots(shape, level).map((f, i, all) => ({ ...f, at: m.real + (i * 0.8) / Math.max(1, all.length - 1) }));
    const gave = Math.max(10, m.tally);
    const mm = m.m;
    const cuts = mm.clean + mm.close + mm.inside;
    logQuestMetric('fine motor', 'gentle-garden', {
      level,
      accuracy: Math.round((mm.clean / Math.max(1, cuts)) * 100),
      attempts: mm.strokes,
      cleanCuts: mm.clean, closeCuts: mm.close, insideCuts: mm.inside,
      avgOffset: mm.offsets.length ? Math.round((mm.offsets.reduce((a, b) => a + Math.abs(b), 0) / mm.offsets.length) * 10) / 10 : 0,
      longCuts: mm.crits, fruits: mm.fruits + mm.golden,
      totalMs: Date.now() - mm.startedAt,
    });
    awardStarlight(gave);
    recordGameLevel('gentle-garden', level, roundEase(mm.close + mm.inside, Math.max(4, mm.clean)));
    setEarned(gave);
    sfx.clear();
    say(CLEAR_LINE);
    log('cleared'); log('bloom'); log('confetti-rain'); log('count-up');
    setPhase('cleared');
  }

  // ── the clock ──
  useEffect(() => {
    if (phase === 'intro') return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const m = sim.current;
      const p = planRef.current;
      const realDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      m.real += realDt;
      const slow = m.real < m.slowUntil;
      const dt = realDt * (slow ? 0.5 : 1) * m.pace;
      m.t += dt;
      const ph = phaseRef.current;

      // new sprouts grow where a sprig was trimmed (while playing)
      if (ph === 'play') {
        const due = m.pending.filter(at => at <= m.t);
        if (due.length) {
          m.pending = m.pending.filter(at => at > m.t);
          const id = () => m.nextId++;
          const room = p.sprigs - m.sprigs.length;
          // there is always a row to sweep along for a Critical, now and then two
          const rowOn = m.sprigs.some(x => x.row != null);
          const row = room >= 3 && (!rowOn || m.rand() < 0.3);
          const made = growSprigs(shape, m.sprigs, row ? 3 : Math.min(room, due.length), p, m.rand, id, row);
          made.forEach(s => m.grow.set(s.id, 0));
          m.sprigs.push(...made);
          if (row) m.pending.splice(0, 2);
        }
      }
      // grow and regrow (600 ms)
      for (const [id, g] of m.grow) {
        const v = g + dt / 0.6;
        if (v >= 1) m.grow.delete(id); else m.grow.set(id, v);
      }
      for (const [id, r] of m.regrow) if (m.t - r.born >= 0.6) m.regrow.delete(id);

      // falling pieces: a small bounce, then they fade
      for (const pc of m.pieces) {
        pc.vy += 620 * dt; pc.x += pc.vx * dt; pc.y += pc.vy * dt; pc.rot += pc.vr * dt;
        if (pc.y > GROUND_Y + 8 && pc.vy > 0) {
          pc.y = GROUND_Y + 8;
          if (pc.landed < 0) { pc.vy *= -0.38; pc.vx *= 0.5; pc.vr *= 0.4; pc.landed = m.t; } else { pc.vy = 0; pc.vx *= 0.9; pc.vr = 0; }
        }
      }
      m.pieces = m.pieces.filter(pc => pc.landed < 0 || m.t - pc.landed < 0.9);
      for (const lf of m.leaves) { lf.vy += 260 * dt; lf.vx *= 0.985; lf.x += lf.vx * dt; lf.y += lf.vy * dt; lf.rot += lf.vr * dt; }
      m.leaves = m.leaves.filter(lf => m.t - lf.born < 1.1);
      m.popups = m.popups.filter(pp => m.real - pp.born < (pp.kind === 'jackpot' || pp.kind === 'crit' ? 1.1 : 0.72));
      m.sparkles = m.sparkles.filter(s => m.real - s.born < 0.5);
      m.trail = m.trail.filter(tp => m.real - tp.at < 0.3);

      // fruit drifts across, bobbing; now and then a golden one
      if (ph === 'play' && m.t >= m.nextFruit) {
        m.nextFruit = m.t + p.fruitEvery * (0.8 + m.rand() * 0.5);
        const wantGold = !m.goldenDone && m.tally >= p.target * 0.35 && m.t >= m.goldenNext;
        const golden = m.forceGold || wantGold || (!m.goldenDone && m.rand() < 0.05);
        m.forceGold = false;
        if (golden || m.fruits.length < 2) {
          const fromLeft = m.rand() < 0.5;
          m.fruits.push({ id: m.nextId++, x: fromLeft ? -24 : FIELD_W + 24, y0: 70 + m.rand() * 170, vx: (fromLeft ? 1 : -1) * p.fruitSpeed * (golden ? 0.8 : 1), golden, born: m.t });
          if (golden) { m.goldenDone = true; log('golden-shown'); }
        }
      }
      for (const f of m.fruits) f.x += f.vx * dt * (phaseRef.current === 'play' ? 1 : 3);
      const gone = m.fruits.filter(f => f.x < -40 || f.x > FIELD_W + 40);
      if (gone.some(f => f.golden)) { m.goldenDone = false; m.goldenNext = m.t + 8; }
      m.fruits = m.fruits.filter(f => !gone.includes(f));

      // a hint when the trimming is slow
      if (ph === 'play' && m.hint < 0 && m.t - m.lastClean > (p.cleanTol > 18 ? 5 : 8) && m.sprigs.length) {
        const pick = m.sprigs.find(s => !m.grow.has(s.id) && !m.regrow.has(s.id));
        if (pick) { m.hint = pick.id; say(HINT_LINE); log('hint'); }
      }
      if (m.hint >= 0 && !m.sprigs.some(s => s.id === m.hint)) m.hint = -1;

      // the level is won: tidy the last sprigs, then bloom
      if (ph === 'play' && m.tally >= p.target && !m.stroke) {
        phaseRef.current = 'tidy';
        setPhase('tidy');
        m.tidyNext = m.t + 0.25;
        m.pending = [];
        log('target-reached');
      }
      if (phaseRef.current === 'tidy' && m.t >= m.tidyNext) {
        const sp = m.sprigs[0];
        if (sp) {
          const d = 0;
          const at = { x: sp.b.x, y: sp.b.y };
          // a gentle snip for each, no starlight
          const deg = swayDeg(m);
          const tipW = rot({ x: sp.b.x + sp.n.x * sp.len, y: sp.b.y + sp.n.y * sp.len }, deg), fromW = rot(at, deg);
          m.pieces.push({ id: m.nextId++, x: fromW.x, y: fromW.y, vx: sp.n.x * 40, vy: -40, rot: 0, vr: 120, len: sp.len - d, ang: Math.atan2(tipW.y - fromW.y, tipW.x - fromW.x) * 180 / Math.PI, born: m.t, landed: -1 });
          m.sprigs = m.sprigs.slice(1);
          m.grow.delete(sp.id); m.regrow.delete(sp.id);
          sfx.snip();
          m.tidyNext = m.t + 0.16;
        } else if (!m.pieces.some(pc => pc.landed < 0)) {
          finish();
        }
      }

      // Shape %: counts toward the new value over 600 ms (easeOut), never a jump
      const target = shapePercent(m.sprigs.map(s => ({ len: s.len * (m.grow.get(s.id) ?? 1) * regrowShare(m, s.id) })), p);
      if (target !== m.to) { m.from = m.shown; m.to = target; m.tweenAt = m.real; }
      const before = m.shown;
      m.shown = m.from + (m.to - m.from) * easeOut((m.real - m.tweenAt) / 0.6);
      // the robot checks no frame moves it more than a small share of the way
      // (a jump would cover it all at once; a frame the device drops doesn't count)
      const span = Math.abs(m.to - m.from);
      if (realDt <= 0.034 && span >= 1) m.maxStep = Math.max(m.maxStep, Math.abs(m.shown - before) / span);

      setView(snap(m));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one clock per level; reads everything from refs
  }, [phase === 'intro', shape]);

  // the robot players (tests/) read the garden from here; nothing for real players
  useEffect(() => {
    testHook('gentle-garden', {
      state: () => {
        const m = sim.current;
        const deg = swayDeg(m);
        return {
          phase: phaseRef.current, level, target: planRef.current.target, tally: m.tally,
          shown: m.shown, shape: m.to, maxStep: m.maxStep, timeScale: m.real < m.slowUntil ? 0.5 : 1, deg,
          sprigs: m.sprigs.filter(s => !m.grow.has(s.id) && !m.regrow.has(s.id)).map(s => ({ id: s.id, b: rot(s.b, deg), n: rotN(s.n, deg), len: s.len, row: s.row ?? null })),
          fruits: m.fruits.map(f => ({ id: f.id, golden: f.golden, ...fruitPos(f, m.t), vx: f.vx })),
          plan: planRef.current, events: m.events,
        };
      },
      // a robot's swipe takes 0.2–0.5 s to arrive on a busy check machine (a
      // finger's is instant), so the cutting robot plays the sway in slow motion
      pace: (f: number) => { sim.current.pace = f; },
      golden: () => { const m = sim.current; m.forceGold = true; m.nextFruit = m.t; },
    });
  }, [level]);

  // ── what to draw this frame ──
  const m = view;
  const deg = swayDeg(m);
  const playing = phase !== 'intro';
  const cleared = phase === 'cleared';
  const sinceClear = m.real - m.clearedAt;
  const shownPct = Math.round(m.shown);
  const golden = shownPct >= 90;
  const kailiaMood: Mood = m.real - m.kailiaAt < 0.45 ? 'clap' : 'idle';
  const noelCheer = m.real < m.noelCheerUntil || (cleared && sinceClear > 0.3 && sinceClear < 2.2);
  const hintSprig = m.sprigs.find(s => s.id === m.hint);

  return (
    <main className="min-h-screen pb-6 relative overflow-hidden" style={{ background: '#151A33', isolation: 'isolate' }}>
      <style>{GG_CSS}</style>
      <GameBackdrop mode="play" />
      <div data-play-col className="mx-auto px-3 relative" style={{ width: 'min(100%, calc((100dvh - 230px) * 0.769), 34rem)', minWidth: 'min(100%, 300px)' }}>
        <div className="flex items-center justify-between pt-4 pb-2 px-1 relative z-10">
          <Link href="/play" className="kp-back h-11 px-3 inline-flex items-center text-sm font-bold"
            style={{ background: CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 3px 0 ${INK}`, fontFamily: 'var(--ks-display, inherit)' }}>← Map</Link>
          <h1 className="text-xl font-extrabold" style={{ color: CREAM, fontFamily: 'var(--ks-display, inherit)' }}>
            Gentle Garden <span className="text-sm font-bold ml-1" style={{ color: LANTERN }}>Level {level}</span>
          </h1>
          <span className="w-16" />
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Gentle Garden"
              theme={{ bg: 'radial-gradient(130% 85% at 50% 0%, #2B4A3A 0%, #1F2340 55%, #151A33 100%)', accent: '#B7E4A0', accent2: LANTERN }}
              pet={pet}
              story={<><p>
                Our little garden tree grew <strong>wild leaves</strong> all over. A glowing line shows the shape it wants to be.
              </p>
              <p>
                <strong>Draw a line with your finger</strong> right on the glow to trim the wild bits. Gentle hands!
              </p></>}
              extras={<div className="flex items-end justify-center gap-5" style={{ height: 84 }}>
                <MiniTree />
                <span style={{ marginBottom: 30 }}><FruitArt r={16} golden={false} /></span>
                <span style={{ marginBottom: 44 }}><FruitArt r={14} golden /></span>
              </div>}
              levels={<LevelPath gameId="gentle-garden" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Let&apos;s trim!</>}
              onStart={startGame}
              footer={<SkillIntro gameId="gentle-garden" />}
            />
          </div>
        )}

        {playing && (
          <>
            {/* Shape % and the level's starlight */}
            <div className="flex items-stretch gap-2 mb-2" data-gg-hud>
              <div data-gg-shape={shownPct} data-gold={golden ? '1' : '0'} className="flex-1 px-3 py-1.5" style={{
                background: golden ? '#3A2E12' : 'rgba(255,247,230,0.1)', border: `2px solid ${golden ? GOLDEN : 'rgba(255,247,230,0.35)'}`, borderRadius: LEAF_S,
                boxShadow: golden ? `0 0 14px ${GOLDEN}88` : undefined, transition: 'background 0.4s, border-color 0.4s, box-shadow 0.4s',
              }}>
                <div className="flex items-baseline justify-between" style={{ fontFamily: 'var(--ks-display, inherit)' }}>
                  <span className="text-xs font-bold" style={{ color: golden ? GOLDEN : '#CFE9C4' }}>Shape</span>
                  <span className="text-lg font-extrabold tabular-nums" style={{ color: golden ? GOLDEN : CREAM, textShadow: golden ? `0 0 8px ${GOLDEN}` : undefined }}>{shownPct}%</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,0.35)' }}>
                  <div className="h-full rounded-full" style={{ width: `${m.shown}%`, background: golden ? `linear-gradient(90deg, ${LANTERN}, ${GOLDEN})` : 'linear-gradient(90deg, #6FBF5A, #B7E4A0)' }} />
                </div>
              </div>
              <div data-gg-tally={m.tally} className="flex-1 px-3 py-1.5" style={{ background: 'rgba(255,247,230,0.1)', border: '2px solid rgba(255,247,230,0.35)', borderRadius: LEAF_S }}>
                <div className="flex items-center justify-between gap-1" style={{ fontFamily: 'var(--ks-display, inherit)' }}>
                  <StarIcon size={18} />
                  <span className="text-lg font-extrabold tabular-nums" style={{ color: CREAM }}>{Math.min(m.tally, plan.target)} <span className="text-sm" style={{ color: '#CFC6B4' }}>/ {plan.target}</span></span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,0.35)' }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (m.tally / plan.target) * 100)}%`, background: `linear-gradient(90deg, ${LANTERN}, ${GOLDEN})`, transition: 'width 0.5s ease-out' }} />
                </div>
              </div>
            </div>

            <div ref={fieldRef} data-play-field data-gg-field data-phase={phase} data-scene={scene.id} data-shape-id={shape.id}
              onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp}
              className="relative w-full overflow-hidden select-none"
              style={{ aspectRatio: `${FIELD_W} / ${FIELD_H}`, touchAction: 'none', cursor: 'crosshair', borderRadius: '26px 8px 26px 8px',
                border: `3px solid ${INK}`, boxShadow: `0 6px 0 ${INK}` } as CSSProperties}>
              <svg viewBox={`0 0 ${FIELD_W} ${FIELD_H}`} className="absolute inset-0 w-full h-full" aria-hidden="true">
                <SceneBack scene={scene.id} />
                {/* the tree sways gently around its root */}
                <g transform={`rotate(${deg.toFixed(3)} ${ROOT.x} ${ROOT.y})`}>
                  <Tree shape={shape} />
                  <Shimmer shape={shape} scene={scene.id} />
                  {m.sprigs.map(s => {
                    const g = m.grow.get(s.id);
                    const r = m.regrow.get(s.id);
                    const share = (g == null ? 1 : easeOut(Math.max(0, g))) * (r ? easeOut((m.t - r.born) / 0.6) : 1);
                    return <SprigArt key={s.id} s={s} share={share} glow={r ? 1 - (m.t - r.born) / 0.6 : 0} hint={hintSprig?.id === s.id} />;
                  })}
                  {hintSprig && <HintCut s={hintSprig} />}
                  {/* the glowing shape to match */}
                  <TargetLine shape={shape} done={cleared} />
                  {cleared && m.flowers.map((f, i) => {
                    const a = m.real - f.at;
                    if (a < 0) return null;
                    return <FlowerArt key={i} x={f.x} y={f.y} s={easeOutBack(a / 0.35)} hue={f.hue} />;
                  })}
                </g>
                <Pot scene={scene.id} />
                {/* cut pieces fall with a little bounce */}
                {m.pieces.map(pc => (
                  <g key={pc.id} transform={`translate(${pc.x.toFixed(1)} ${pc.y.toFixed(1)}) rotate(${(pc.ang + pc.rot).toFixed(1)})`}
                    opacity={pc.landed < 0 ? 1 : Math.max(0, 1 - (m.t - pc.landed) / 0.9)}>
                    <PieceArt len={pc.len} />
                  </g>
                ))}
                {m.leaves.map(lf => (
                  <g key={lf.id} transform={`translate(${lf.x.toFixed(1)} ${lf.y.toFixed(1)}) rotate(${lf.rot.toFixed(0)})`} opacity={Math.max(0, 1 - (m.t - lf.born) / 1.1)}>
                    <path d="M0 -5 Q4 0 0 5 Q-4 0 0 -5Z" fill={lf.gold ? GOLDEN : '#8FD07A'} stroke={lf.gold ? '#B7791F' : '#2D5A2E'} strokeWidth="0.8" />
                  </g>
                ))}
                {/* floating fruit: never still */}
                {m.fruits.map(f => {
                  const c = fruitPos(f, m.t);
                  return <g key={f.id} data-gg-fruit={f.golden ? 'golden' : 'plain'} transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`}><FruitArt r={f.golden ? 17 : 14} golden={f.golden} svg /></g>;
                })}
                <Weather scene={scene.id} front />
                {/* the trim line, fading 300 ms behind the fingertip */}
                <TrailArt pts={m.trail} now={m.real} />
                {m.sparkles.map(sp => <GoldTrail key={sp.id} pts={sp.pts} age={(m.real - sp.born) / 0.5} />)}
                {cleared && sinceClear < 1.5 && <ConfettiRain age={sinceClear} />}
              </svg>

              {/* level name as it starts */}
              {phase === 'play' && m.real < 2.6 && (
                <div className="absolute left-0 right-0 text-center pointer-events-none" style={{ top: '30%', opacity: m.real < 0.3 ? m.real / 0.3 : m.real > 2.1 ? Math.max(0, (2.6 - m.real) / 0.5) : 1 }}>
                  <div className="text-xs font-bold" style={{ color: '#E9E1CF' }}>Level {level}</div>
                  <div className="text-3xl font-extrabold" style={{ color: CREAM, fontFamily: 'var(--ks-display, inherit)', textShadow: `0 3px 0 ${INK}, 0 0 14px rgba(0,0,0,0.6)` }}>{scene.name}</div>
                  <div className="text-sm font-bold" style={{ color: GOLDEN, textShadow: `0 2px 0 ${INK}` }}>Gather {plan.target} starlight</div>
                </div>
              )}

              {/* popups: +1, Close cut, Critical, Streak, Jackpot */}
              {m.popups.map(pp => {
                const a = popupAt((m.real - pp.born) * 1000 * (pp.kind === 'jackpot' || pp.kind === 'crit' ? 0.65 : 1));
                const big = pp.kind === 'jackpot' || pp.kind === 'crit';
                const color = big ? GOLDEN : pp.kind === 'streak' ? '#FFE9A8' : pp.kind === 'close' || pp.kind === 'soft' ? '#D7F5C8' : CREAM;
                return (
                  <div key={pp.id} data-gg-popup={pp.kind} className="absolute pointer-events-none text-center" style={{
                    left: `${(Math.max(big ? 105 : 50, Math.min(FIELD_W - (big ? 105 : 50), pp.x)) / FIELD_W) * 100}%`, top: `${(pp.y / FIELD_H) * 100}%`,
                    transform: `translate(-50%, calc(-50% - ${a.rise}px))`, opacity: a.opacity, zIndex: 20,
                    fontFamily: 'var(--ks-display, inherit)', whiteSpace: 'nowrap',
                  }}>
                    <div style={{ fontSize: big ? 30 : 22, fontWeight: 800, color, textShadow: `0 2px 0 ${INK}, 0 0 3px ${INK}, 0 0 12px ${big ? GOLDEN : 'rgba(0,0,0,0.5)'}` }}>{pp.text}</div>
                    {pp.kind === 'streak' && <div className="flex justify-center gap-1 mt-0.5">{[0, 1, 2].map(i => <StarIcon key={i} size={14} />)}</div>}
                  </div>
                );
              })}

              {/* Kailia and Noel watch from the side of the garden */}
              <div data-actor="Kailia" data-mood={kailiaMood} className="absolute pointer-events-none" style={{ left: '1%', bottom: `${((FIELD_H - 492) / FIELD_H) * 100}%`, width: 84 * k, zIndex: 8 }}>
                <div className={`gg-bob ${kailiaMood === 'clap' ? (kailiaClaps % 2 ? 'gg-clap' : 'gg-clap2') : ''}`}>
                  <LiveCharacter character="kailia" src={CHARACTER_IMAGES.kailia.happy!} size={84 * k} mood="calm" rig={KAILIA_CLAP} pokeKey={kailiaClaps} />
                </div>
              </div>
              <div data-actor="noel" data-mood={noelCheer ? 'thumbs-up' : 'idle'} className="absolute pointer-events-none" style={{ right: '1%', bottom: `${((FIELD_H - 494) / FIELD_H) * 100}%`, width: 94 * k, height: 94 * 1.2 * k, zIndex: 8 }}>
                <div className="gg-bob2 absolute inset-0" style={{ opacity: noelCheer ? 0 : 1 }}>
                  <LiveCharacter character="noel" src={CHARACTER_IMAGES.noel.happy!} size={94 * k} mood="calm" rig={NOEL_SCARF} />
                </div>
                {/* his big cheer (his own drawn cheer picture) on a streak */}
                <div aria-hidden={!noelCheer} className={noelCheer ? 'gg-cheer absolute inset-0' : 'absolute inset-0'} style={{
                  opacity: noelCheer ? 1 : 0, backgroundImage: `url(${characterArt('noel', 'cheer')})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%',
                }} />
              </div>
              {burstLayer}
            </div>

            {/* Noel's words, pointing up at him */}
            {!cleared && (
              <div className="relative mt-3">
                <span aria-hidden="true" className="absolute" style={{ right: '9%', top: -9, width: 0, height: 0, borderLeft: '9px solid transparent', borderRight: '9px solid transparent', borderBottom: `10px solid ${INK}` }} />
                <div key={noel.key} data-read-aloud className="px-3 py-2 text-lg font-bold" style={{ background: CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: '18px 6px 18px 6px', boxShadow: `0 4px 0 ${INK}` }}>
                  {noel.line}
                </div>
              </div>
            )}

            {cleared && (
              <div data-testid="game-finish" data-game-finish="" data-gg-cleared className="mt-3 px-3 py-2.5" style={{ background: CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: '22px 6px 22px 6px', boxShadow: `0 5px 0 ${INK}` }}>
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0 text-center">
                    <div className="text-xs font-bold" style={{ color: '#6B5E4A' }}>{scene.name}, level {level}</div>
                    <div data-gg-cleared-title className="text-4xl font-extrabold leading-tight" style={{ fontFamily: 'var(--ks-display, inherit)', transform: `scale(${easeOutBack(sinceClear / 0.4).toFixed(3)})` }}>Cleared.</div>
                    <div className="flex items-center justify-center gap-1.5">
                      <StarIcon size={26} />
                      <span data-gg-count className="text-3xl font-extrabold tabular-nums" style={{ fontFamily: 'var(--ks-display, inherit)' }}>{Math.round(earned * easeOut(sinceClear / 1))}</span>
                      <span className="text-sm font-bold" style={{ color: '#6B5E4A' }}>starlight</span>
                    </div>
                  </div>
                  <div className="overflow-hidden py-1.5 px-1 shrink-0">
                    <div data-gg-next className="flex flex-col gap-2.5" style={{ transform: `translateY(${(1 - easeOut((sinceClear - 1) / 0.3)) * 120}%)`, opacity: sinceClear < 1 ? 0 : 1 }}>
                      <button type="button" className="h-12 px-4 text-lg font-extrabold whitespace-nowrap" onClick={() => { setLevel(levelAfter('gentle-garden', level)); setPhase('intro'); }}
                        style={{ background: LANTERN, color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 4px 0 ${INK}`, fontFamily: 'var(--ks-display, inherit)' }}>Next level →</button>
                      <Link href="/play" className="h-11 px-3 inline-flex items-center justify-center font-bold text-sm whitespace-nowrap" style={{ background: '#FFFFFF', color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 3px 0 ${INK}`, fontFamily: 'var(--ks-display, inherit)' }}>Back to the map</Link>
                    </div>
                  </div>
                </div>
                <p data-read-aloud className="text-sm font-bold mt-1.5 text-center">{CLEAR_LINE}</p>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function makeSim() {
  return {
    t: 0, real: 0, slowUntil: -1, phaseAt: 0,
    sprigs: [] as Sprig[], grow: new Map<number, number>(), regrow: new Map<number, { born: number; from: number }>(),
    pending: [] as number[], nextId: 1,
    pieces: [] as Piece[], leaves: [] as Leaf[], popups: [] as Popup[], fruits: [] as Fruit[], sparkles: [] as Sparkle[],
    trail: [] as (Pt & { at: number })[],
    stroke: null as null | { pts: Pt[]; len: number; cut: Set<number>; clean: number; other: number },
    wobbleAt: -9, tally: 0, streak: 0, insideRow: 0, assist: 0, lastClean: 0, hint: -1,
    nextFruit: 2.5, goldenDone: false, goldenNext: 0, forceGold: false, rand: gardenRandom(1),
    pace: 1, // 1 for every player; only the robot slows the garden (its swipes arrive late)
    shown: 0, from: 0, to: 0, tweenAt: 0,
    kailiaAt: -9, noelCheerUntil: -9, clearedAt: 0, flowers: [] as Flower[], tidyNext: 0,
    events: [] as GameEvent[], maxStep: 0,
    m: { clean: 0, close: 0, inside: 0, strokes: 0, fruits: 0, golden: 0, crits: 0, offsets: [] as number[], startedAt: 0 },
  };
}
type Sim = ReturnType<typeof makeSim>;
/** what the screen draws: a copy of the garden, made every frame */
function snap(m: Sim): Sim {
  return {
    ...m,
    sprigs: m.sprigs.map(x => ({ ...x })), grow: new Map(m.grow), regrow: new Map(m.regrow),
    pieces: m.pieces.map(x => ({ ...x })), leaves: m.leaves.map(x => ({ ...x })), popups: m.popups.slice(), fruits: m.fruits.map(x => ({ ...x })),
    sparkles: m.sparkles.slice(), trail: m.trail.slice(), flowers: m.flowers.slice(),
  };
}

const rotN = (n: Pt, deg: number): Pt => { const a = deg * Math.PI / 180; return { x: n.x * Math.cos(a) - n.y * Math.sin(a), y: n.x * Math.sin(a) + n.y * Math.cos(a) }; };

// the fruit's spot now: drifting across, bobbing 6 px over 2 s
function fruitPos(f: Fruit, t: number): Pt {
  return { x: f.x, y: f.y0 + 3 * Math.sin((2 * Math.PI * (t - f.born)) / 2) };
}
// how far a regrowing sprig is back (0 → 1 over 600 ms)
function regrowShare(m: { t: number; regrow: Map<number, { born: number }> }, id: number) {
  const r = m.regrow.get(id);
  return r ? easeOut((m.t - r.born) / 0.6) : 1;
}

// where the flowers open on the finished tree
function bloomSpots(shape: TreeShape, level: number): Omit<Flower, 'at'>[] {
  const rand = gardenRandom(level + 100);
  const hues = ['#F9A8C9', '#FFF7E6', '#FBCFE8', '#FFD58A'];
  const out: Omit<Flower, 'at'>[] = [];
  shape.pads.forEach(p => {
    const n = Math.max(3, Math.round((p.rx * p.ry) / 900));
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, r = 0.25 + rand() * 0.6;
      out.push({ x: p.cx + Math.cos(a) * p.rx * r, y: p.cy + Math.sin(a) * p.ry * r, hue: hues[out.length % hues.length] });
    }
  });
  return out.slice(0, 12);
}

const GG_CSS = `
@keyframes gg-pulse { from { opacity: 0.6 } to { opacity: 1 } }
.gg-pulse { animation: gg-pulse 1.5s ease-in-out infinite alternate; }
@keyframes gg-shimmer { 0%, 100% { opacity: 0.15 } 50% { opacity: 0.9 } }
.gg-shimmer { animation: gg-shimmer 2.2s ease-in-out infinite; }
@keyframes gg-bob { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-3px) } }
.gg-bob { animation: gg-bob 2.4s ease-in-out infinite; transform-origin: 50% 100%; }
.gg-bob2 { animation: gg-bob 2.1s ease-in-out infinite; animation-delay: -0.7s; transform-origin: 50% 100%; }
@keyframes gg-clap { 0%, 50%, 100% { transform: translateY(0) scaleY(1) } 25%, 75% { transform: translateY(2px) scaleY(0.97) } }
@keyframes gg-clap2 { 0%, 50%, 100% { transform: translateY(0) scaleY(1) } 25%, 75% { transform: translateY(2px) scaleY(0.97) } }
.gg-clap { animation: gg-clap 0.4s ease-in-out; transform-origin: 50% 100%; }
.gg-clap2 { animation: gg-clap2 0.4s ease-in-out; transform-origin: 50% 100%; }
@keyframes gg-cheer { 0% { transform: translateY(0) scale(0.92) } 30% { transform: translateY(-14%) scale(1.04) } 55% { transform: translateY(0) scale(0.98) } 75% { transform: translateY(-5%) } 100% { transform: translateY(0) scale(1) } }
.gg-cheer { animation: gg-cheer 0.9s ease-out; transform-origin: 50% 100%; }
@keyframes gg-flicker { 0% { opacity: 0.78 } 18% { opacity: 0.95 } 31% { opacity: 0.85 } 52% { opacity: 1 } 70% { opacity: 0.82 } 86% { opacity: 0.94 } 100% { opacity: 0.78 } }
.gg-flicker { animation: gg-flicker 3.4s ease-in-out infinite; }
@keyframes gg-rain { from { transform: translate(0, -60px) } to { transform: translate(-14px, 560px) } }
.gg-rain { animation: gg-rain 1.1s linear infinite; }
@keyframes gg-splash { 0%, 70%, 100% { opacity: 0; transform: scale(0.4) } 78% { opacity: 0.9; transform: scale(1) } 90% { opacity: 0; transform: scale(1.3) } }
.gg-splash { animation: gg-splash 1.6s ease-out infinite; transform-box: fill-box; transform-origin: 50% 100%; }
@keyframes gg-petal { from { transform: translate(-30px, 0) rotate(0deg) } to { transform: translate(460px, 90px) rotate(540deg) } }
.gg-petal { animation: gg-petal 11s linear infinite; }
@keyframes gg-petal-bob { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(18px) } }
.gg-petal-bob { animation: gg-petal-bob 2.6s ease-in-out infinite; }
@keyframes gg-fruit-glow { from { opacity: 0.45 } to { opacity: 0.85 } }
.gg-fruit-glow { animation: gg-fruit-glow 1s ease-in-out infinite alternate; }
@media (prefers-reduced-motion: reduce) { .gg-rain, .gg-petal, .gg-petal-bob, .gg-splash, .gg-flicker { animation-duration: 0s; animation: none } }
`;

// ── the drawings (original Lantern & Paper art, warm brown outline) ──

const SceneBack = memo(function SceneBack({ scene }: { scene: string }) {
  if (scene === 'moon') return (
    <g>
      <defs>
        <linearGradient id="gg-moon-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#151A33" /><stop offset="0.7" stopColor="#222850" /><stop offset="1" stopColor="#2A2F55" /></linearGradient>
        <radialGradient id="gg-lamp" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#FFD58A" stopOpacity="0.75" /><stop offset="1" stopColor="#FFD58A" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width={FIELD_W} height={FIELD_H} fill="url(#gg-moon-sky)" />
      <circle cx="62" cy="62" r="40" fill="#FFF7E6" opacity="0.08" />
      <circle cx="62" cy="62" r="24" fill="#F6EEDF" opacity="0.85" />
      <circle cx="54" cy="56" r="5" fill="#E6DCC8" opacity="0.7" /><circle cx="70" cy="70" r="3.5" fill="#E6DCC8" opacity="0.7" />
      {[[150, 40], [320, 70], [260, 30], [372, 130], [110, 120]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.4" fill="#FFF7E6" opacity="0.5" />)}
      {/* the courtyard wall */}
      <path d="M0 300 H400 V470 H0Z" fill="#1B2044" />
      {Array.from({ length: 6 }, (_, r) => Array.from({ length: 7 }, (_, c) => (
        <rect key={`${r}-${c}`} x={(c * 62 + (r % 2) * 31) - 20} y={304 + r * 28} width="58" height="24" rx="5" fill="#232A52" opacity="0.8" />
      )))}
      <path d="M-4 296 H404 V306 H-4Z" fill="#2E3566" />
      {/* the stone lantern, glowing */}
      <g transform="translate(352 300)">
        <circle cx="0" cy="-48" r="44" fill="url(#gg-lamp)" className="gg-flicker" />
        <path d="M-20 -78 L0 -92 L20 -78Z" fill="#4A5078" stroke="#3b2416" strokeWidth="2" strokeLinejoin="round" />
        <rect x="-14" y="-78" width="28" height="26" rx="3" fill="#59608A" stroke="#3b2416" strokeWidth="2" />
        <rect x="-8" y="-73" width="16" height="16" rx="2" fill="#FFD58A" className="gg-flicker" />
        <rect x="-5" y="-52" width="10" height="40" fill="#4A5078" stroke="#3b2416" strokeWidth="2" />
        <rect x="-16" y="-14" width="32" height="10" rx="3" fill="#4A5078" stroke="#3b2416" strokeWidth="2" />
      </g>
      <Floor color="#262B4E" line="#30366080" />
    </g>
  );
  if (scene === 'rain') return (
    <g>
      <defs>
        <linearGradient id="gg-rain-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1A2335" /><stop offset="1" stopColor="#2C3A50" /></linearGradient>
        <radialGradient id="gg-paper-lamp" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#FFC56E" stopOpacity="0.6" /><stop offset="1" stopColor="#FFC56E" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width={FIELD_W} height={FIELD_H} fill="url(#gg-rain-sky)" />
      {/* misty garden beyond */}
      <path d="M0 330 Q60 300 120 320 T240 310 T400 318 V470 H0Z" fill="#26344A" />
      <path d="M0 370 Q80 350 160 366 T320 360 T400 366 V470 H0Z" fill="#22303F" />
      <Weather scene="rain" />
      {/* the veranda: roof beam, posts, paper lanterns */}
      <rect x="0" y="0" width={FIELD_W} height="20" fill="#3A2A22" />
      <rect x="0" y="18" width={FIELD_W} height="6" fill="#2A1E18" />
      <rect x="0" y="0" width="16" height="480" fill="#3A2A22" /><rect x={FIELD_W - 16} y="0" width="16" height="480" fill="#3A2A22" />
      {[70, 330].map(x => (
        <g key={x} transform={`translate(${x} 24)`}>
          <line x1="0" y1="0" x2="0" y2="14" stroke="#2A1E18" strokeWidth="2" />
          <circle cx="0" cy="36" r="30" fill="url(#gg-paper-lamp)" className="gg-flicker" />
          <ellipse cx="0" cy="34" rx="15" ry="19" fill="#F6C87A" stroke="#3b2416" strokeWidth="2" />
          <path d="M-14 28 H14 M-15 36 H15 M-13 44 H13" stroke="#D99A4A" strokeWidth="1.2" />
          <rect x="-6" y="13" width="12" height="4" fill="#3b2416" /><rect x="-6" y="52" width="12" height="4" fill="#3b2416" />
        </g>
      ))}
      <Floor color="#3A2C26" line="#4A3A3280" />
    </g>
  );
  return (
    <g>
      <defs>
        <linearGradient id="gg-spring-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2A2550" /><stop offset="0.6" stopColor="#4A3766" /><stop offset="1" stopColor="#6A4670" /></linearGradient>
      </defs>
      <rect width={FIELD_W} height={FIELD_H} fill="url(#gg-spring-sky)" />
      {/* soft blossom trees far away */}
      {[[40, 330, 46], [110, 350, 36], [300, 340, 42], [370, 326, 50]].map(([x, y, r], i) => (
        <g key={i} opacity="0.55">
          <rect x={x - 3} y={y} width="6" height="60" fill="#3E2C3A" />
          <circle cx={x} cy={y} r={r} fill="#8E5C86" /><circle cx={x - r * 0.4} cy={y + 8} r={r * 0.6} fill="#9C6890" />
        </g>
      ))}
      <path d="M0 392 Q100 372 200 386 T400 380 V470 H0Z" fill="#3A4A3C" />
      <Floor color="#2F4433" line="#3C553F80" />
    </g>
  );
});

function Floor({ color, line }: { color: string; line: string }) {
  return (
    <g>
      <rect x="0" y={GROUND_Y} width={FIELD_W} height={FIELD_H - GROUND_Y} fill={color} />
      <path d={`M0 ${GROUND_Y + 1} H${FIELD_W}`} stroke={line} strokeWidth="3" />
      <path d={`M0 ${GROUND_Y + 22} H${FIELD_W}`} stroke={line} strokeWidth="1.5" />
    </g>
  );
}

// rain behind the tree (and a few splashes on its leaves, drawn with the tree),
// petals in front: small, sparse and see-through so the tree is always clear
const RAIN = Array.from({ length: 34 }, (_, i) => ({ x: (i * 47) % 420, d: ((i * 37) % 100) / 100, len: 14 + (i % 4) * 4 }));
const PETALS = Array.from({ length: 9 }, (_, i) => ({ y: 40 + ((i * 53) % 300), d: (i * 1.23) % 11, s: 0.8 + (i % 3) * 0.25 }));
function Weather({ scene, front = false }: { scene: string; front?: boolean }) {
  if (scene === 'rain' && !front) return (
    <g opacity="0.45">
      {RAIN.map((r, i) => (
        <line key={i} className="gg-rain" style={{ animationDelay: `${-r.d * 1.1}s` }} x1={r.x} y1="0" x2={r.x - 3} y2={r.len} stroke="#B9D3EE" strokeWidth="1.4" strokeLinecap="round" />
      ))}
    </g>
  );
  if (scene === 'spring' && front) return (
    <g opacity="0.75" style={{ pointerEvents: 'none' }}>
      {PETALS.map((p, i) => (
        <g key={i} className="gg-petal" style={{ animationDelay: `${-p.d}s` }}>
          <g className="gg-petal-bob" style={{ animationDelay: `${-i * 0.4}s` }}>
            <path transform={`translate(0 ${p.y}) scale(${p.s})`} d="M0 0 Q5 -4 9 0 Q5 4 0 0Z" fill="#F9C6DA" stroke="#C97A9A" strokeWidth="0.6" />
          </g>
        </g>
      ))}
    </g>
  );
  return null;
}

// the tree: branches from the root to each leaf pad, then the pads
const Tree = memo(function Tree({ shape }: { shape: TreeShape }) {
  const order = [...shape.pads].sort((a, b) => b.cy - a.cy);
  return (
    <g>
      <g filter="url(#kp-brush)">
        {order.map((p, i) => {
          const w = i === 0 ? 22 : 13;
          const sx = ROOT.x + (p.cx - ROOT.x) * 0.06, sy = i === 0 ? ROOT.y + 2 : ROOT.y - 20 - i * 14;
          const d = `M${sx} ${sy} C${sx} ${sy - (sy - p.cy) * 0.45} ${p.cx + (ROOT.x - p.cx) * 0.35} ${p.cy + 50} ${p.cx} ${p.cy}`;
          return (
            <g key={i}>
              <path d={d} stroke="#3b2416" strokeWidth={w + 5} fill="none" strokeLinecap="round" />
              <path d={d} stroke="#8A5A3B" strokeWidth={w} fill="none" strokeLinecap="round" />
              <path d={d} stroke="#A9744C" strokeWidth={w * 0.3} fill="none" strokeLinecap="round" transform="translate(-2 0)" opacity="0.6" />
            </g>
          );
        })}
      </g>
      {shape.pads.map((p, i) => <PadArt key={i} p={p} />)}
    </g>
  );
});

function PadArt({ p }: { p: Pad }) {
  const n = Math.max(8, Math.round((2 * Math.PI * Math.sqrt((p.rx * p.rx + p.ry * p.ry) / 2)) / 24));
  const bumps = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: p.cx + (p.rx - 6) * Math.cos(a), y: p.cy + (p.ry - 6) * Math.sin(a) };
  });
  return (
    <g>
      {bumps.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r="11" fill="#2D6A3E" stroke="#16331F" strokeWidth="2.2" />)}
      <ellipse cx={p.cx} cy={p.cy} rx={p.rx - 4} ry={p.ry - 4} fill="#2D6A3E" />
      <ellipse cx={p.cx - p.rx * 0.18} cy={p.cy - p.ry * 0.22} rx={p.rx * 0.6} ry={p.ry * 0.45} fill="#3C8550" opacity="0.8" />
      <ellipse cx={p.cx - p.rx * 0.28} cy={p.cy - p.ry * 0.36} rx={p.rx * 0.28} ry={p.ry * 0.2} fill="#58A464" opacity="0.7" />
    </g>
  );
}

// little light flecks across the leaves: the shimmer (brighter in the rain: it glistens)
const Shimmer = memo(function Shimmer({ shape, scene }: { shape: TreeShape; scene: string }) {
  const spots: { x: number; y: number; d: number }[] = [];
  shape.pads.forEach((p, pi) => {
    for (let i = 0; i < 7; i++) {
      const a = (i * 2.4 + pi) % (Math.PI * 2), r = 0.3 + ((i * 37) % 60) / 100;
      spots.push({ x: p.cx + Math.cos(a) * (p.rx - 10) * r, y: p.cy + Math.sin(a) * (p.ry - 8) * r, d: (i * 0.37 + pi * 0.5) % 2.2 });
    }
  });
  return (
    <g>
      {spots.map((s, i) => (
        <ellipse key={i} className="gg-shimmer" style={{ animationDelay: `${-s.d}s` }} cx={s.x} cy={s.y} rx={scene === 'rain' ? 2.4 : 1.8} ry={scene === 'rain' ? 1.6 : 1.2}
          fill={scene === 'rain' ? '#E6F4FF' : '#C9F0A8'} />
      ))}
      {scene === 'rain' && shape.pads.map((p, pi) => [0.3, 0.55, 0.75].map((f, j) => (
        <path key={`${pi}-${j}`} className="gg-splash" style={{ animationDelay: `${-(pi * 0.5 + j * 0.53)}s` }}
          d={`M${p.cx - p.rx + 2 * p.rx * f - 4} ${p.cy - p.ry * 0.7} q2 -5 4 0 q2 -5 4 0`} stroke="#D8ECFF" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      )))}
    </g>
  );
});

function SprigArt({ s, share, glow, hint }: { s: Sprig; share: number; glow: number; hint: boolean }) {
  const len = s.len * share;
  const base = { x: s.b.x - s.n.x * 16, y: s.b.y - s.n.y * 16 };
  const tip = { x: s.b.x + s.n.x * len, y: s.b.y + s.n.y * len };
  const side = { x: -s.n.y, y: s.n.x };
  const tufts = [0.5, 0.82, 1].map((f, i) => ({
    x: s.b.x + s.n.x * len * f + side.x * (i === 1 ? 4 : i === 0 ? -4 : 0),
    y: s.b.y + s.n.y * len * f + side.y * (i === 1 ? 4 : i === 0 ? -4 : 0),
    r: (TUFT_R - 2 + i * 1.5) * Math.min(1, share * 1.4),
  }));
  return (
    <g data-sprig={s.id}>
      {glow > 0 && <circle cx={s.b.x + s.n.x * len * 0.6} cy={s.b.y + s.n.y * len * 0.6} r={TUFT_R + len * 0.6} fill="#9BF08A" opacity={0.35 * glow} />}
      <path d={`M${base.x} ${base.y} L${tip.x} ${tip.y}`} stroke="#3b2416" strokeWidth="5.5" strokeLinecap="round" />
      <path d={`M${base.x} ${base.y} L${tip.x} ${tip.y}`} stroke="#7A5234" strokeWidth="3" strokeLinecap="round" />
      {len > 6 && tufts.map((t, i) => (
        <g key={i}>
          {[[0, -0.45], [-0.5, 0.3], [0.5, 0.3]].map(([dx, dy], j) => <circle key={`o${j}`} cx={t.x + dx * t.r} cy={t.y + dy * t.r} r={t.r * 0.72 + 1.6} fill="#1E3D22" />)}
          {[[0, -0.45], [-0.5, 0.3], [0.5, 0.3]].map(([dx, dy], j) => <circle key={`f${j}`} cx={t.x + dx * t.r} cy={t.y + dy * t.r} r={t.r * 0.72} fill={glow > 0 ? '#A6F08F' : '#7CC46A'} />)}
          <circle cx={t.x - t.r * 0.25} cy={t.y - t.r * 0.55} r={t.r * 0.3} fill="#B5E89A" opacity="0.85" />
        </g>
      ))}
      {hint && <circle cx={tip.x} cy={tip.y} r={TUFT_R + 8} fill="none" stroke="#FFF7E6" strokeWidth="2.5" strokeDasharray="5 4" className="gg-pulse" />}
    </g>
  );
}

// "cut here": a dashed line across the sprig, right on the glowing line
function HintCut({ s }: { s: Sprig }) {
  const side = { x: -s.n.y, y: s.n.x };
  const c = { x: s.b.x + s.n.x * 3, y: s.b.y + s.n.y * 3 };
  return (
    <g data-gg-hint className="gg-pulse">
      <path d={`M${c.x - side.x * 30} ${c.y - side.y * 30} L${c.x + side.x * 30} ${c.y + side.y * 30}`} stroke="#FFF7E6" strokeWidth="3.5" strokeDasharray="7 5" strokeLinecap="round" />
    </g>
  );
}

// the glowing outline to match (the union of the pads' lines)
const TargetLine = memo(function TargetLine({ shape, done }: { shape: TreeShape; done: boolean }) {
  const id = `gg-hole-${shape.id}`;
  return (
    <g data-gg-target className="gg-pulse" style={{ pointerEvents: 'none' }}>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={FIELD_W} height={FIELD_H}>
          <rect width={FIELD_W} height={FIELD_H} fill="white" />
          {shape.pads.map((p, i) => <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx + LINE_OUT - 0.6} ry={p.ry + LINE_OUT - 0.6} fill="black" />)}
        </mask>
        <filter id="gg-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5" /></filter>
      </defs>
      <g mask={`url(#${id})`}>
        {shape.pads.map((p, i) => <ellipse key={`g${i}`} cx={p.cx} cy={p.cy} rx={p.rx + LINE_OUT} ry={p.ry + LINE_OUT} fill="none" stroke={done ? '#FFE9A8' : '#FFE08A'} strokeWidth="9" opacity="0.55" filter="url(#gg-glow)" />)}
        {shape.pads.map((p, i) => <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx + LINE_OUT} ry={p.ry + LINE_OUT} fill="none" stroke="#FFF2C4" strokeWidth="3.2" strokeDasharray={done ? undefined : '1 0'} />)}
      </g>
    </g>
  );
});

const Pot = memo(function Pot({ scene }: { scene: string }) {
  const glaze = scene === 'rain' ? '#7A4A3A' : scene === 'spring' ? '#C98A5C' : '#2F5D73';
  const shine = scene === 'rain' ? '#9A6450' : scene === 'spring' ? '#E0A97A' : '#4A7F96';
  return (
    <g filter="url(#kp-brush)">
      <rect x="96" y="462" width="208" height="12" rx="4" fill="#5A3B26" stroke="#3b2416" strokeWidth="2.5" />
      <rect x="112" y="472" width="12" height="16" fill="#5A3B26" stroke="#3b2416" strokeWidth="2" />
      <rect x="276" y="472" width="12" height="16" fill="#5A3B26" stroke="#3b2416" strokeWidth="2" />
      <path d="M128 424 H272 L256 462 H144Z" fill={glaze} stroke="#3b2416" strokeWidth="3" strokeLinejoin="round" />
      <path d="M140 432 H190 L186 456 H150Z" fill={shine} opacity="0.55" />
      <rect x="118" y="412" width="164" height="15" rx="6" fill={glaze} stroke="#3b2416" strokeWidth="3" />
      <ellipse cx="200" cy="414" rx="74" ry="6" fill="#3E5A2E" />
      <ellipse cx="185" cy="412" rx="30" ry="3" fill="#5C8A42" />
    </g>
  );
});

function PieceArt({ len }: { len: number }) {
  return (
    <g>
      <path d={`M0 0 L${len} 0`} stroke="#3b2416" strokeWidth="5" strokeLinecap="round" />
      <path d={`M0 0 L${len} 0`} stroke="#7A5234" strokeWidth="2.6" strokeLinecap="round" />
      {[0.55, 1].map((f, i) => (
        <g key={i}>
          <circle cx={len * f} cy={i ? 0 : -3} r={TUFT_R - 1.5 + i} fill="#1E3D22" />
          <circle cx={len * f} cy={i ? 0 : -3} r={TUFT_R - 3 + i} fill="#7CC46A" />
        </g>
      ))}
    </g>
  );
}

function FlowerArt({ x, y, s, hue }: { x: number; y: number; s: number; hue: string }) {
  return (
    <g data-gg-flower transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${Math.max(0, s).toFixed(3)})`}>
      {[0, 72, 144, 216, 288].map(a => <ellipse key={a} cx="0" cy="-5" rx="3.6" ry="5.4" transform={`rotate(${a})`} fill={hue} stroke="#B0577C" strokeWidth="0.8" />)}
      <circle r="2.6" fill={GOLDEN} stroke="#B7791F" strokeWidth="0.7" />
    </g>
  );
}

function FruitArt({ r, golden, svg = false }: { r: number; golden: boolean; svg?: boolean }) {
  const body = golden ? GOLDEN : '#FF9A76';
  const shade = golden ? '#E0A82E' : '#E86E55';
  const inner = (
    <g>
      <circle r={r * 1.7} fill={golden ? '#FFE9A8' : '#FFC9A8'} className="gg-fruit-glow" opacity="0.5" />
      <circle r={r + 1.8} fill="#3b2416" />
      <circle r={r} fill={body} />
      <path d={`M${r * 0.15} ${-r * 0.95} Q${r * 0.45} 0 ${r * 0.1} ${r * 0.95}`} stroke={shade} strokeWidth="2" fill="none" />
      <circle cx={-r * 0.38} cy={-r * 0.35} r={r * 0.28} fill="#FFFFFF" opacity="0.6" />
      <path d={`M0 ${-r - 1} q${r * 0.5} ${-r * 0.7} ${r} ${-r * 0.35} q${-r * 0.5} ${r * 0.4} ${-r} ${r * 0.35}Z`} fill="#6FBF5A" stroke="#3b2416" strokeWidth="1.4" />
      {golden && <path d={`M${r * 0.45} ${-r * 0.1} l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2Z`} fill="#FFFFFF" />}
    </g>
  );
  if (svg) return inner;
  return <svg width={r * 3.6} height={r * 3.6} viewBox={`${-r * 1.8} ${-r * 1.8} ${r * 3.6} ${r * 3.6}`} aria-hidden="true">{inner}</svg>;
}

function MiniTree() {
  return (
    <svg width="78" height="84" viewBox="120 60 160 180" aria-hidden="true">
      <path d="M200 230 C200 190 190 170 200 140" stroke="#3b2416" strokeWidth="18" fill="none" strokeLinecap="round" />
      <path d="M200 230 C200 190 190 170 200 140" stroke="#8A5A3B" strokeWidth="13" fill="none" strokeLinecap="round" />
      <PadArt p={{ cx: 200, cy: 120, rx: 60, ry: 42 }} />
      <ellipse cx="200" cy="120" rx="69" ry="51" fill="none" stroke="#FFF2C4" strokeWidth="3" />
      <path d="M150 232 H250 L240 250 H160Z" fill="#2F5D73" stroke="#3b2416" strokeWidth="3" />
    </svg>
  );
}

function TrailArt({ pts, now }: { pts: (Pt & { at: number })[]; now: number }) {
  if (pts.length < 2) return null;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 120) continue; // a new stroke, not a join
    const life = Math.max(0, 1 - (now - b.at) / 0.3);
    segs.push(<line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#FFF7E6" strokeWidth={2 + 4 * life} strokeLinecap="round" opacity={life} />);
  }
  return <g data-gg-trail style={{ filter: 'drop-shadow(0 0 4px rgba(255,233,168,0.9))' }}>{segs}</g>;
}

// Critical: a golden sparkle runs along the trim line for 500 ms
function GoldTrail({ pts, age }: { pts: Pt[]; age: number }) {
  if (pts.length < 2) return null;
  const n = Math.max(1, Math.floor(pts.length * Math.min(1, age * 1.4)));
  const d = pts.slice(0, n).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const head = pts[n - 1];
  const fade = age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1;
  return (
    <g data-gg-gold-trail opacity={Math.max(0, fade)}>
      <path d={d} stroke={GOLDEN} strokeWidth="6" fill="none" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${GOLDEN})` }} />
      <path d={d} stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" strokeDasharray="2 9" />
      <path transform={`translate(${head.x} ${head.y}) scale(1.3)`} d="M0 -9 Q1.5 -1.5 9 0 Q1.5 1.5 0 9 Q-1.5 1.5 -9 0 Q-1.5 -1.5 0 -9Z" fill="#FFFFFF" style={{ filter: `drop-shadow(0 0 5px ${GOLDEN})` }} />
    </g>
  );
}

// confetti rains over the garden for 1.5 s
const CONFETTI = Array.from({ length: 42 }, (_, i) => ({ x: (i * 97) % FIELD_W, d: ((i * 13) % 10) / 10 * 0.5, c: ['#F4AE3F', '#FFF7E6', '#FFD58A', '#9CC9A8', '#F2B8C6'][i % 5], w: 5 + (i % 3) * 2, s: 1 + (i % 4) * 0.15 }));
function ConfettiRain({ age }: { age: number }) {
  return (
    <g data-gg-confetti>
      {CONFETTI.map((c, i) => {
        const t = age - c.d;
        if (t < 0) return null;
        const y = -10 + t * 360 * c.s;
        return <rect key={i} x={c.x + Math.sin(t * 6 + i) * 10} y={y} width={c.w} height={c.w * 0.6} fill={c.c} transform={`rotate(${(t * 400 + i * 40) % 360} ${c.x} ${y})`} opacity={age > 1.2 ? (1.5 - age) / 0.3 : 1} />;
      })}
    </g>
  );
}
