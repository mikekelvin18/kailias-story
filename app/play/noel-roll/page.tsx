'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import RunnerSprite from '@/components/characters/RunnerSprite';
import { NoelRollView } from '@/components/characters/RollingNoel';
import SkillIntro from '@/components/SkillIntro';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import LevelPath from '@/components/LevelPath';
import GlowBug from '@/components/games/GlowBug';
import StoryGuest, { type StoryWho } from '@/components/games/StoryGuest';
import { usePlayPet } from '@/components/games/playPet';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import { Cloud } from '@/components/scenery/Scenery';
import { chime, tones } from '@/components/friends/voice';
import { buzzGood } from '@/lib/haptics';
import { levelStories } from '@/lib/variety';
import { logQuestMetric } from '@/lib/metrics';
import { roundEase } from '@/lib/ageBands';
import { testHook } from '@/lib/testHooks';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { noelRollPlan } from '@/lib/gameCurves';
import { rollPose, rollTimes, type RollPose } from '@/lib/noelRoll';
import {
  BALL, BUG_R, FIELD_H, FIELD_W, GROUND, NOEL_X, OBSTACLE, R, courseEnd, hitHalf, hopLift, makeCourse, tapWindow,
} from '@/lib/noelRollGame';
import { awardStarlight, levelStarlight, recordGameLevel, levelAfter, nextLabel } from '@/lib/rewards';

// ─── Noel's Roll (Firefly Forest) ─────────────────────────────────────────────
// Kelvin 2026-12-08: "let's create Noel game rolling". Noel curls up into a
// ball (Kelvin's 8 roll pictures) and rolls down the forest hill. The child
// taps anywhere to make him bounce: over logs and rocks, and up into the
// fireflies to catch them. A bump is never a fail: Noel boings off giggling,
// the log rolls aside and he keeps going. At the bottom a friend is waiting;
// Noel rocks to a stop, sits up dizzy and pops up with a ta-da.
// Skill: hand–eye timing (tapping at the right moment for something moving
// toward you). Measured quietly: logs cleared first try, how early or late
// each bounce started, fireflies caught. Rules: lib/noelRollGame.ts, level
// curve: noelRollPlan in lib/gameCurves.ts.

type Phase = 'intro' | 'curl' | 'rolling' | 'stopping' | 'party' | 'done';
type Status = 'cleared' | 'bumped' | 'caught' | 'missed';

// Kailia's Trail painting, in three depths (public/art/trail), in field units
// The field is square: the painted hill (FIELD_H tall) sits at the bottom
// with open sky above it, so on an upright phone the play area is big.
const SKY = 100;
const VIEW_H = FIELD_H + SKY;
const BANDS = [
  { src: '/art/trail/far.webp', top: 0, h: 122, fade: 40, speed: 0.2 },
  { src: '/art/trail/mid.webp', top: 88, h: 132, fade: 26, speed: 0.5 },
  { src: '/art/trail/near.webp', top: 190, h: 110, fade: 24, speed: 1 },
];

// Who is waiting at the bottom of the hill: a new little story every level
// (lib/variety.ts); the friend named is drawn at the picnic.
const PICNICS: { line: string; who: StoryWho }[] = [
  { line: 'The squirrel is having a picnic at the bottom of the hill!', who: 'squirrel' },
  { line: 'The bunnies saved me a carrot cake down the hill!', who: 'rabbit' },
  { line: 'The hedgehog wants to play hide and seek at the bottom!', who: 'hedgehog' },
  { line: 'The frogs are having a puddle party down below!', who: 'frog' },
  { line: 'The deer found a field of flowers at the bottom of the hill!', who: 'deer' },
  { line: 'The koala is waiting with a big bamboo snack!', who: 'koala' },
  { line: 'The raccoon is building a fort at the bottom of the hill!', who: 'raccoon' },
  { line: 'The bees are sharing honey at the bottom of the hill!', who: 'bee' },
];

