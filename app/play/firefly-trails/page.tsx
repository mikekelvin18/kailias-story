'use client';

import { testHook } from '@/lib/testHooks';
import Link from 'next/link';
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { roundEase } from '@/lib/ageBands';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import PandaSprite from '@/components/characters/PandaSprite';
import SkillIntro from '@/components/SkillIntro';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import LevelPath from '@/components/LevelPath';
import { logQuestMetric } from '@/lib/metrics';
import { awardStarlight, recordGameLevel, levelStarlight, levelAfter, nextLabel } from '@/lib/rewards';
import NightForest from '@/components/games/NightForest';
import GlowBug from '@/components/games/GlowBug';
import StoryGuest, { type StoryWho } from '@/components/games/StoryGuest';
import KailiaActor from '@/components/games/KailiaActor';
import { usePlayPet } from '@/components/games/playPet';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import { chime } from '@/components/friends/voice';
import { ShapeKind, shapePoints, toPath, transformPoints } from '@/lib/traceShapes';
import { dealIndex, levelStory, randPick, roundRandom } from '@/lib/variety';

// ─── Firefly Trails ───────────────────────────────────────────────────────────
// Gamified tracing with a cognitive twist: a firefly draws a glowing
// picture in the night sky; the child traces it to wake the trail of
// sleeping star-dots. Higher levels FADE the guide so the child traces
// from memory — fine motor and visual recall in one game.
//
// The sky sits above a little forest glade: the firefly waits at the next
// sleeping dot, Kailia runs along the ground under the light the child
// draws (and hops at every quarter of the picture), and the child's
// friend plays along: cheers, wobbles when a stroke wakes nothing, and
// after two such strokes runs under the next dot to point it out.

type Mode = 'guide' | 'faint' | 'memory';

// Every sky picture, and the ways it may be turned or flipped so that a
// picture seen before still looks new (only turns that keep it looking
// like itself). The first five levels deal the gentle pictures; after
// that every picture is in the deck.
type Variant = [turn: number, mirror: boolean, name?: string];
const SHAPES: { kind: ShapeKind; name: string; easy?: boolean; variants: Variant[] }[] = [
  { kind: 'line', name: 'The Bridge', easy: true, variants: [[0, false], [90, false, 'The Waterfall'], [-30, false, 'The Slide']] },
  { kind: 'circle', name: 'The Full Moon', easy: true, variants: [[0, false], [0, true]] },
  { kind: 'zigzag', name: 'The Lightning', easy: true, variants: [[0, false], [180, false]] },
  { kind: 'wave', name: 'The River', easy: true, variants: [[0, false], [0, true]] },
  { kind: 'mountain', name: 'The Mountains', easy: true, variants: [[0, false], [0, true]] },
  { kind: 'star', name: 'The Great Star', variants: [[0, false], [0, true]] },
  { kind: 'spiral', name: 'The Snail Path', variants: [[0, false], [0, true]] },
  { kind: 'heart', name: 'The Big Heart', variants: [[0, false], [0, true]] },
  { kind: 'triangle', name: 'The Tent', variants: [[0, false], [0, true]] },
  { kind: 'square', name: 'The Window', variants: [[0, false], [45, false, 'The Kite']] },
  { kind: 'loops', name: 'The Loop-de-Loops', variants: [[0, false], [0, true]] },
  { kind: 'eight', name: 'The Snowman', variants: [[0, false], [0, true]] },
];
const EASY = SHAPES.filter(s => s.easy);

