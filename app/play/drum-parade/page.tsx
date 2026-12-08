'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import { CritterSprite, type SpeciesKey } from '@/components/characters/CritterSprite';
import SkillIntro from '@/components/SkillIntro';
import LevelPath from '@/components/LevelPath';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import KailiaActor from '@/components/games/KailiaActor';
import { usePlayPet } from '@/components/games/playPet';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import { chime } from '@/components/friends/voice';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { roundEase } from '@/lib/ageBands';
import { buzzGood } from '@/lib/haptics';
import { logQuestMetric } from '@/lib/metrics';
import { awardStarlight, recordGameLevel, levelStarlight, levelAfter } from '@/lib/rewards';
import { soundEnabled } from '@/lib/accessibility';
import { audioCtx, sfxOut } from '@/lib/sfx';
import { say, hushOwn } from '@/lib/voice';
import { testHook } from '@/lib/testHooks';
import {
  drumBeat, beatTimes, beatMsFor, judgeBeat, paradeFor, ROUNDS, mixedFor,
  DRUM_LISTEN, DRUM_YOUR_TURN, DRUM_AGAIN, DRUM_ALONG, DRUM_GOOD, type DrumBeat,
} from '@/lib/drumParade';

// ─── Drum Parade ─────────────────────────────────────────────────────────────
// Echo Caves (processing: listening and copying a rhythm). The friend plays
// a beat on its little drum, the lights on the beat line show it, and the
// child copies it on the big drum below the scene. Each beat copied brings
// a new animal into the lantern parade; at the end the whole parade marches
// off down the street. A miss is never wrong: "let's listen once more". Two
// misses and we play it together, the lights glowing on each tap.
// Music is off here (a listening game: components/GameMusic.tsx), and I stay
// quiet while the beat plays. Content and level plan: lib/drumParade.ts.
// Look: Lantern & Paper (night street, paper lanterns, one gold drum to tap).

const OWNER = 'drum-parade';
const INK = '#1F2340';
const PAPER = '#F6EEDF';
const CREAM = '#FFF7E6';
const LANTERN = '#F4AE3F';
const LEAF = '22px 6px 22px 6px';
const LEAF_S = '16px 5px 16px 5px';

/** A soft drum: a low thump plus a little skin noise. `small` is the friend's drum. */
function drumSound(small = false) {
  if (!soundEnabled()) return;
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(); const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(small ? 220 : 150, t);
    osc.frequency.exponentialRampToValueAtTime(small ? 110 : 60, t + 0.18);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g).connect(sfxOut(ctx)); osc.start(t); osc.stop(t + 0.32);
    const len = Math.floor(ctx.sampleRate * 0.06);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const n = ctx.createBufferSource(); n.buffer = buf;
    const ng = ctx.createGain(); ng.gain.value = small ? 0.08 : 0.12;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = small ? 2400 : 1600;
    n.connect(f).connect(ng).connect(sfxOut(ctx)); n.start(t);
  } catch { /* sound optional */ }
}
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
  good: () => { buzzGood(); playNotes([{ f: 523, t: 0, d: 0.1 }, { f: 659, t: 0.08, d: 0.1 }, { f: 988, t: 0.16, d: 0.22 }]); },
  hmm: () => playNotes([{ f: 392, t: 0, d: 0.14 }, { f: 349, t: 0.14, d: 0.2 }]),
  fanfare: () => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.12, d: 0.15 }, { f: 784, t: 0.24, d: 0.15 }, { f: 1047, t: 0.36, d: 0.45 }]),
};

const GROUND = 95;
const PET_X = 13;
const KAILIA_X = 33;
const MARCH = [56, 66, 76, 86, 96];