const TAP_LINE = 'Tap to make me bounce!';
const FINISH_LINE = 'I rolled all the way down the hill! Thank you for helping me bounce!';
const BUMP_LINES = ["Boing! Hee hee, I'm okay!", "Bonk! That tickled! Let's keep rolling!", 'Oopsie! A bouncy log! Wheee!'];

const sfx = {
  hop: () => tones([{ f: 440, t: 0, d: 0.08 }, { f: 660, t: 0.06, d: 0.12 }], 'triangle'),
  // soft and rising, never a falling "wrong" buzz
  bump: () => tones([{ f: 300, t: 0, d: 0.1 }, { f: 420, t: 0.08, d: 0.14 }], 'triangle'),
  catch: () => { buzzGood(); tones([{ f: 880, t: 0, d: 0.08 }, { f: 1175, t: 0.07, d: 0.16 }]); },
  land: () => tones([{ f: 220, t: 0, d: 0.06 }], 'sine'),
};

type View = { t: number; s: number; v: number; phaseT: number; hopAt: number; landAt: number; bumpAt: number; cue: boolean; stopAt: number; status: Map<number, Status> };
const snap = (m: View): View => ({ t: m.t, s: m.s, v: m.v, phaseT: m.phaseT, hopAt: m.hopAt, landAt: m.landAt, bumpAt: m.bumpAt, cue: m.cue, stopAt: m.stopAt, status: new Map(m.status) });

const PARTY_FROM = rollTimes().rock;     // the party plays the roll from the rocking on
const PARTY_LEN = rollTimes().end - PARTY_FROM;