// Why the sky picture must shine tonight: a new little story each level
// (Kelvin 2026-11-23), dealt fairly from this deck (lib/variety.ts).
// Whoever wants the sky picture watches from the meadow (StoryGuest).
const SKY_STORIES: { line: string; who: StoryWho | null }[] = [
  { line: 'The sleepy koala can\'t fall asleep without her favorite sky picture.', who: 'koala' },
  { line: 'The swan needs the sky pictures to find her way home tonight.', who: 'swan' },
  { line: 'The moon is lonely. Let\'s draw her a friend!', who: null },
  { line: 'The deer family is waiting for the night sky show!', who: 'deer' },
  { line: 'A shooting star knocked this picture right out of the sky.', who: null },
  { line: 'The fireflies are painting a present for me!', who: null },
  { line: 'Kailia wants to make a wish on tonight\'s picture.', who: null },
  { line: 'The little hedgehog is scared of the dark. Let\'s light up the sky!', who: 'hedgehog' },
  { line: 'The wind blew the stars all around. The raccoon wants them back!', who: 'raccoon' },
  { line: 'The frog wants to see a sky picture before bed.', who: 'frog' },
  { line: 'The bunnies are having a sleepover and want something to look at.', who: 'rabbit' },
  { line: 'A cloud ate the stars! The squirrel wants to see them again.', who: 'squirrel' },
];

/** The picture, its turn, and its name for a level. */
function skyFor(level: number) {
  const L = Math.max(1, level);
  const def = L <= 5 ? levelStory(EASY, 'firefly-trails:easy', L) : SHAPES[dealIndex(SHAPES.length, 'firefly-trails', L - 6)];
  // level 1 is always the plain picture; then the turn is a surprise
  const v: Variant = L === 1 ? def.variants[0] : randPick(roundRandom('firefly-trails:turn', L), def.variants);
  return { kind: def.kind, name: v[2] ?? def.name, turn: v[0], mirror: v[1] };
}
const skyPoints = (sky: { kind: ShapeKind; turn: number; mirror: boolean }, n?: number) =>
  sky.turn || sky.mirror ? transformPoints(shapePoints(sky.kind, n), sky.turn, sky.mirror) : shapePoints(sky.kind, n);

import { soundEnabled } from '@/lib/accessibility';
import { audioCtx, sfxOut } from '@/lib/sfx';
function playNotes(notes: { f: number; t: number; d: number }[]) {
  if (!soundEnabled()) return;
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    notes.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = f;
      gain.gain.setValueAtTime(0.1, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + d);
      osc.connect(gain).connect(sfxOut(ctx));
      osc.start(ctx.currentTime + t); osc.stop(ctx.currentTime + t + d);
    });
  } catch { /* optional */ }
}
const sfx = {
  dot: (i: number) => playNotes([{ f: 520 + (i % 8) * 40, t: 0, d: 0.06 }]),
  peek: () => playNotes([{ f: 392, t: 0, d: 0.15 }]),
  fanfare: () => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.12, d: 0.15 }, { f: 784, t: 0.24, d: 0.15 }, { f: 1047, t: 0.36, d: 0.45 }]),
};

const clampPct = (v: number) => Math.max(10, Math.min(90, v));
// the friend never stands right on top of Kailia: nudge it beside her
const besideKailia = (petX: number, kailiaX: number) =>
  Math.abs(petX - kailiaX) >= 18 ? petX : clampPct(kailiaX + (kailiaX > 50 ? -19 : 19));

// the sky (the tracing square) sits on top; the glade strip below it is
// where Kailia and the friend stand (scene height = width × SCENE_H)
const SCENE_H = 1.27;
const GROUND_Y = 97; // feet line, % of the whole scene