/** A drum, painted. `hit` re-keys the squash. */
function Drum({ size, hit, glow = false }: { size: number; hit: number; glow?: boolean }) {
  return (
    <svg key={hit} viewBox="0 0 100 80" width={size} height={size * 0.8} aria-hidden="true" className={hit ? 'dp-hit' : ''} style={{ overflow: 'visible' }}>
      <g filter="url(#kp-brush)">
        <path d="M8 26 V58 Q50 78 92 58 V26" fill="#A63D62" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M8 30 L22 64 M30 34 L44 70 M56 34 L70 70 M78 30 L90 58 M22 30 L8 54 M44 34 L30 68 M70 34 L56 70 M92 30 L80 64" stroke={LANTERN} strokeWidth="2.5" />
        <path d="M8 56 Q50 76 92 56" fill="none" stroke={INK} strokeWidth="4" />
        <ellipse cx="50" cy="26" rx="42" ry="14" fill={glow ? '#FFF1C1' : CREAM} stroke={INK} strokeWidth="3" />
        <ellipse cx="50" cy="26" rx="30" ry="9" fill="none" stroke="#EADBC2" strokeWidth="2" />
      </g>
    </svg>
  );
}

/** A night street in the village: stars, roofs, strings of paper lanterns. */
function Street() {
  const lanterns = Array.from({ length: 9 }, (_, i) => 6 + i * 11);
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <rect width="100" height="100" fill="#151A33" />
      {[[8, 8], [22, 14], [38, 6], [61, 11], [77, 5], [92, 13], [50, 18]].map(([x, y], i) => (
        <circle key={i} className="dp-twinkle" style={{ animationDelay: `${i * 0.5}s` }} cx={x} cy={y} r="0.6" fill="#FFF1C1" />
      ))}
      <circle cx="84" cy="16" r="5" fill="#FFF1C1" opacity="0.9" />
      {/* big dark areas stay out of the brush filter (its grain shows as light smoke on night colors) */}
      <g>
        <path d="M0 62 V40 L9 31 L18 40 V62z M18 62 V44 L28 35 L38 44 V62z M60 62 V42 L71 32 L82 42 V62z M82 62 V38 L91 30 L100 38 V62z" fill="#2B3160" stroke={INK} strokeWidth="0.6" />
        {[[5, 47], [12, 47], [25, 50], [31, 50], [66, 48], [75, 48], [88, 45], [94, 45]].map(([x, y], i) => <rect key={i} x={x} y={y} width="3.2" height="4" fill="#F4AE3F" opacity="0.85" />)}
        <rect y="62" width="100" height="38" fill="#3A2F45" />
        <path d="M0 62 H100" stroke={INK} strokeWidth="0.8" />
        {[70, 80, 92].map(y => <path key={y} d={`M0 ${y} H100`} stroke="#4A3D57" strokeWidth="0.5" />)}
        {[[10, 62, 70], [30, 70, 80], [55, 62, 70], [75, 70, 80], [90, 80, 92], [45, 80, 92], [20, 80, 92], [65, 92, 100]].map(([x, a, b], i) => <path key={i} d={`M${x} ${a} V${b}`} stroke="#4A3D57" strokeWidth="0.5" />)}
      </g>
      {/* the lantern string sways */}
      <g className="dp-sway" style={{ transformOrigin: '50% 0%' }}>
        <path d="M0 20 Q50 32 100 20" fill="none" stroke={INK} strokeWidth="0.45" />
        {lanterns.map((x, i) => {
          const y = 20 + 12 * (1 - Math.pow((x - 50) / 50, 2)) * 0.98;
          const c = i % 3 === 0 ? '#A63D62' : i % 3 === 1 ? LANTERN : '#2E5B45';
          return (
            <g key={i}>
              <circle cx={x} cy={y + 5} r="5" fill={c} opacity="0.22" />
              <rect x={x - 2.2} y={y + 1} width="4.4" height="7" rx="2" fill={c} stroke={INK} strokeWidth="0.35" />
              <path d={`M${x - 1.4} ${y + 1} H${x + 1.4} M${x - 1.4} ${y + 8} H${x + 1.4}`} stroke={INK} strokeWidth="0.5" />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

interface Marcher { who: SpeciesKey; x: number; n: number; }

export default function DrumParadePage() {
  const fit = useGameFit('drum-parade');
  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<'intro' | 'playing' | 'levelDone'>('intro');
  const story = useMemo(() => paradeFor(level), [level]);
  const beats = useMemo(() => Array.from({ length: ROUNDS }, (_, r) => drumBeat(level, r)), [level]);
  const beatMs = beatMsFor(level);
  const countOnly = fit.look.band === 'together';

  const [round, setRound] = useState(0);
  const [mode, setMode] = useState<'wait' | 'listen' | 'turn' | 'judge'>('wait');
  const [along, setAlong] = useState(false);
  const [lit, setLit] = useState(-1);          // the dot lit while the friend plays
  const [kidTaps, setKidTaps] = useState(0);   // dots the child has filled
  const [petHit, setPetHit] = useState(0);
  const [kidHit, setKidHit] = useState(0);
  const [kailiaHop, setKailiaHop] = useState(0);
  const [marchers, setMarchers] = useState<Marcher[]>([]);
  const [marchOff, setMarchOff] = useState(false);
  const [noelLine, setNoelLine] = useState('');
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('excited');
  const [earned, setEarned] = useState(0);
  const tapsRef = useRef<number[]>([]);
  const missesRef = useRef(0);
  const statsRef = useRef({ misses: 0, firstTry: 0, along: 0, startedAt: 0 });
  const modeRef = useRef(mode);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => { timers.current.forEach(clearTimeout); if (idle.current) clearTimeout(idle.current); hushOwn(OWNER); }, []);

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

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('drum-parade', fit.startLevel)); }, [fit.startLevel]);

  const beat: DrumBeat | undefined = beats[round];
  const times = useMemo(() => (beat ? beatTimes(beat, beatMs) : []), [beat, beatMs]);

  /** The friend plays the beat, then it's the child's turn. */
  const playBeat = useCallback((r: number, withAlong: boolean) => {
    const b = beats[r];
    if (!b) return;
    const ts = beatTimes(b, beatMs);
    tapsRef.current = []; setKidTaps(0); setLit(-1);
    setMode('listen'); modeRef.current = 'listen';
    setNoelLine(DRUM_LISTEN); setNoelMood('happy');
    let started = false;
    const go = () => {
      if (started) return; started = true;
      ts.forEach((t, i) => later(() => { drumSound(true); setPetHit(n => n + 1); setLit(i); }, 250 + t));
      later(() => {
        setLit(-1);
        const line = withAlong ? DRUM_ALONG : DRUM_YOUR_TURN;
        setNoelLine(line); setNoelMood('excited');
        setMode('turn'); modeRef.current = 'turn';
        say(line, { owner: OWNER });
        testHook('drumParade', { level, round: r, of: ROUNDS, times: ts, along: withAlong, state: 'turn' });
        // playing together: the lights show the beat again while the child taps
        if (withAlong) ts.forEach((t, i) => later(() => setLit(i), 900 + t));
      }, 250 + ts[ts.length - 1] + 700);
    };
    say(DRUM_LISTEN, { owner: OWNER, onDone: () => later(go, 200) });
    later(go, 2600);
  }, [beats, beatMs, level]);

  const startLevel = useCallback(() => {
    timers.current.forEach(clearTimeout); timers.current = [];
    statsRef.current = { misses: 0, firstTry: 0, along: 0, startedAt: Date.now() };
    missesRef.current = 0;
    setRound(0); setAlong(false); setMarchOff(false);
    setMarchers([{ who: story.who, x: MARCH[0], n: 0 }]);
    setPhase('playing'); setMode('wait');
    setNoelLine(story.hello); setNoelMood('excited');
    say(story.hello, { owner: OWNER });
    later(() => playBeat(0, false), 3600);
  }, [story, playBeat]);

  function judge() {
    if (idle.current) { clearTimeout(idle.current); idle.current = null; }
    if (modeRef.current !== 'turn' || !beat) return;
    setMode('judge'); modeRef.current = 'judge';
    const ok = judgeBeat(beat, tapsRef.current, countOnly || along);
    if (ok) {
      if (missesRef.current === 0) statsRef.current.firstTry += 1;
      sfx.good();
      setPetMood('cheer');
      const good = DRUM_GOOD[round % DRUM_GOOD.length];
      setNoelLine(good); setNoelMood('celebrating');
      say(good, { owner: OWNER });
      fire(50, 60, [LANTERN, CREAM, '#A63D62', '#2E5B45'], 12, 80);
      // a new friend walks in to join the parade
      const who = story.joiners[round % story.joiners.length];
      setMarchers(ms => [...ms, { who, x: 115, n: ms.length }]);
      later(() => setMarchers(ms => ms.map((m, i) => (i === ms.length - 1 ? { ...m, x: MARCH[Math.min(i, MARCH.length - 1)] } : m))), 60);
      if (round + 1 < ROUNDS) {
        later(() => {
          missesRef.current = 0; setAlong(false);
          setRound(round + 1); playBeat(round + 1, false);
        }, 2600);
        return;
      }
      // the whole parade marches off down the street
      later(() => {
        setMarchOff(true);
        setNoelLine(story.done); setNoelMood('celebrating');
        say(story.done, { owner: OWNER });
        sfx.fanfare();
        fire(70, 55, [LANTERN, CREAM, '#A63D62', '#2E5B45'], 20, 110);
        const s = statsRef.current;
        logQuestMetric('processing', 'drum-parade', {
          level, rounds: ROUNDS, taps: beat.taps, mixed: mixedFor(level) ? 1 : 0, firstTry: s.firstTry,
          misses: s.misses, playedTogether: s.along, totalMs: Date.now() - s.startedAt,
        });
        setEarned(levelStarlight(level, s.misses));
        awardStarlight(levelStarlight(level, s.misses));
        recordGameLevel('drum-parade', level, roundEase(s.misses, ROUNDS));
      }, 2200);
      later(() => setPhase('levelDone'), 5600);
      return;
    }
    statsRef.current.misses += 1;
    missesRef.current += 1;
    sfx.hmm();
    setPetMood('oops');
    const together = missesRef.current >= 2;
    if (together) { statsRef.current.along += 1; setAlong(true); }
    setNoelLine(DRUM_AGAIN); setNoelMood('thinking');
    say(DRUM_AGAIN, { owner: OWNER, onDone: () => later(() => playBeat(round, together), 300) });
  }

  function tapDrum(e: React.PointerEvent) {
    e.preventDefault();
    drumSound();
    setKidHit(n => n + 1);
    setKailiaHop(n => n + 1);
    if (modeRef.current !== 'turn' || !beat) return; // free drumming while waiting
    hushOwn(OWNER);
    tapsRef.current.push(e.timeStamp);
    const n = tapsRef.current.length;
    setKidTaps(n);
    if (idle.current) clearTimeout(idle.current);
    if (n >= beat.taps) { idle.current = setTimeout(judge, 280); return; }
    // a pause much longer than the beat's longest gap means the child stopped
    idle.current = setTimeout(judge, Math.max(2000, beatMs * 3.2));
  }

  function tickle() {
    chime.tap();
    if (phase === 'playing' && mode === 'turn') { playBeat(round, along); return; }
    setPetMood('dance');
    later(() => setPetMood('idle'), 1300);
  }

  const span = times.length ? times[times.length - 1] : 1;

  return (
    <main className="relative overflow-hidden min-h-screen pb-6" style={{ background: '#151A33', isolation: 'isolate' }}>
      <style>{`
        @keyframes dp-twinkle { 0%,100% { opacity: .3 } 50% { opacity: 1 } }
        .dp-twinkle { animation: dp-twinkle 2.4s steps(6) infinite; }
        @keyframes dp-sway { 0%,100% { transform: rotate(-0.6deg) } 50% { transform: rotate(0.6deg) } }
        .dp-sway { animation: dp-sway 5s steps(30) infinite; }
        @keyframes dp-hit { 0% { transform: scale(1) } 25% { transform: scale(1.08, .88) } 60% { transform: scale(.97, 1.04) } 100% { transform: scale(1) } }
        .dp-hit { animation: dp-hit 0.22s ease-out; transform-origin: 50% 80%; }
        @keyframes dp-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-6%) } }
        .dp-bob > span { animation: dp-bob 0.6s steps(4) infinite; }
        @media (prefers-reduced-motion: reduce) { .dp-twinkle, .dp-sway, .dp-hit, .dp-bob > span { animation: none } }
      `}</style>
      <GameBackdrop mode="play" />
      <div data-play-col className="max-w-md lg:max-w-6xl mx-auto px-3 lg:px-8 relative">

        <div className="flex items-center justify-between pt-4 pb-2 px-1 relative z-10">
          <Link href="/play" className="kp-back h-11 px-3 inline-flex items-center text-sm font-bold"
            style={{ background: CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 3px 0 ${INK}`, fontFamily: 'var(--ks-display, inherit)' }}>← Map</Link>
          <h1 className="text-xl font-extrabold" style={{ color: CREAM, fontFamily: 'var(--ks-display, inherit)' }}>
            Drum Parade <span className="text-sm font-bold ml-1" style={{ color: LANTERN }}>Level {level}</span>
          </h1>
          <span className="w-16" aria-hidden="true" />
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Drum Parade"
              theme={{ bg: 'radial-gradient(120% 80% at 50% 0%, #2B3160 0%, #1F2340 55%, #151A33 100%)', accent: LANTERN, accent2: '#E38B1E' }}
              pet={pet}
              story={<><p>Tonight there is a lantern parade in the village, and it needs a drummer!</p>
                <p>Listen to the little drum, then play the same beat on the big drum. Every beat you copy brings a new friend into the parade!</p></>}
              extras={<div className="flex items-end justify-center"><span className="float inline-block"><Drum size={84} hit={0} /></span></div>}
              levels={<LevelPath gameId="drum-parade" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Start the parade</>}
              onStart={startLevel}
              footer={<SkillIntro gameId="drum-parade" />}
            />
          </div>
        )}

        {phase === 'playing' && (
          <div className="relative z-10 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-x-8 lg:items-start lg:mt-2">
            <div ref={fieldRef} data-play-field className="relative w-full overflow-hidden select-none"
              style={{ aspectRatio: '1 / 0.84', borderRadius: LEAF, border: `2.5px solid ${INK}`, boxShadow: `0 6px 0 ${INK}` }}>
              <Street />
              {/* the friend's little drum */}
              <div className="absolute pointer-events-none" style={{ left: `${PET_X + 10}%`, top: `${GROUND - 2}%`, transform: 'translate(-50%,-100%)', zIndex: 6 }}>
                <Drum size={Math.round(40 * sc)} hit={petHit} glow={lit >= 0 && mode === 'listen'} />
              </div>
              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={PET_X} y={GROUND} h={Math.round(62 * sc)}
                  mood={mode === 'listen' ? 'talk' : petMood} moodKey={petMoodKey} moveMs={600} onTap={tickle} z={7} tapLabel={`Hear ${pet.name}'s beat again`} />
              </div>
              <KailiaActor x={KAILIA_X} y={GROUND} h={Math.round(96 * sc)} hop={kailiaHop} moveMs={900} />
              {/* the parade */}
              {marchers.map((m, i) => (
                <div key={`${m.who}-${m.n}`} data-story-friend={m.who} data-marcher={i} className="absolute pointer-events-none dp-bob"
                  style={{ left: `${marchOff ? m.x + 70 : m.x}%`, top: `${GROUND}%`, transform: 'translate(-50%,-100%)', zIndex: 5,
                    transition: `left ${marchOff ? 2.6 : 1.1}s ${marchOff ? 'linear' : 'cubic-bezier(.45,.05,.4,1)'}` }}>
                  <span className="inline-block" style={{ animationDelay: `${i * 0.15}s` }}><CritterSprite species={m.who} size={Math.round((i === 0 ? 62 : 52) * sc)} /></span>
                </div>
              ))}
              {burstLayer}
            </div>
            {/* on a computer everything else stacks in the right column */}
            <div className="lg:col-start-2">

            {/* the beat line: a light for every tap, spaced like the beat */}
            <div data-beat-line className="relative mt-3 lg:mt-0 lg:col-start-2 h-12 mx-6" aria-hidden="true">
              <div className="absolute left-0 right-0 top-1/2 h-[3px] -translate-y-1/2" style={{ background: 'rgba(246,238,223,0.25)' }} />
              {times.map((t, i) => {
                const on = lit === i || i < kidTaps;
                return (
                  <span key={`${round}-${i}`} data-beat-dot={i} data-on={on ? 'yes' : 'no'} className="absolute top-1/2 inline-block"
                    style={{
                      left: `${times.length > 1 ? (t / span) * 100 : 50}%`, width: 26, height: 26, transform: `translate(-50%,-50%) scale(${lit === i ? 1.25 : 1})`,
                      borderRadius: '13px 4px 13px 4px', border: `2.5px solid ${INK}`,
                      background: i < kidTaps ? LANTERN : lit === i ? '#FFF1C1' : 'rgba(246,238,223,0.2)',
                      boxShadow: lit === i ? '0 0 16px rgba(244,174,63,0.9)' : undefined, transition: 'transform .12s, background .12s',
                    }} />
                );
              })}
            </div>

            {/* the big drum */}
            <div className="flex justify-center mt-2 lg:col-start-2">
              <button data-drum aria-label="The big drum" onPointerDown={tapDrum} onContextMenu={e => e.preventDefault()}
                className={`touch-none select-none p-2 ${mode === 'turn' ? 'dp-ready' : ''}`}
                style={{ borderRadius: LEAF, background: mode === 'turn' ? 'rgba(244,174,63,0.18)' : 'transparent', border: `2.5px solid ${mode === 'turn' ? LANTERN : 'transparent'}`, transition: 'background .2s, border-color .2s' }}>
                <Drum size={Math.round(Math.max(150, fit.look.minTap * 2))} hit={kidHit} glow={mode === 'turn'} />
              </button>
            </div>

            <div className="mt-3 lg:col-start-2 flex items-center gap-3 p-3"
              style={{ background: CREAM, border: `2.5px solid ${INK}`, borderRadius: LEAF, boxShadow: `0 5px 0 ${INK}` }}>
              <PandaSprite size={46} expression={noelMood} style={{ flexShrink: 0 }} />
              {/* this game speaks for itself and stays quiet during the beat, so the bubble is data-guide only */}
              <button data-guide onClick={() => { if (mode !== 'listen') say(noelLine, { owner: OWNER }); }} className="flex-1 text-left font-bold leading-snug"
                style={{ color: INK, fontSize: 17, fontFamily: 'var(--ks-text, inherit)' }}>{noelLine}</button>
              <span className="flex gap-1.5 self-start mt-1" aria-hidden="true">
                {Array.from({ length: ROUNDS }, (_, i) => (
                  <span key={i} data-round-dot={i < round || (i === round && marchOff) ? 'done' : i === round ? 'now' : 'next'} className="inline-block w-3 h-3"
                    style={{ borderRadius: '6px 2px 6px 2px', background: i < marchers.length - 1 ? LANTERN : 'rgba(31,35,64,0.15)', border: i === round && marchers.length - 1 <= i ? `2px solid ${INK}` : undefined }} />
                ))}
              </span>
            </div>
            <p className="text-center text-[12px] mt-3 lg:col-start-2" style={{ color: PAPER, opacity: 0.8 }}>
              Grown-ups: clap a beat and let your child clap it back. Then swap!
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
            trophy={<span className="inline-block" style={{ filter: 'drop-shadow(0 0 18px rgba(244,174,63,0.6))' }}><Drum size={96} hit={0} /></span>}
            message={<>You copied every beat, and four friends joined the lantern parade!</>}
            earned={earned}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('drum-parade', level)); setPhase('intro'); }}>Next parade <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}