export default function NoelRollPage() {
  const fit = useGameFit('noel-roll');
  const tier = fit.tier;
  const [phase, setPhase] = useState<Phase>('intro');
  const [level, setLevel] = useState(1);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('noel-roll', fit.startLevel)); }, [fit.startLevel]);
  const plan = useMemo(() => noelRollPlan(level, tier), [level, tier]);
  const course = useMemo(() => makeCourse(plan, level), [plan, level]);
  const endAt = useMemo(() => courseEnd(course, plan), [course, plan]);
  const picnic = useMemo(() => levelStories(PICNICS, 'noel-roll', level, 1)[0], [level]);

  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const { layer: burstLayer, fire } = useBursts();
  const [earned, setEarned] = useState(0);
  const [noelLine, setNoelLine] = useState('');
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('happy');

  // ── the simulation (refs, so a frame never waits on React) ──
  const sim = useRef({
    t: 0, s: 0, v: 0, phaseT: 0,
    hopAt: -1, queued: -1, landAt: -9, bumpAt: -9,
    pace: 1, // 1 for every player; only the timing robot slows it (testHook)
    status: new Map<number, Status>(), crossT: new Map<number, number>(),
    stopFrom: 0, stopDist: 0, stopV: 0, stopAt: 0,
    cue: false, bumpsInRow: 0, lastLine: -9,
  });
  const metrics = useRef({ cleared: 0, bumps: 0, caught: 0, bugs: 0, taps: 0, timing: [] as number[], startedAt: 0 });
  // what the screen shows: a copy of the simulation, made every frame
  const [view, setView] = useState<View>({ t: 0, s: 0, v: 0, phaseT: 0, hopAt: -1, landAt: -9, bumpAt: -9, cue: false, stopAt: 0, status: new Map() });
  const phaseRef = useRef<Phase>('intro');
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  // field size: draw in 400 × 300 units, scaled to the field
  const fieldRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(el.clientWidth / FIELD_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  const say = useCallback((line: string, mood: typeof noelMood = 'happy') => { setNoelLine(line); setNoelMood(mood); }, []);

  function startGame() {
    const m = sim.current;
    const turn = 2 * Math.PI * R;
    Object.assign(m, { t: 0, s: 0, v: 0, phaseT: 0, hopAt: -1, queued: -1, landAt: -9, bumpAt: -9, stopFrom: 0, stopDist: 0, stopV: 0, cue: plan.cue, bumpsInRow: 0, lastLine: -9,
      // where he comes to rest: a whole turn past the end of the hill, so he stops face-forward
      stopAt: Math.ceil(endAt / turn) * turn });
    m.status = new Map(); m.crossT = new Map();
    metrics.current = { cleared: 0, bumps: 0, caught: 0, bugs: course.filter(i => i.kind === 'bug').length, taps: 0, timing: [], startedAt: Date.now() };
    chime.good();
    say(`${picnic.line} ${TAP_LINE}`, 'excited');
    setPetMood('idle');
    setView(snap(m));
    setPhase('curl');
  }

  // a tap: bounce now (or right after landing, if he is in the air)
  const tap = useCallback(() => {
    const m = sim.current;
    if (phaseRef.current !== 'rolling') return;
    metrics.current.taps += 1;
    if (m.hopAt < 0) { m.hopAt = m.t; sfx.hop(); }
    else m.queued = m.t;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); tap(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tap]);

  // ── the game loop ──
  useEffect(() => {
    if (phase === 'intro' || phase === 'done') return;
    let raf = 0;
    let last = performance.now();
    const T = rollTimes({ curl: true });
    const tick = (now: number) => {
      const m = sim.current;
      const dt = Math.min(0.05, (now - last) / 1000) * m.pace;
      last = now;
      m.t += dt;
      m.phaseT += dt;
      const ph = phaseRef.current;

      if (ph === 'curl' && m.phaseT >= T.roll) { m.phaseT = 0; setPhase('rolling'); }

      if (ph === 'rolling' || ph === 'stopping') {
        if (ph === 'rolling') {
          // speed up gently at the start and after a bump
          m.v = Math.min(plan.speed, m.v + plan.speed * 1.6 * dt);
          m.s += m.v * dt;
        } else {
          // slowing to a stop on a whole turn, so he stops face-forward
          const q = Math.min(1, m.phaseT * m.stopV / (2 * m.stopDist));
          m.s = m.stopFrom + m.stopDist * (1 - (1 - q) * (1 - q));
          m.v = m.stopV * (1 - q);
          if (q >= 1 && m.hopAt < 0) { m.phaseT = 0; setPhase('party'); setPetMood('dance'); }
        }
        // the bounce
        if (m.hopAt >= 0 && m.t - m.hopAt > plan.hop) {
          m.hopAt = -1; m.landAt = m.t; sfx.land();
          if (m.queued >= 0 && m.t - m.queued < 0.25 && ph === 'rolling') { m.hopAt = m.t; sfx.hop(); }
          m.queued = -1;
        }
        const lift = m.hopAt >= 0 ? hopLift(m.t - m.hopAt, plan.hop) : 0;

        // what Noel meets
        for (const it of course) {
          if (m.status.has(it.id)) continue;
          const rel = it.at - m.s; // + = still ahead
          if (it.kind === 'bug') {
            const mid = lift + R;
            if (Math.abs(rel) < R && Math.abs(mid - it.y) < R + BUG_R) {
              m.status.set(it.id, 'caught');
              metrics.current.caught += 1;
              sfx.catch();
              fire(((NOEL_X + rel) / FIELD_W) * 100, ((VIEW_H - GROUND - it.y) / VIEW_H) * 100, ['#FDE68A', '#FFFFFF', '#BBF7D0'], 10, 40);
              setPetMood('cheer');
            } else if (rel < -R) m.status.set(it.id, 'missed');
            continue;
          }
          const half = hitHalf(it.kind);
          if (rel <= 0 && !m.crossT.has(it.id)) m.crossT.set(it.id, m.t);
          if (Math.abs(rel) < half && lift < OBSTACLE[it.kind].h) {
            // bump: never a fail. Boing, the log rolls aside, he keeps going.
            m.status.set(it.id, 'bumped');
            metrics.current.bumps += 1;
            m.bumpAt = m.t;
            m.v *= 0.45;
            m.bumpsInRow += 1;
            sfx.bump();
            setPetMood('oops');
            if (m.bumpsInRow >= 2 && !m.cue) {
              m.cue = true;
              say("Tap when the log glows, and I'll bounce right over!", 'thinking');
              m.lastLine = m.t;
            } else if (m.t - m.lastLine > 4) {
              say(BUMP_LINES[metrics.current.bumps % BUMP_LINES.length], 'excited');
              m.lastLine = m.t;
            }
          } else if (rel < -half) {
            m.status.set(it.id, 'cleared');
            metrics.current.cleared += 1;
            m.bumpsInRow = 0;
            // how early (−) or late (+) the bounce began against the best moment
            const cross = m.crossT.get(it.id) ?? m.t;
            const took = m.hopAt >= 0 ? m.hopAt : m.landAt - plan.hop;
            metrics.current.timing.push(Math.round((took - (cross - plan.hop / 2)) * 1000));
          }
        }

        // the bottom of the hill: slow down to a stop by the picnic
        // (he stops on a whole turn, m.stopAt, set at the start, so the picnic is right there)
        if (ph === 'rolling' && m.s >= m.stopAt - Math.max(m.v * 0.7, R * 2)) {
          m.stopFrom = m.s;
          m.stopDist = Math.max(1, m.stopAt - m.s);
          m.stopV = Math.max(m.v, plan.speed * 0.6);
          m.phaseT = 0;
          setPhase('stopping');
          say('Wheee! Here comes the bottom of the hill!', 'excited');
        }
      }

      if (ph === 'party' && m.phaseT > PARTY_LEN + 1.1) {
        const mt = metrics.current;
        const obstacles = course.filter(i => i.kind !== 'bug').length;
        const slips = mt.bumps;
        const avgTiming = mt.timing.length ? mt.timing.reduce((a, b) => a + Math.abs(b), 0) / mt.timing.length : 0;
        logQuestMetric('fine motor', 'noel-roll', {
          level,
          accuracy: Math.round((mt.cleared / Math.max(1, obstacles)) * 100),
          attempts: mt.taps,
          bumps: mt.bumps,
          fireflies: mt.caught,
          fireflyTotal: mt.bugs,
          avgTimingMs: Math.round(avgTiming),
          speed: Math.round(plan.speed),
          totalMs: Date.now() - mt.startedAt,
        });
        const stars = levelStarlight(level, slips);
        awardStarlight(stars);
        setEarned(stars);
        recordGameLevel('noel-roll', level, roundEase(slips, obstacles));
        chime.fanfare();
        setPhase('done');
        return;
      }
      setView(snap(m));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, plan, course, endAt, level, fire, say, setPetMood]);

  // the robot players (tests/) read the hill from here; nothing for real players
  useEffect(() => {
    testHook('noel-roll', {
      next: () => {
        const m = sim.current;
        const it = course.find(i => !m.status.has(i.id) && i.at - m.s > -R);
        return { phase: phaseRef.current, airborne: m.hopAt >= 0, kind: it?.kind ?? null, y: it?.y ?? 0, ttc: it ? (it.at - m.s) / Math.max(1, m.v) : null, v: m.v, speed: plan.speed, hop: plan.hop };
      },
      result: () => ({ ...metrics.current, status: [...sim.current.status.values()] }),
      // a robot's tap arrives 0.2-0.5 s late on a busy check machine (a finger's
      // is instant), so the timing check plays the hill in slow motion
      pace: (f: number) => { sim.current.pace = f; },
    });
  }, [course, plan]);

  // ── what to draw this frame ──
  const m = view;
  const T = rollTimes({ curl: true });
  let pose: RollPose;
  if (phase === 'curl' || phase === 'intro') {
    pose = { ...rollPose(Math.min(m.phaseT, T.roll - 0.001), { curl: true }), x: 0 };
  } else if (phase === 'rolling' || phase === 'stopping') {
    const lift = m.hopAt >= 0 ? hopLift(m.t - m.hopAt, plan.hop) : 0;
    const sinceLand = m.t - m.landAt;
    const sinceBump = m.t - m.bumpAt;
    let sq = sinceLand < 0.12 ? 0.13 * (1 - sinceLand / 0.12) : 0;
    if (sinceBump < 0.25) sq = Math.max(sq, 0.12 * Math.sin((sinceBump / 0.25) * Math.PI));
    const sy = 1 - sq;
    pose = { frame: 'ball', x: 0, lift: lift / R, angle: m.s / R, sx: 1 / sy, sy, tail: 0.7 * Math.min(1, m.v / plan.speed) }; // a shorter scarf here, so it stays clear of Kailia running behind
  } else {
    pose = rollPose(PARTY_FROM + m.phaseT);
  }
  const moving = phase === 'rolling' || phase === 'stopping';
  // the picnic waits just past where Noel comes to rest
  const picnicX = NOEL_X + (m.stopAt - m.s) + 56;
  // the "tap now" glow for the next log or rock
  let glowId = -1;
  if (m.cue && phase === 'rolling') {
    const next = course.find(i => i.kind !== 'bug' && !m.status.has(i.id));
    if (next && m.v > 0) {
      const w = tapWindow(plan, next.kind as 'log' | 'rock');
      const ttc = (next.at - m.s) / m.v;
      if (-ttc >= w.early - 0.05 && -ttc <= w.late + 0.05) glowId = next.id;
    }
  }
  const sizes = { noel: BALL * k, kailia: 70 * k };

  return (
    <main className="min-h-screen pb-6 relative overflow-hidden" style={{ background: 'linear-gradient(180deg, #0f2a1d 0%, #143726 60%, #0c2318 100%)', isolation: 'isolate' }}>
      <GameBackdrop mode="play" />
      {/* the square hill grows with the screen: as big as fits under the title and Noel's words */}
      <div data-play-col className="mx-auto px-3" style={{ width: 'min(100%, calc(100dvh - 190px + 24px), 44rem)' }}>
        <div className="flex items-center justify-between pt-4 pb-2 px-1">
          <Link href="/play" className="kp-back text-sm font-bold text-emerald-100">← Map</Link>
          <h1 className="text-xl font-extrabold text-white drop-shadow">
            Noel&apos;s Roll <span className="text-xs font-bold text-yellow-300 align-middle ml-1 px-2 py-0.5 rounded-full" style={{ background: 'rgba(253,224,71,0.15)', border: '1px solid rgba(253,224,71,0.4)' }}>Lv {level}</span>
          </h1>
          <span className="w-16" />
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Noel's Roll"
              theme={{ bg: 'radial-gradient(130% 85% at 50% 0%, #2F855A 0%, #1C4532 50%, #0B2A1C 100%)', accent: '#9AE6B4', accent2: '#38A169' }}
              pet={pet}
              story={<><p>
                I love rolling down hills! I curl up into a <strong>panda ball</strong> and whoosh!
              </p>
              <p>
                <strong>Tap to make me bounce</strong> over logs and rocks, and up to catch the fireflies on the way down!
              </p></>}
              extras={<div className="flex items-end justify-center gap-4" style={{ height: 80 }}>
                {/* only things on the hill here: Noel himself already stands at the top of this screen */}
                <LogArt w={50} />
                <span style={{ marginBottom: 36 }}><GlowBug size={36} /></span>
                <RockArt w={40} />
              </div>}
              levels={<LevelPath gameId="noel-roll" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Roll, Noel, roll!</>}
              onStart={startGame}
              footer={<SkillIntro gameId="noel-roll" />}
            />
          </div>
        )}

        {phase !== 'intro' && phase !== 'done' && (
          <>
            <div ref={fieldRef} data-play-field data-wide data-noel-roll-field data-phase={phase}
              onPointerDown={e => { e.preventDefault(); tap(); }}
              className="relative w-full rounded-[28px] overflow-hidden select-none"
              style={{ aspectRatio: '1 / 1', ['--kp-ar' as string]: '1', touchAction: 'none', cursor: 'pointer',
                boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.3), 0 10px 0 rgba(0,0,0,0.25)',
                background: 'linear-gradient(180deg, #6cc8f5 0%, #bfe7fb 52%, #e3f6ff 66%)' } as CSSProperties}>
              <div className="absolute left-0 top-0" style={{ width: FIELD_W, height: VIEW_H, transform: `scale(${k})`, transformOrigin: '0 0' }}>
                {/* a few clouds drift by on their own */}
                {[{ top: 14, s: 60, d: 48, delay: 6 }, { top: 58, s: 42, d: 64, delay: 30 }].map((c, i) => (
                  <div key={i} className="fg-drift absolute left-0 pointer-events-none" style={{ top: c.top, animationDuration: `${c.d}s`, animationDelay: `${-c.delay}s`, opacity: 0.7 }}>
                    <Cloud size={c.s} />
                  </div>
                ))}
                {/* the hill slides past in three depths */}
                {BANDS.map(b => (
                  <div key={b.src} className="absolute left-0 right-0 pointer-events-none" style={{
                    top: SKY + b.top, height: b.h,
                    ...(b.fade ? { maskImage: `linear-gradient(to bottom, transparent 0, #000 ${b.fade}px)`, WebkitMaskImage: `linear-gradient(to bottom, transparent 0, #000 ${b.fade}px)` } : {}),
                    backgroundImage: `url(${b.src})`, backgroundRepeat: 'repeat-x', backgroundSize: 'auto 100%',
                    backgroundPositionX: -m.s * b.speed,
                  }} />
                ))}

                {/* the friend's picnic at the bottom of the hill */}
                {picnicX < FIELD_W + 80 && (
                  <div className="absolute" style={{ left: picnicX, bottom: GROUND - 2, width: 0, height: 0 }}>
                    <div className="absolute" style={{ left: -6, bottom: -6, width: 96, height: 18, borderRadius: '50%', background: 'repeating-linear-gradient(90deg, #F87171 0 12px, #FFF7E6 12px 24px)', border: '2px solid #3b2416', opacity: 0.95 }} />
                  </div>
                )}
              </div>

              {/* friends, drawn in screen px so their own sizes stay crisp */}
              {picnicX < FIELD_W + 80 && (
                <>
                  <StoryGuest who={picnic.who} x={((picnicX + 54) / FIELD_W) * 100} y={((VIEW_H - GROUND) / VIEW_H) * 100} size={46 * k} cheer={phase === 'party'} z={4} />
                  <div data-pet>
                    <Actor art={pet.art} name={pet.name} x={((picnicX + 20) / FIELD_W) * 100} y={((VIEW_H - GROUND) / VIEW_H) * 100} h={52 * k} mood={petMood} moodKey={petMoodKey} z={5} />
                  </div>
                </>
              )}

              {/* Kailia runs along behind, a little further up the path */}
              <div data-actor="kailia" className="absolute pointer-events-none" style={{ left: (NOEL_X - 132) * k, bottom: (GROUND + 12) * k, zIndex: 8 }}>
                <RunnerSprite character="kailia" action={moving ? 'run' : 'idle'} width={sizes.kailia * 0.95} height={sizes.kailia} />
              </div>

              {/* logs, rocks and fireflies */}
              {course.map(it => {
                const x = NOEL_X + (it.at - m.s);
                if (x < -60 || x > FIELD_W + 60) return null;
                const st = m.status.get(it.id);
                if (it.kind === 'bug') {
                  return (
                    <div key={it.id} data-bug data-status={st ?? ''} className="absolute pointer-events-none" style={{
                      left: x * k, bottom: (GROUND + it.y) * k, zIndex: 6,
                      transition: st ? 'transform 0.6s ease-out, opacity 0.6s' : undefined,
                      // caught: it zips up into Noel's glow; missed: it flutters off happily
                      transform: st === 'caught' ? 'translate(-50%, -160%) scale(0.6)' : st === 'missed' ? 'translate(-50%, -120%)' : 'translate(-50%, 50%)',
                      opacity: st ? 0 : 1,
                    }}>
                      <GlowBug size={30 * k} seed={it.id} happy={st === 'caught'} />
                    </div>
                  );
                }
                const o = OBSTACLE[it.kind];
                return (
                  <div key={it.id} data-obstacle={it.kind} data-status={st ?? ''} className="absolute pointer-events-none" style={{
                    left: (x - o.half) * k, bottom: GROUND * k, width: o.half * 2 * k, height: o.h * k, zIndex: 5,
                    transition: st === 'bumped' ? 'transform 0.7s ease-out, opacity 0.7s' : undefined,
                    transformOrigin: '50% 100%',
                    ...(st === 'bumped' ? { transform: `translate(${22 * k}px, ${6 * k}px) rotate(70deg)`, opacity: 0.35 } : {}),
                  }}>
                    {glowId === it.id && <span data-cue className="absolute rounded-full hint-glow" style={{ inset: -10 * k, border: '3px solid rgba(255,255,255,0.95)', boxShadow: '0 0 18px rgba(253,230,138,0.95)' }} />}
                    {it.kind === 'log' ? <LogArt w={o.half * 2 * k} /> : <RockArt w={o.half * 2 * k} />}
                  </div>
                );
              })}

              {/* Noel */}
              <div className="absolute pointer-events-none" style={{ left: NOEL_X * k, bottom: GROUND * k, width: 0, height: 0, zIndex: 7 }}>
                <NoelRollView size={sizes.noel} pose={pose} style={{ position: 'absolute', left: -sizes.noel * 0.8, bottom: 0, width: sizes.noel * 1.6, height: sizes.noel * 1.6 }} />
              </div>

              {burstLayer}
            </div>

            <div className="flex items-center gap-3 mt-2 rounded-2xl p-2.5" style={{ background: 'rgba(255,255,255,0.08)', border: '1.5px solid rgba(255,255,255,0.15)' }}>
              <PandaSprite size={46} expression={noelMood} style={{ flexShrink: 0 }} />
              <div data-read-aloud className="rounded-2xl px-3 py-2 text-lg font-bold text-gray-900 bg-white relative">
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0" style={{ borderTop: '7px solid transparent', borderBottom: '7px solid transparent', borderRight: '9px solid white' }} />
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
            theme={{ bg: 'linear-gradient(135deg, #1C4532, #2F855A)', accent: '#9AE6B4', accent2: '#38A169' }}
            pet={pet}
            trophy={<span className="inline-block"><GlowBug size={84} happy /></span>}
            message={<>{FINISH_LINE}</>}
            earned={earned}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('noel-roll', level)); setPhase('intro'); }}>{nextLabel('noel-roll', level)} <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}

