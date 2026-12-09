'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import { CritterSprite } from '@/components/characters/CritterSprite';
import SkillIntro from '@/components/SkillIntro';
import LevelPath from '@/components/LevelPath';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import KailiaActor from '@/components/games/KailiaActor';
import { usePlayPet } from '@/components/games/playPet';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import { chime } from '@/components/friends/voice';
import { Thing } from '@/components/art/things';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { roundEase } from '@/lib/ageBands';
import { buzzGood } from '@/lib/haptics';
import { logQuestMetric } from '@/lib/metrics';
import { awardStarlight, recordGameLevel, levelStarlight, levelAfter } from '@/lib/rewards';
import { soundEnabled } from '@/lib/accessibility';
import { audioCtx, sfxOut } from '@/lib/sfx';
import { say, hushOwn } from '@/lib/voice';
import { testHook } from '@/lib/testHooks';
import { dealIndex } from '@/lib/variety';
import {
  tidyPlan, item, stepLine, PLACES, type PlaceId,
  TIDY_WHICH_FIRST, TIDY_OTHER_PLACE, TIDY_NOT_ASKED, TIDY_GOOD, TIDY_REMEMBER, TIDY_ORDER_DONE,
} from '@/lib/tidyUp';

// ─── Tidy-Up Helper ──────────────────────────────────────────────────────────
// Owl's Tower (processing: following steps in order). A friend is coming to
// visit Kailia's room. I (Noel) give a tidy-up order of 1–5 steps; the child
// taps a thing on the floor, then the place where it lives. The thing flies
// home, the place bounces, the friend (pet) runs over to help.
// Never "wrong": a thing out of order wobbles ("what did I ask for first?"),
// a wrong place gets "let's find where it lives". Two slips on a step and
// the friend runs to the right thing (a hint), as in the other games.
// Big orders (level 12+) are hidden after "I remember!", with Look again.
// Content and level plan: lib/tidyUp.ts. Look: Lantern & Paper (night ink,
// paper, one lantern-gold thing to tap).

const OWNER = 'tidy-up';
const INK = '#1F2340';
const PAPER = '#F6EEDF';
const CREAM = '#FFF7E6';
const LANTERN = '#F4AE3F';
const LEAF = '22px 6px 22px 6px';
const LEAF_S = '16px 5px 16px 5px';
const FIRST_TAP = 'First, tap a thing on the floor.';
const WHICH_COLOR = 'Look closely. Which color did I say?';
const READY_TAP = 'Tap I remember when you are ready!';

function playNotes(notes: { f: number; t: number; d: number }[]) {
  if (!soundEnabled()) return;
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    notes.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = f;
      gain.gain.setValueAtTime(0.1, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + d);
      osc.connect(gain).connect(sfxOut(ctx));
      osc.start(ctx.currentTime + t); osc.stop(ctx.currentTime + t + d);
    });
  } catch { /* sound optional */ }
}
const sfx = {
  pick: () => playNotes([{ f: 587, t: 0, d: 0.1 }, { f: 784, t: 0.07, d: 0.12 }]),
  home: () => { buzzGood(); playNotes([{ f: 523, t: 0, d: 0.1 }, { f: 659, t: 0.08, d: 0.1 }, { f: 988, t: 0.16, d: 0.2 }]); },
  hmm: () => playNotes([{ f: 392, t: 0, d: 0.14 }, { f: 349, t: 0.14, d: 0.2 }]),
  fanfare: () => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.12, d: 0.15 }, { f: 784, t: 0.24, d: 0.15 }, { f: 1047, t: 0.36, d: 0.45 }]),
};

// ── The room (% of the scene) ──
const GROUND = 97;
const KAILIA_X = 9;
const PET_X = 26;
/** Where each place's tap area sits and where a thing lands in it. */
const SPOTS: Record<PlaceId, { x: number; y: number; w: number; h: number }> = {
  shelf: { x: 12, y: 37, w: 20, h: 40 },
  hook: { x: 30, y: 26, w: 13, h: 22 },
  toybox: { x: 50, y: 57, w: 24, h: 20 },
  sink: { x: 73, y: 44, w: 16, h: 20 },
  bowl: { x: 90, y: 42, w: 16, h: 20 },
};
/** Floor spots for the mess, front of the room. */
const FLOOR = [[40, 74], [56, 74], [72, 74], [88, 74], [47, 89], [63, 89], [78, 89], [93, 89]];
/** Where tidied things sit in their place (offsets from the spot, % of the scene). */
const PILE = [[-4, 2], [4, 2], [0, -2], [-6, -3], [6, -3]];