export default function FireflyTrailsPage() {
  const fit = useGameFit('firefly-trails');
  const tier = fit.tier;

  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<'intro' | 'watch' | 'trace' | 'shine' | 'done'>('intro');
  const [lit, setLit] = useState<boolean[]>([]);
  const [showGuide, setShowGuide] = useState(true);
  const [peeks, setPeeks] = useState(0);
  const [noelLine, setNoelLine] = useState('');
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('happy');
  const [trail, setTrail] = useState<{ x: number; y: number; id: number }[]>([]);
  // the firefly's spot along the trail while she shows the picture (watch)
  const [watchIdx, setWatchIdx] = useState(0);
  // the trail's points (state for drawing; ptsRef for the pointer handler)
  const [pts, setPts] = useState<{ x: number; y: number }[]>([]);

  // Kailia and the friend in the glade (x = % of the scene width)
  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const [kailiaX, setKailiaX] = useState(30);
  const [petX, setPetX] = useState(70);
  const [kailiaHop, setKailiaHop] = useState(0);
  const [hintIdx, setHintIdx] = useState<number | null>(null);
  const { layer: burstLayer, fire } = useBursts();

  const boxRef = useRef<HTMLDivElement>(null);
  const ptsRef = useRef<{ x: number; y: number }[]>([]);
  const litRef = useRef<boolean[]>([]);
  /** the starlight this level gave, worked out once (round 15 QA) */
  const [awarded, setAwarded] = useState(0);
  const statsRef = useRef({ devSum: 0, devN: 0, startedAt: 0 });
  const trailId = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  // one finger stroke: did it wake any dot? (a stroke that wakes none is a "miss")
  // `at`: the last dot this stroke touched (-1 before it touches one), so the
  // dots between two touches light too (round 14: see handleMove)
  const strokeRef = useRef<{ active: boolean; woke: number; at: number }>({ active: false, woke: 0, at: -1 });
  const quietStrokesRef = useRef(0);
  const quarterRef = useRef(0);
  const lastLitRef = useRef(0);
  const prevPtRef = useRef<{ x: number; y: number } | null>(null); // last finger spot in this stroke

  // a new player starts on their own level (hooks/useGameFit.ts)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('firefly-trails', fit.startLevel)); }, [fit.startLevel]);
  useEffect(() => { return () => timersRef.current.forEach(clearTimeout); }, []);

  const shape = useMemo(() => skyFor(level), [level]);
  const sky = levelStory(SKY_STORIES, 'firefly-trails:story', level);
  const skyStory = sky.line;
  const mode: Mode = tier === 'tiny' ? 'guide'
    : tier === 'small' ? (level < 3 ? 'guide' : 'faint')
    : level < 2 ? 'guide' : level < 4 ? 'faint' : 'memory';
  // generous enough for small fingers on a phone (22px at the top tier made
  // a slow, careful trace miss dots and never finish; Muse review 2026-11-18)
  // and it narrows a little every few levels for steadier hands
  // (never under 24px, and wider for younger age bands: lib/ageBands.ts)
  const tolerance = Math.max(24, Math.max(tier === 'tiny' ? 40 : tier === 'small' ? 34 : 30, fit.look.pathTolerance) - Math.min(tier === 'tiny' ? 4 : 8, Math.floor((level - 1) / 4)));

  const startLevel = useCallback(() => {
    const pts = skyPoints(shape);
    testHook('trail', { pts });
    ptsRef.current = pts;
    setPts(pts);
    litRef.current = pts.map(() => false);
    setLit(pts.map(() => false));
    setPeeks(0);
    setTrail([]);
    setHintIdx(null);
    setKailiaX(clampPct(pts[0].x * 100 - 4));
    setPetX(besideKailia(clampPct(pts[0].x * 100 + 16), clampPct(pts[0].x * 100 - 4)));
    quietStrokesRef.current = 0;
    quarterRef.current = 0;
    lastLitRef.current = 0;
    statsRef.current = { devSum: 0, devN: 0, startedAt: Date.now() };
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setNoelMood('excited');
    if (mode === 'memory') {
      setPhase('watch');
      setShowGuide(true);
      setWatchIdx(0);
      setNoelLine(`${skyStory} Watch the firefly draw ${shape.name}… remember it!`);
      // the firefly flies the whole picture once while the child watches
      const step = Math.floor(2800 / pts.length);
      pts.forEach((_, i) => timersRef.current.push(setTimeout(() => setWatchIdx(i), 200 + i * step)));
      timersRef.current.push(setTimeout(() => {
        setShowGuide(false);
        setPhase('trace');
        setNoelLine('Now trace it from memory! Tap Peek if you need a look.');
      }, 3200));
    } else {
      setShowGuide(true);
      setPhase('trace');
      setNoelLine(mode === 'guide'
        ? `${skyStory} Trace ${shape.name}: follow the firefly and the glowing dots!`
        : `${skyStory} The trail is faint tonight. Trace ${shape.name} carefully!`);
    }
  }, [shape, mode, skyStory]);

  function peek() {
    if (mode !== 'memory' || phase !== 'trace') return;
    sfx.peek();
    setPeeks(p => p + 1);
    setShowGuide(true);
    timersRef.current.push(setTimeout(() => setShowGuide(false), 1400));
  }

  // Round 14 QA: some pointers (pens, test tools, a few tablets) report the
  // press itself with no button held. The press was dropped, so a stroke
  // began wherever the first MOVE arrived, often already past the first
  // dots by the firefly, and those dots never woke however often the child
  // started there. A press always starts the stroke now, and the moves of
  // that stroke count until the finger lifts.
  function handleDown(e: React.PointerEvent) {
    if (phase !== 'trace') return;
    strokeRef.current = { active: false, woke: 0, at: -1 };
    handleMove(e, true);
  }

  function handleMove(e: React.PointerEvent, pressed = false) {
    if (phase !== 'trace') return;
    if (e.buttons === 0 && !pressed && !strokeRef.current.active) return;
    const rect = boxRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const starting = !strokeRef.current.active;
    if (starting) { strokeRef.current = { active: true, woke: 0, at: -1 }; prevPtRef.current = null; }
    // glowing finger trail
    const id = ++trailId.current;
    setTrail(prev => [...prev.slice(-12), { x, y, id }]);
    // nearest path point
    let best = Infinity, bestI = -1;
    ptsRef.current.forEach((p, i) => {
      const d = Math.hypot(p.x * rect.width - x, p.y * rect.height - y);
      if (d < best) { best = d; bestI = i; }
    });
    statsRef.current.devSum += best;
    statsRef.current.devN += 1;
    // A fast finger sends few, far-apart points (Muse round 4): check the
    // whole line from the last spot to this one, so every dot it passes
    // over wakes up, not just the dots under the two ends.
    const prev = prevPtRef.current;
    prevPtRef.current = { x, y };
    const near = (sx: number, sy: number) => {
      let bd = Infinity, bi = -1;
      ptsRef.current.forEach((p, i) => {
        const d = Math.hypot(p.x * rect.width - sx, p.y * rect.height - sy);
        if (d < bd) { bd = d; bi = i; }
      });
      return bd <= tolerance ? bi : -1;
    };
    const wake: number[] = [];
    if (prev) {
      const n = Math.min(60, Math.ceil(Math.hypot(x - prev.x, y - prev.y) / 6));
      for (let k = 1; k < n; k++) {
        const i = near(prev.x + (x - prev.x) * k / n, prev.y + (y - prev.y) * k / n);
        if (i >= 0) wake.push(i);
      }
    }
    // A finger pressed down on the firefly (she hovers just above her dot)
    // starts right there, even a little off the dot (round 14: the first
    // dots by the firefly were the hardest to wake).
    const reach = starting ? tolerance * 1.8 : tolerance;
    if ((best <= reach && bestI >= 0) || wake.length) {
      let changed = false;
      const here = best <= reach ? [bestI - 1, bestI, bestI + 1] : [];
      // Round 14 QA: a slow drag that rounds a curve a little wide (the
      // first valley by the firefly) skipped dots, and the child had to
      // scrub the same spot three times. Within one stroke, the dots between
      // the last dot touched and this one wake too: the finger was clearly
      // following the trail between them. Only short gaps (a jump across
      // the picture never lights a whole side).
      const s = strokeRef.current;
      const touched = [...here, ...wake].filter(i => i >= 0 && i < litRef.current.length);
      const fill: number[] = [];
      let at = s.at;
      for (const i of best <= reach ? [...wake, bestI] : wake) {
        if (at >= 0 && Math.abs(i - at) > 1 && Math.abs(i - at) <= 10) {
          for (let k = Math.min(i, at) + 1; k < Math.max(i, at); k++) fill.push(k);
        }
        at = i;
      }
      s.at = at;
      [...touched, ...fill].forEach(i => {
        if (!litRef.current[i]) { litRef.current[i] = true; changed = true; }
      });
      if (best > reach && wake.length) bestI = wake[wake.length - 1];
      if (changed) {
        sfx.dot(bestI);
        strokeRef.current.woke += 1;
        lastLitRef.current = bestI;
        setLit([...litRef.current]);
      }
    }
  }

  // a finger lifted: if that stroke woke no dots, the friend wobbles; after
  // two such strokes in a row it runs under the next sleeping dot
  function endStroke() {
    const s = strokeRef.current;
    if (!s.active) return;
    strokeRef.current = { active: false, woke: 0, at: -1 };
    if (phase !== 'trace') return;
    if (s.woke > 0) { quietStrokesRef.current = 0; return; }
    quietStrokesRef.current += 1;
    setPetMood('oops');
    if (quietStrokesRef.current >= 2) {
      const next = litRef.current.findIndex(v => !v);
      if (next >= 0) {
        setHintIdx(next);
        setPetX(besideKailia(clampPct(ptsRef.current[next].x * 100), kailiaX));
        setPetMood('talk');
        setNoelLine(`Look! ${pet.name} found where the trail wakes up next. Start by the firefly!`);
        setNoelMood('thinking');
      }
      quietStrokesRef.current = 0;
    } else {
      setNoelLine('Slide your finger right along the sleepy dots, nice and slow!');
      setNoelMood('thinking');
    }
  }

  function tickle() {
    setPetMood('dance');
    chime.tap();
    timersRef.current.push(setTimeout(() => setPetMood('idle'), 1300));
  }

  // Kailia runs along the ground under the newest light, the friend
  // scampers beside her; every quarter of the picture gets a hop and cheer
  const litCount = lit.filter(Boolean).length;
  useEffect(() => {
    if (phase !== 'trace' || litCount === 0) return;
    const p = ptsRef.current[lastLitRef.current];
    if (!p) return;
    const kx = clampPct(p.x * 100);
    setKailiaX(kx);
    setHintIdx(null);
    setPetX(px => besideKailia(Math.abs(px - kx) > 30 ? kx + (kx > 50 ? -20 : 20) : px, kx));
    const q = Math.floor((litCount / lit.length) * 4);
    if (q > quarterRef.current && q < 4) {
      quarterRef.current = q;
      setKailiaHop(n => n + 1);
      setPetMood('cheer');
      chime.good();
      fire(p.x * 100, (p.y * 100) / SCENE_H, ['#FFE066', '#FFF7B0', '#FFFFFF'], 12, 60);
      setNoelLine(q === 1 ? 'The sky is waking up!' : q === 2 ? 'Halfway there, keep glowing!' : 'Almost done, so bright!');
      setNoelMood('excited');
    }
  }, [litCount, lit.length, phase, fire, setPetMood]);

  // completion: 88% of the trail lit
  useEffect(() => {
    if (phase !== 'trace' || lit.length === 0) return;
    const litNow = lit.filter(Boolean).length;
    if (litNow / lit.length >= 0.88) {
      const s = statsRef.current;
      const avgDev = s.devN ? Math.round(s.devSum / s.devN) : 0;
      logQuestMetric('fine motor', 'firefly-trails', {
        level, shapeIdx: SHAPES.findIndex(d => d.kind === shape.kind), memoryMode: mode === 'memory' ? 1 : 0,
        coverage: Math.round((litNow / lit.length) * 100), avgDeviationPx: avgDev,
        peeks, totalMs: Date.now() - s.startedAt,
      });
      // round 15: worked out once; the party badge shows this same number
      const gave = levelStarlight(level, peeks);
      awardStarlight(gave);
      setAwarded(gave);
      recordGameLevel('firefly-trails', level, roundEase(peeks, 3));
      sfx.fanfare();
      // the whole picture lights up and everyone celebrates before the finale
      /* eslint-disable react-hooks/set-state-in-effect -- the finished picture shines for a moment */
      setPhase('shine');
      setShowGuide(true);
      setKailiaHop(n => n + 1);
      setPetMood('cheer');
      setNoelMood('celebrating');
      setNoelLine(`${shape.name} shines again!`);
      /* eslint-enable react-hooks/set-state-in-effect */
      fire(50, 40, ['#FFE066', '#FFF7B0', '#FFFFFF', '#8BE3FF'], 18, 110);
      timersRef.current.push(setTimeout(() => setPhase('done'), 1700));
    }
  }, [lit, phase, level, mode, peeks, shape.name, shape.kind, fire, setPetMood]);

  const nextIdx = lit.findIndex(v => !v);
  // Round 14 QA: the firefly sat at the start while the dots lit up. She now
  // flies just ahead of the light: the first sleeping dot after the furthest
  // one woken (if the child went back and missed some, she waits there).
  const furthest = lit.lastIndexOf(true);
  const ahead = furthest >= 0 ? lit.indexOf(false, furthest) : -1;
  // Round 15 QA: a drag that began mid-path (at the peak) lit the dots all
  // the way to the end, and with nothing asleep after them she flew back to
  // the gap, looking stuck behind the trace. She stays with the furthest
  // light instead; the sleeping gap still shows as dim dots to finish.
  const frontIdx = ahead >= 0 ? ahead : furthest >= 0 ? furthest : nextIdx;
  // where the firefly waits: flying the picture (watch), else just ahead of
  // the light whenever the trail is showing
  const bugIdx = phase === 'watch' ? watchIdx : frontIdx;
  const showBug = (phase === 'watch' || phase === 'trace') && bugIdx >= 0 && pts[bugIdx] && (showGuide || hintIdx !== null);
  const bugAngle = (() => {
    const a = pts[bugIdx], b = pts[Math.min(pts.length - 1, bugIdx + 1)];
    return a && b && (a.x !== b.x || a.y !== b.y) ? Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI : 0;
  })();

  return (
    <main className="min-h-screen pb-6 relative overflow-hidden" style={{ background: 'linear-gradient(180deg, #071527 0%, #0b2440 60%, #0f3d2e 130%)', isolation: 'isolate' }}>
      <GameBackdrop mode="play" />
      <div data-play-col className="max-w-md mx-auto px-3">
        <div className="flex items-center justify-between pt-4 pb-2 px-1">
          <Link href="/play" className="kp-back text-sm font-bold text-emerald-200 whitespace-nowrap">← Map</Link>
          <h1 className="text-xl font-extrabold text-white drop-shadow whitespace-nowrap">
            Firefly Trails <span className="text-xs font-bold text-yellow-300 align-middle ml-1 px-2 py-0.5 rounded-full" style={{ background: 'rgba(253,224,71,0.15)', border: '1px solid rgba(253,224,71,0.4)' }}>Lv {level}</span>
          </h1>
          {/* four little lights fill in as the picture wakes (no numbers) */}
          <span className="flex justify-end gap-1 w-14" aria-hidden="true">
            {[1, 2, 3, 4].map(q => {
              const on = phase !== 'intro' && lit.length > 0 && litCount / lit.length >= (q === 4 ? 0.88 : q / 4);
              return <span key={q} className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: '#FDE047', boxShadow: on ? '0 0 8px #FDE047' : 'none', opacity: on ? 1 : 0.25 }} />;
            })}
          </span>
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Firefly Trails"
              theme={{ bg: 'radial-gradient(130% 85% at 50% 0%, #1e3a5f 0%, #0b2440 50%, #04111f 100%)', accent: '#A3E635', accent2: '#16A34A' }}
              pet={pet}
              story={<><p>
                The night sky pictures went dark! {skyStory}
              </p>
              <p>
                A little firefly knows every trail. <strong>Trace her glowing paths</strong> to wake
                the sky pictures, one star-dot at a time!
                {mode === 'memory' && <> Tonight is tricky: the trail <strong>fades</strong>, so remember it!</>}
              </p></>}
              extras={<div className="flex items-end justify-center gap-3"><span className="self-start mt-2 fg-bob inline-block"><GlowBug size={40} seed={3} /></span></div>}
              levels={<LevelPath gameId="firefly-trails" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<><ShapeGlyph kind={shape.kind} turn={shape.turn} mirror={shape.mirror} size={40} /> <span className="whitespace-nowrap">Level {level}: {shape.name}</span></>}
              onStart={startLevel}
              footer={<SkillIntro gameId="firefly-trails" />}
            />
          </div>
        )}

        {phase !== 'intro' && (
          <>
            <p className="text-center text-base font-extrabold mb-2 flex items-center justify-center gap-2"
              style={{ color: phase === 'watch' ? '#FDE047' : '#A7F3D0' }}>
              <ShapeGlyph kind={shape.kind} turn={shape.turn} mirror={shape.mirror} size={28} light />
              {phase === 'watch' ? `Watch and remember ${shape.name}…` : phase === 'trace' ? `Trace ${shape.name}!` : `${shape.name} shines!`}
            </p>

            {/* the scene: night sky to trace in, a glade below for Kailia and the friend */}
            <div data-play-field className="relative w-full rounded-[28px] overflow-hidden select-none"
              style={{ aspectRatio: `1 / ${SCENE_H}`, boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.3), 0 10px 0 rgba(0,0,0,0.25)' }}>
              <NightForest glow={litCount / Math.max(1, lit.length)} />

              <div ref={boxRef} data-trace
                onPointerDown={handleDown} onPointerMove={e => handleMove(e)}
                onPointerUp={endStroke} onPointerCancel={endStroke} onPointerLeave={endStroke}
                className="absolute left-0 top-0 w-full"
                style={{ aspectRatio: '1', touchAction: 'none', cursor: 'crosshair', zIndex: 8 }}>
                {/* the faint line between the dots, so it reads as one picture */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {pts.length > 0 && (
                    <path d={toPath(pts)} fill="none" stroke={phase === 'shine' ? '#FDE047' : '#BFDBFE'} strokeWidth={phase === 'shine' ? 1.6 : 0.8}
                      strokeLinecap="round" strokeLinejoin="round"
                      opacity={phase === 'shine' ? 0.9 : showGuide ? (mode === 'faint' ? 0.12 : 0.3) : 0}
                      style={{ transition: 'opacity 0.4s', filter: phase === 'shine' ? 'drop-shadow(0 0 1.5px #FDE047)' : undefined }} />
                  )}
                </svg>
                {/* the trail dots */}
                {pts.map((p, i) => (
                  <span key={i} className="absolute rounded-full" style={{
                    left: `calc(${p.x * 100}% - 5px)`, top: `calc(${p.y * 100}% - 5px)`,
                    width: 10, height: 10, pointerEvents: 'none',
                    background: lit[i] ? '#FDE047' : '#DBEAFE',
                    border: lit[i] ? '1.5px solid #FFFBE0' : '1.5px solid rgba(255,255,255,0.7)',
                    opacity: lit[i] ? 1 : showGuide ? (mode === 'faint' ? 0.32 : 0.8) : 0.05,
                    boxShadow: lit[i] ? '0 0 12px 4px rgba(253,224,71,0.55)' : showGuide ? '0 0 6px rgba(191,219,254,0.5)' : 'none',
                    transition: 'opacity 0.4s',
                  }} />
                ))}
                {/* after two quiet strokes: a ring around where the trail wakes next */}
                {hintIdx !== null && pts[hintIdx] && (
                  <span className="absolute rounded-full hint-glow" style={{
                    left: `calc(${pts[hintIdx].x * 100}% - 22px)`, top: `calc(${pts[hintIdx].y * 100}% - 22px)`,
                    width: 44, height: 44, border: '3px solid rgba(255,255,255,0.9)', pointerEvents: 'none' }} />
                )}
                {/* the firefly: flies the picture while you watch, then waits at the next sleeping dot */}
                {showBug && (
                  <div className="absolute" data-firefly={bugIdx} style={{
                    left: `calc(${pts[bugIdx].x * 100}% - 19px)`, top: `calc(${pts[bugIdx].y * 100}% - 34px)`,
                    width: 38, height: 38, pointerEvents: 'none',
                    transition: phase === 'watch' ? 'left 60ms linear, top 60ms linear' : 'left 0.35s ease-out, top 0.35s ease-out',
                  }}>
                    <GlowBug size={38} seed={7} angle={bugAngle} lit={1} />
                  </div>
                )}
                {/* finger glow trail */}
                {trail.map((t, i) => (
                  <span key={t.id} className="absolute rounded-full" style={{
                    left: t.x - 7, top: t.y - 7, width: 14, height: 14, pointerEvents: 'none',
                    background: 'radial-gradient(circle, rgba(253,224,71,0.9), transparent 70%)',
                    opacity: (i + 1) / trail.length,
                  }} />
                ))}
                {/* peek button (memory mode) */}
                {mode === 'memory' && phase === 'trace' && (
                  <button onClick={peek} onPointerDown={e => e.stopPropagation()}
                    className="absolute right-2 top-2 h-11 px-4 rounded-full text-sm font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shadow"
                    style={{ background: 'rgba(255,255,255,0.95)', color: '#0b2440' }}>
                    <EyeIcon /> Peek
                  </button>
                )}
              </div>

              {/* Kailia and the friend in the glade, under the sky picture */}
              <StoryGuest who={sky.who} x={88} y={GROUND_Y} size={52} z={8} group={sky.who === 'rabbit' || sky.who === 'deer'} />
              <KailiaActor x={kailiaX} y={GROUND_Y} h={74} hop={kailiaHop} z={9} />
              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={petX} y={GROUND_Y - 0.5} h={54}
                  mood={hintIdx !== null && petMood === 'idle' ? 'talk' : petMood} moodKey={petMoodKey} moveMs={1000}
                  onTap={tickle} z={10} />
              </div>
              {burstLayer}
            </div>

            <div className="flex items-center gap-3 mt-3 rounded-2xl p-2.5"
              style={{ background: 'rgba(255,255,255,0.08)', border: '1.5px solid rgba(255,255,255,0.15)' }}>
              <PandaSprite size={46} expression={phase === 'watch' ? 'thinking' : noelMood} style={{ flexShrink: 0 }} />
              <div data-read-aloud className="rounded-2xl px-3 py-2 text-lg font-bold text-gray-900 bg-white relative">
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0"
                  style={{ borderTop: '7px solid transparent', borderBottom: '7px solid transparent', borderRight: '9px solid white' }} />
                {noelLine}
              </div>
            </div>
          </>
        )}
      </div>

      {phase === 'done' && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <GameFinish
            title={`Level ${level} complete!`}
            theme={{ bg: 'linear-gradient(135deg, #0b2440, #14532d)', accent: '#A3E635', accent2: '#16A34A' }}
            pet={pet}
            message={<>{shape.name} shines again! {mode === 'memory' ? 'Traced from memory, incredible!' : 'What a steady, glowing trail!'}</>}
            earned={awarded}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { const nl = levelAfter('firefly-trails', level); setLevel(nl); setPhase('intro'); }}>{nextLabel('firefly-trails', level)} <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}

// ── A sky picture in miniature ──
// The trail's own shape drawn as a little glowing constellation: used on
// the start button, above the scene and on the finale (instead of emoji).
function ShapeGlyph({ kind, size, light, turn = 0, mirror = false }: { kind: ShapeKind; size: number; light?: boolean; turn?: number; mirror?: boolean }) {
  const pts = skyPoints({ kind, turn, mirror }, 40);
  const d = toPath(pts, 40);
  return (
    <svg viewBox="-4 -4 48 48" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0, overflow: 'visible' }}>
      <g filter="url(#kp-brush)">
        <path d={d} fill="none" stroke={light ? 'rgba(253,224,71,0.35)' : '#3b2416'} strokeWidth={light ? 7 : 6.5} strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} fill="none" stroke={light ? '#FDE047' : '#FFF3A0'} strokeWidth={light ? 3 : 3.2} strokeLinecap="round" strokeLinejoin="round" />
        {pts.filter((_, i) => i % 6 === 0).map((p, i) => (
          <circle key={i} cx={p.x * 40} cy={p.y * 40} r={light ? 2.2 : 2} fill="#FFFBE0" />
        ))}
      </g>
    </svg>
  );
}

// a drawn eye for the Peek button (instead of the 👀 emoji)
function EyeIcon() {
  return (
    <svg viewBox="0 0 28 18" width={24} height={16} aria-hidden="true">
      <path d="M2 9 Q14 -2 26 9 Q14 20 2 9z" fill="#FFFFFF" stroke="#3b2416" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="14" cy="9" r="4.4" fill="#2563EB" stroke="#3b2416" strokeWidth="1.4" />
      <circle cx="14" cy="9" r="2" fill="#0b2440" />
      <circle cx="15.4" cy="7.6" r="1" fill="#FFFFFF" />
    </svg>
  );
}