// ── Props on the hill (small painted-style props, warm brown outline) ──
function LogArt({ w }: { w: number }) {
  return (
    <svg viewBox="0 0 40 30" width={w} height={w * 0.75} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      <g filter="url(#kp-brush)">
        <rect x="2" y="6" width="34" height="22" rx="10" fill="#A0683A" stroke="#3b2416" strokeWidth="2" />
        <path d="M8 12 Q18 10 30 13 M8 21 Q19 19 30 22" stroke="#7A4A24" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <ellipse cx="33" cy="17" rx="6" ry="10.5" fill="#E7C08A" stroke="#3b2416" strokeWidth="2" />
        <ellipse cx="33" cy="17" rx="3" ry="5.5" fill="none" stroke="#B9824B" strokeWidth="1.4" />
        <path d="M14 6 Q15 1 19 2 Q17 4 18 6" fill="#6FBF5A" stroke="#3b2416" strokeWidth="1.2" />
      </g>
    </svg>
  );
}
function RockArt({ w }: { w: number }) {
  return (
    <svg viewBox="0 0 32 26" width={w} height={w * 0.8125} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      <g filter="url(#kp-brush)">
        <path d="M3 25 Q1 13 9 7 Q16 1 24 6 Q31 11 30 25 Z" fill="#A8A29E" stroke="#3b2416" strokeWidth="2" strokeLinejoin="round" />
        <path d="M10 10 Q14 7 18 8" stroke="#E7E5E4" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M5 22 Q9 18 13 21" stroke="#7FAF5E" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