/** Kailia's room at night: paper wall, a window with the moon, a warm lamp, the places things live. */
function Room() {
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="tu-lamp" cx="0.5" cy="0.15" r="0.6">
          <stop offset="0" stopColor="#FFE3A8" stopOpacity="0.75" /><stop offset="1" stopColor="#FFE3A8" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* wall and floor */}
      <rect width="100" height="64" fill={PAPER} />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${i * 9 + 3} 0 V64`} stroke="#EADBC2" strokeWidth="1.6" />)}
      <rect y="62" width="100" height="38" fill="#C98F5A" />
      {[68, 76, 85, 95].map(y => <path key={y} d={`M0 ${y} H100`} stroke="#A9713F" strokeWidth="0.45" />)}
      {[[12, 62, 68], [40, 68, 76], [70, 62, 68], [25, 76, 85], [58, 85, 95], [86, 76, 85]].map(([x, a, b], i) => <path key={i} d={`M${x} ${a} V${b}`} stroke="#A9713F" strokeWidth="0.45" />)}
      <path d="M0 62.5 H100" stroke={INK} strokeWidth="0.7" />
      {/* a cozy rug */}
      <ellipse cx="62" cy="86" rx="34" ry="9" fill="#2E5B45" opacity="0.9" />
      <ellipse cx="62" cy="86" rx="30" ry="7.2" fill="none" stroke="#F6EEDF" strokeWidth="0.5" strokeDasharray="1.5 1.2" />
      <g filter="url(#kp-brush)">
        {/* window: the night outside */}
        <rect x="42" y="7" width="18" height="24" rx="1" fill="#151A33" stroke={INK} strokeWidth="0.8" />
        <circle cx="55" cy="13" r="2.6" fill="#FFF1C1" />
        <circle cx="54" cy="12.4" r="2.2" fill="#151A33" />
        {[[45, 11], [48, 20], [57, 24], [51, 16]].map(([x, y], i) => <circle key={i} className="tu-twinkle" style={{ animationDelay: `${i * 0.6}s` }} cx={x} cy={y} r="0.45" fill="#FFF1C1" />)}
        <path d="M51 7 V31 M42 19 H60" stroke={INK} strokeWidth="0.6" />
        <path d="M40 5 Q42 18 39.5 33 L43.5 33 Q45 18 43 5z" fill="#A63D62" stroke={INK} strokeWidth="0.4" />
        <path d="M62 5 Q60 18 62.5 33 L58.5 33 Q57 18 59 5z" fill="#A63D62" stroke={INK} strokeWidth="0.4" />
        <path d="M38 5 H64" stroke={INK} strokeWidth="0.8" strokeLinecap="round" />
        {/* the bookshelf */}
        <rect x="3" y="16" width="18" height="46" fill="#8A5A34" stroke={INK} strokeWidth="0.6" />
        {[26, 37, 48].map(y => <path key={y} d={`M3.5 ${y} H20.5`} stroke={INK} strokeWidth="0.8" />)}
        {[[5, 19, '#A63D62'], [7.5, 20, '#2E5B45'], [10, 18.5, '#F4AE3F'], [14.5, 20, '#1F2340'], [5.5, 41, '#F4AE3F'], [16, 41, '#A63D62']].map(([x, y, c], i) => (
          <rect key={i} x={x as number} y={y as number} width="2.2" height={(i < 4 ? 26 : 48) - (y as number)} fill={c as string} stroke={INK} strokeWidth="0.25" />
        ))}
        {/* the peg hook */}
        <rect x="25" y="20" width="10" height="3" rx="0.6" fill="#A9713F" stroke={INK} strokeWidth="0.4" />
        <path d="M30 23 V27 Q30 29 32 28" fill="none" stroke={INK} strokeWidth="0.8" strokeLinecap="round" />
        {/* the toy box */}
        <path d="M39 50 H61 L60 66 H40z" fill="#E38B1E" stroke={INK} strokeWidth="0.6" strokeLinejoin="round" />
        <path d="M38 47 H62 V51 H38z" fill="#F4AE3F" stroke={INK} strokeWidth="0.6" />
        <circle cx="50" cy="58" r="3" fill={CREAM} stroke={INK} strokeWidth="0.4" />
        <path d="M48.6 58 L50 56.3 L51.4 58 L50 59.7z" fill="#A63D62" />
        {/* the kitchen counter: sink and fruit bowl */}
        <rect x="65" y="40" width="33" height="23" fill="#EADBC2" stroke={INK} strokeWidth="0.6" />
        <rect x="64" y="37.5" width="35" height="3" fill="#A9713F" stroke={INK} strokeWidth="0.5" />
        <path d="M81 41 V62 M65 51 H98" stroke={INK} strokeWidth="0.35" />
        <path d="M67 37.5 Q73 44 79 37.5z" fill="#BFD7E6" stroke={INK} strokeWidth="0.5" />
        <path d="M73 37.5 V31 Q73 29 76 29.5" fill="none" stroke={INK} strokeWidth="0.9" strokeLinecap="round" />
        <path d="M84 37.5 Q90 43.5 96 37.5z" fill="#2E5B45" stroke={INK} strokeWidth="0.5" />
        {/* the warm lamp */}
        <path d="M27 0 V6" stroke={INK} strokeWidth="0.4" />
        <path d="M24 6 H30 L31.5 10 H22.5z" fill={LANTERN} stroke={INK} strokeWidth="0.4" />
      </g>
      <ellipse cx="27" cy="26" rx="26" ry="32" fill="url(#tu-lamp)" />
    </svg>
  );
}

interface Mess { id: string; x: number; y: number; done: boolean; }

export default function TidyUpPage() {
  const fit = useGameFit('tidy-up');
  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<'intro' | 'playing' | 'levelDone'>('intro');
  const plan = useMemo(() => tidyPlan(level), [level]);
  const { story, orders } = plan;

  const [oi, setOi] = useState(0);              // which order of the level
  const [at, setAt] = useState(0);              // which step of the order
  const [mess, setMess] = useState<Mess[]>([]);
  const [held, setHeld] = useState<string | null>(null);
  const [homes, setHomes] = useState<{ thing: string; p: PlaceId }[]>([]);
  const [memo, setMemo] = useState<'show' | 'hidden' | 'open'>('open');
  const [slipsHere, setSlipsHere] = useState(0);
  const [askedHelp, setAskedHelp] = useState(false);
  const [wobble, setWobble] = useState<{ id: string; n: number } | null>(null);
  const [bounce, setBounce] = useState<{ p: PlaceId; n: number } | null>(null);
  const [flying, setFlying] = useState<{ thing: string; from: [number, number]; to: [number, number]; n: number } | null>(null);
  const [noelLine, setNoelLine] = useState('');
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('excited');
  const [kailiaHop, setKailiaHop] = useState(0);
  const [petX, setPetX] = useState(PET_X);
  const [visitor, setVisitor] = useState<'off' | 'walk' | 'in' | 'happy'>('off');
  const [orderDone, setOrderDone] = useState(false);
  const [earned, setEarned] = useState(0);
  const statsRef = useRef({ slips: 0, firstTry: 0, hints: 0, lookAgain: 0, startedAt: 0, steps: 0 });
  const busyRef = useRef(false);
  const tickRef = useRef(0);
  const nextN = () => ++tickRef.current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => { timers.current.forEach(clearTimeout); hushOwn(OWNER); }, []);

  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const { layer: burstLayer, fire } = useBursts();
  const fieldRef = useRef<HTMLDivElement>(null);
  const [sc, setSc] = useState(1);
  useEffect(() => {
    const el = fieldRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setSc(Math.max(0.85, Math.min(1.7, el.clientWidth / 366))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);
  const little = fit.look.band === 'together' || fit.look.band === 'little';
  const thingSize = Math.round((little ? 46 : 40) * sc);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('tidy-up', fit.startLevel)); }, [fit.startLevel]);

  const order = orders[oi];
  const want = order?.steps[at];
  const orderText = useMemo(() => (order ? order.steps.map((s, i) => stepLine(s, i, order.steps.length)).join(' ') : ''), [order]);

  const showOrder = useCallback((o: number) => {
    const ord = orders[o];
    if (!ord) return;
    // the mess lands on the floor in its own spots each order
    const spots = FLOOR.map((p, i) => ({ p, k: dealIndex(97, `tidy-floor-${level}-${o}`, i) })).sort((a, b) => a.k - b.k).map(s => s.p);
    setMess(ord.floor.map((id, i) => ({ id, x: spots[i % spots.length][0], y: spots[i % spots.length][1], done: false })));
    setAt(0); setHeld(null); setHomes([]); setSlipsHere(0); setAskedHelp(false); setOrderDone(false); setPetX(PET_X);
    setMemo(plan.hidden ? 'show' : 'open');
    const text = ord.steps.map((s, i) => stepLine(s, i, ord.steps.length)).join(' ');
    setNoelLine(text); setNoelMood('excited');
    testHook('tidyUp', { level, order: o, of: orders.length, steps: ord.steps, places: ord.steps.map(s => item(s).home), hidden: plan.hidden, at: 0 });
    say(text, { owner: OWNER });
  }, [orders, level, plan.hidden]);

  const startLevel = useCallback(() => {
    timers.current.forEach(clearTimeout); timers.current = [];
    statsRef.current = { slips: 0, firstTry: 0, hints: 0, lookAgain: 0, startedAt: Date.now(), steps: 0 };
    busyRef.current = false;
    setOi(0); setVisitor('off'); setMess([]);
    setPhase('playing');
    setNoelLine(story.hello); setNoelMood('excited');
    say(story.hello, { owner: OWNER });
    later(() => showOrder(0), 3200);
  }, [story.hello, showOrder]);

  function slip(line: string) {
    statsRef.current.slips += 1;
    sfx.hmm();
    setPetMood('oops');
    const n = slipsHere + 1;
    setSlipsHere(n);
    const text = n >= 2 ? `${pet.name} flew over to help. Look where ${pet.name} is!` : line;
    if (n === 2) statsRef.current.hints += 1;
    setNoelLine(text); setNoelMood('thinking');
    say(text, { owner: OWNER });
  }

  function tapThing(m: Mess) {
    if (phase !== 'playing' || busyRef.current || !order || m.done || orderDone) return;
    if (memo === 'show') { setNoelLine(READY_TAP); say(READY_TAP, { owner: OWNER }); return; }
    hushOwn(OWNER);
    if (m.id === want) {
      chime.tap(); sfx.pick();
      setHeld(m.id);
      setKailiaHop(n => n + 1);
      return;
    }
    setWobble({ id: m.id, n: nextN() });
    setHeld(null);
    const it = item(m.id);
    if (it.like && it.like === item(want!).like) slip(WHICH_COLOR);
    else if (order.steps.includes(m.id)) slip(TIDY_WHICH_FIRST);
    else slip(TIDY_NOT_ASKED);
  }

  function tapPlace(p: PlaceId) {
    if (phase !== 'playing' || busyRef.current || !order || orderDone) return;
    if (memo === 'show') { setNoelLine(READY_TAP); say(READY_TAP, { owner: OWNER }); return; }
    if (!held) { setNoelLine(FIRST_TAP); setNoelMood('thinking'); say(FIRST_TAP, { owner: OWNER }); return; }
    hushOwn(OWNER);
    const it = item(held);
    if (it.home !== p) { setBounce(null); slip(TIDY_OTHER_PLACE); return; }
    // home it goes: it flies along an arc, the place bounces, the friend runs over
    busyRef.current = true;
    if (slipsHere === 0 && !askedHelp) statsRef.current.firstTry += 1;
    statsRef.current.steps += 1;
    const from = mess.find(m => m.id === held)!;
    const spot = SPOTS[p];
    setFlying({ thing: it.thing, from: [from.x, from.y], to: [spot.x, spot.y], n: nextN() });
    setMess(ms => ms.map(m => (m.id === held ? { ...m, done: true } : m)));
    setHeld(null);
    sfx.home();
    setPetX(Math.min(92, Math.max(26, spot.x)));
    setPetMood('cheer');
    later(() => setHomes(hs => [...hs, { thing: it.thing, p }]), 620);
    later(() => { setBounce({ p, n: nextN() }); fire(spot.x, spot.y, [LANTERN, CREAM, '#2E5B45', '#A63D62'], 9, 50); }, 650);
    const next = at + 1;
    const good = TIDY_GOOD[(statsRef.current.steps - 1) % TIDY_GOOD.length];
    if (next < order.steps.length) {
      later(() => {
        busyRef.current = false; setFlying(null);
        setAt(next); setSlipsHere(0); setAskedHelp(false); setPetX(PET_X);
        testHook('tidyUp', { level, order: oi, of: orders.length, steps: order.steps, places: order.steps.map(s => item(s).home), hidden: plan.hidden, at: next });
        if (memo === 'open' && !plan.hidden) { setNoelLine(orderText); }
      }, 900);
      setNoelLine(good); setNoelMood('happy');
      say(good, { owner: OWNER });
      return;
    }
    // the whole order is done: the friend sweeps the rest home, Kailia cheers
    later(() => {
      setFlying(null); setOrderDone(true); setMemo('open');
      setNoelLine(TIDY_ORDER_DONE); setNoelMood('celebrating');
      say(TIDY_ORDER_DONE, { owner: OWNER });
      setKailiaHop(n => n + 1);
      setMess(ms => ms.map(m => ({ ...m, done: true })));
      fire(55, 60, [LANTERN, CREAM, '#2E5B45'], 14, 90);
    }, 900);
    if (oi + 1 < orders.length) {
      later(() => { busyRef.current = false; setOi(oi + 1); showOrder(oi + 1); }, 3600);
      return;
    }
    // last order: the visiting friend arrives and the level is done
    later(() => setVisitor('walk'), 2300);
    later(() => setVisitor('in'), 2400);
    later(() => {
      setVisitor('happy');
      setNoelLine(story.thanks); setNoelMood('celebrating');
      say(story.thanks, { owner: OWNER });
      sfx.fanfare();
      fire(80, 70, [LANTERN, CREAM, '#A63D62', '#2E5B45'], 18, 100);
      const s = statsRef.current;
      logQuestMetric('processing', 'tidy-up', {
        level, orders: orders.length, stepsPerOrder: plan.steps, hidden: plan.hidden ? 1 : 0,
        firstTry: s.firstTry, slips: s.slips, hints: s.hints, lookAgain: s.lookAgain, totalMs: Date.now() - s.startedAt,
      });
      const items = orders.length * plan.steps;
      setEarned(levelStarlight(level, s.slips));
      awardStarlight(levelStarlight(level, s.slips));
      recordGameLevel('tidy-up', level, roundEase(s.slips, items));
    }, 3600);
    later(() => setPhase('levelDone'), 6400);
  }

  function tickle() {
    chime.tap();
    if (phase === 'playing' && order && !orderDone && memo !== 'show') {
      if (!askedHelp) statsRef.current.hints += 1;
      setAskedHelp(true);
      const line = `${pet.name} flew over to help. Look where ${pet.name} is!`;
      setNoelLine(line);
      say(line, { owner: OWNER });
      return;
    }
    setPetMood('dance');
    later(() => setPetMood('idle'), 1300);
  }

  function remember() {
    hushOwn(OWNER);
    setMemo('hidden');
    setNoelLine(TIDY_REMEMBER); setNoelMood('happy');
    say(TIDY_REMEMBER, { owner: OWNER });
  }
  function lookAgain() {
    statsRef.current.lookAgain += 1;
    setMemo('show');
    setNoelLine(orderText);
    say(orderText, { owner: OWNER });
  }

  const hintOn = (slipsHere >= 2 || askedHelp) && !orderDone && memo !== 'show';
  const wantMess = mess.find(m => m.id === want);
  // the hint: the friend stands by the thing to pick up, or by its home once it is held
  const hintX = held ? SPOTS[item(held).home].x : wantMess?.x ?? PET_X;
  const petAt = hintOn ? Math.min(92, Math.max(26, hintX - 8)) : petX;
  const stepsShown = memo !== 'hidden' && order && !orderDone;

  return (
    <main className="relative overflow-hidden min-h-screen pb-6" style={{ background: '#151A33', isolation: 'isolate' }}>
      <style>{`
        @keyframes tu-twinkle { 0%,100% { opacity: .3 } 50% { opacity: 1 } }
        .tu-twinkle { animation: tu-twinkle 2.4s steps(6) infinite; }
        @keyframes tu-held { 0%,100% { transform: translate(-50%,-50%) translateY(-14%) } 50% { transform: translate(-50%,-50%) translateY(-24%) } }
        .tu-held { animation: tu-held 0.9s steps(6) infinite; }
        @keyframes tu-bounce { 0% { transform: scale(1) } 30% { transform: scale(1.12, .9) } 60% { transform: scale(.95, 1.06) } 100% { transform: scale(1) } }
        .tu-bounce { animation: tu-bounce 0.5s ease-out; }
        @keyframes tu-hop { 0%,100% { transform: translateY(0) } 40% { transform: translateY(-14%) } }
        .tu-visit-happy > span { animation: tu-hop 0.5s ease-in-out 3; }
        @media (prefers-reduced-motion: reduce) { .tu-twinkle, .tu-held, .tu-bounce, .tu-visit-happy > span { animation: none } }
      `}</style>
      <GameBackdrop mode="play" />
      <div data-play-col className="max-w-md lg:max-w-6xl mx-auto px-3 lg:px-8 relative">

        <div className="flex items-center justify-between pt-4 pb-2 px-1 relative z-10">
          <Link href="/play" className="kp-back h-11 px-3 inline-flex items-center text-sm font-bold"
            style={{ background: CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 3px 0 ${INK}`, fontFamily: 'var(--ks-display, inherit)' }}>← Map</Link>
          <h1 className="text-xl font-extrabold" style={{ color: CREAM, fontFamily: 'var(--ks-display, inherit)' }}>
            Tidy-Up Helper <span className="text-sm font-bold ml-1" style={{ color: LANTERN }}>Level {level}</span>
          </h1>
          <span className="w-16" aria-hidden="true" />
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Tidy-Up Helper"
              theme={{ bg: 'radial-gradient(120% 80% at 50% 0%, #2B3160 0%, #1F2340 55%, #151A33 100%)', accent: LANTERN, accent2: '#E38B1E' }}
              pet={pet}
              story={<><p>A friend is coming to visit Kailia&apos;s room, but toys and things are all over the floor!</p>
                <p>Listen to what I ask, then tap each thing and the place where it lives. Do the steps in order!</p></>}
              extras={<div className="flex items-end justify-center gap-2"><span className="float inline-block"><Thing id="teddy" size={46} /></span><span className="float inline-block" style={{ animationDelay: '0.4s' }}><Thing id="book" size={40} /></span></div>}
              levels={<LevelPath gameId="tidy-up" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Start the tidy-up</>}
              onStart={startLevel}
              footer={<SkillIntro gameId="tidy-up" />}
            />
          </div>
        )}

        {phase === 'playing' && (
          <div className="relative z-10 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-x-8 lg:items-start lg:mt-2">
            <div ref={fieldRef} data-play-field className="relative w-full overflow-hidden select-none"
              style={{ aspectRatio: '1 / 0.86', borderRadius: LEAF, border: `2.5px solid ${INK}`, boxShadow: `0 6px 0 ${INK}` }}>
              <Room />

              {/* the places things live (tap after picking a thing up) */}
              {(Object.keys(SPOTS) as PlaceId[]).map(p => {
                const s = SPOTS[p];
                const glow = hintOn && held && item(held).home === p;
                return (
                  <button key={bounce?.p === p ? `${p}-${bounce.n}` : p} data-place={p} aria-label={PLACES[p].name} onClick={() => tapPlace(p)}
                    className={`absolute ${bounce?.p === p ? 'tu-bounce' : ''} ${glow ? 'hint-glow' : ''}`}
                    style={{
                      left: `${s.x - s.w / 2}%`, top: `${s.y - s.h / 2}%`, width: `${s.w}%`, height: `${s.h}%`, zIndex: 4,
                      borderRadius: LEAF_S, background: held ? 'rgba(244,174,63,0.16)' : 'transparent',
                      border: held ? `2px dashed ${LANTERN}` : '2px solid transparent', transition: 'background .25s, border-color .25s',
                    }} />
                );
              })}

              {/* things already tidied sit in their place */}
              {homes.map((h, i) => {
                const s = SPOTS[h.p];
                const k = homes.slice(0, i).filter(o => o.p === h.p).length;
                const [dx, dy] = PILE[k % PILE.length];
                return (
                  <span key={`${h.thing}-${i}`} data-tidied={h.p} className="absolute pointer-events-none kp-jelly" aria-hidden="true"
                    style={{ left: `${s.x + dx}%`, top: `${s.y + dy}%`, transform: 'translate(-50%,-50%)', zIndex: 3 }}>
                    <Thing id={h.thing} size={Math.round(thingSize * 0.62)} />
                  </span>
                );
              })}

              {/* the mess on the floor */}
              {mess.map(m => {
                const isHeld = held === m.id;
                const glow = hintOn && !held && m.id === want;
                return (
                  <button key={`${oi}-${m.id}-${wobble?.id === m.id ? wobble.n : 0}`} data-thing={m.id} data-want={m.id === want ? 'yes' : undefined} aria-label={item(m.id).name}
                    onClick={() => tapThing(m)} disabled={m.done}
                    className={`absolute inline-flex items-center justify-center ${isHeld ? 'tu-held' : ''} ${wobble?.id === m.id ? 'shake' : ''} ${glow ? 'hint-glow' : ''}`}
                    style={{
                      left: `${m.x}%`, top: `${m.y}%`, transform: 'translate(-50%,-50%)', zIndex: isHeld ? 9 : 6,
                      width: Math.max(52, thingSize + 14), height: Math.max(52, thingSize + 14), borderRadius: LEAF_S,
                      background: isHeld ? 'rgba(244,174,63,0.35)' : 'transparent', boxShadow: isHeld ? `0 0 0 3px ${LANTERN}` : undefined,
                      opacity: m.done ? 0 : 1, transition: 'opacity .3s', pointerEvents: m.done ? 'none' : undefined,
                    }}>
                    <Thing id={item(m.id).thing} size={thingSize} />
                  </button>
                );
              })}
              {flying && (
                <span key={flying.n} className="absolute pointer-events-none" aria-hidden="true" style={{ zIndex: 12, left: `${flying.to[0]}%`, top: `${flying.to[1]}%`, transform: 'translate(-50%,-50%)', animation: `tu-fly-${flying.n} 0.65s ease-in forwards` }}>
                  <style>{`@keyframes tu-fly-${flying.n} { 0% { left: ${flying.from[0]}%; top: ${flying.from[1]}%; transform: translate(-50%,-50%) scale(1) } 50% { top: ${Math.min(flying.from[1], flying.to[1]) - 16}% } 100% { left: ${flying.to[0]}%; top: ${flying.to[1]}%; transform: translate(-50%,-50%) scale(.55); opacity: .2 } }`}</style>
                  <Thing id={flying.thing} size={thingSize} />
                </span>
              )}

              <KailiaActor x={KAILIA_X} y={GROUND} h={Math.round(100 * sc)} hop={kailiaHop} moveMs={900} />
              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={petAt} y={GROUND} h={Math.round(58 * sc)}
                  mood={hintOn ? 'talk' : petMood} moodKey={petMoodKey} moveMs={600} onTap={tickle} z={7} tapLabel={`Ask ${pet.name} for a hint`} />
              </div>
              {visitor !== 'off' && (
                <div data-story-friend={story.who} data-actor className={`absolute pointer-events-none ${visitor === 'happy' ? 'tu-visit-happy' : ''}`}
                  style={{ left: visitor === 'walk' ? '115%' : '82%', top: `${GROUND}%`, transform: 'translate(-50%,-100%)', zIndex: 8, transition: 'left 1.1s cubic-bezier(.45,.05,.4,1)' }}>
                  <span className="inline-block" style={{ transform: 'scaleX(-1)' }}><CritterSprite species={story.who} size={Math.round(72 * sc)} /></span>
                </div>
              )}
              {burstLayer}
            </div>
            {/* on a computer everything else stacks in the right column */}
            <div className="lg:col-start-2">

            {/* Noel and the order */}
            <div className="mt-3 lg:mt-0 lg:col-start-2 flex items-start gap-3 p-3"
              style={{ background: CREAM, border: `2.5px solid ${INK}`, borderRadius: LEAF, boxShadow: `0 5px 0 ${INK}` }}>
              <PandaSprite size={50} expression={noelMood} style={{ flexShrink: 0 }} />
              <div className="flex-1 min-w-0">
                {/* one leaf per order of the level: filled once it is done */}
                <span className="float-right flex gap-1.5 mt-1 ml-2" aria-hidden="true">
                  {orders.map((_, i) => (
                    <span key={i} data-order-dot={i < oi || (i === oi && orderDone) ? 'done' : i === oi ? 'now' : 'next'} className="inline-block w-3 h-3"
                      style={{ borderRadius: '6px 2px 6px 2px', background: i < oi || (i === oi && orderDone) ? LANTERN : 'rgba(31,35,64,0.15)', border: i === oi && !orderDone ? `2px solid ${INK}` : undefined }} />
                  ))}
                </span>
                {/* this game speaks for itself, so the bubble is data-guide (not data-read-aloud); a tap hears it again */}
                <button data-guide onClick={() => say(noelLine, { owner: OWNER })} className="block w-full text-left font-bold leading-snug"
                  style={{ color: INK, fontSize: 17, fontFamily: 'var(--ks-text, inherit)' }}>
                  {stepsShown && noelLine === orderText ? 'Here is what to do:' : noelLine}
                </button>
                {stepsShown && noelLine === orderText && (
                  <ol data-order className="mt-2 space-y-1.5">
                    {order.steps.map((s, i) => {
                      const done = i < at;
                      const now = i === at && memo === 'open';
                      return (
                        <li key={s} data-step={i} data-step-state={done ? 'done' : now ? 'now' : 'next'} className="flex items-center gap-2 px-2 py-1"
                          style={{ borderRadius: LEAF_S, background: now ? 'rgba(244,174,63,0.22)' : 'transparent', opacity: done ? 0.5 : 1, color: INK }}>
                          <span className="inline-flex items-center justify-center w-6 h-6 text-sm font-extrabold shrink-0" style={{ borderRadius: '10px 3px 10px 3px', background: done ? LANTERN : INK, color: done ? INK : CREAM }}>{i + 1}</span>
                          <Thing id={item(s).thing} size={26} />
                          <span aria-hidden="true" style={{ color: '#E38B1E', fontWeight: 800 }}>→</span>
                          <span className="text-[15px] font-bold" style={{ textDecoration: done ? 'line-through' : undefined }}>{PLACES[item(s).home].name}</span>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {plan.hidden && !orderDone && order && (
                  memo === 'show'
                    ? <button data-remember onClick={remember} className="mt-3 w-full min-h-[52px] font-extrabold text-lg"
                        style={{ background: LANTERN, color: INK, border: `2.5px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 4px 0 ${INK}`, fontFamily: 'var(--ks-display, inherit)' }}>I remember!</button>
                    : <button data-look-again onClick={lookAgain} className="mt-3 min-h-[48px] px-4 font-bold"
                        style={{ background: 'transparent', color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, fontFamily: 'var(--ks-display, inherit)' }}>Look again</button>
                )}
              </div>
            </div>
            <p className="text-center text-[12px] mt-3 lg:col-start-2" style={{ color: PAPER, opacity: 0.8 }}>
              Grown-ups: try a real tidy-up together after playing. Give one step at a time, then two!
            </p>
            </div>
          </div>
        )}
      </div>

      {phase === 'levelDone' && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <GameFinish
            title={`Level ${level} complete!`}
            theme={{ bg: 'radial-gradient(120% 80% at 50% 20%, #2B3160 0%, #1F2340 60%, #151A33 100%)', accent: LANTERN, accent2: '#E38B1E' }}
            pet={pet}
            trophy={<span className="inline-block" style={{ filter: 'drop-shadow(0 0 18px rgba(244,174,63,0.6))' }}><CritterSprite species={story.who} size={84} /></span>}
            message={<>The room is tidy, and a friend came to play. You followed every step!</>}
            earned={earned}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('tidy-up', level)); setPhase('intro'); }}>Next level <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}
