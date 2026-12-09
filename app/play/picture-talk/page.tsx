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
import { talkPlan, TALK_FOUND, TALK_LOOK, TALK_THANKS, TALK_TRY, TALK_DONE } from '@/lib/pictureTalk';

// ─── Picture Talk ────────────────────────────────────────────────────────────
// Village of the Story Keepers (communication). A busy picture of forest
// friends, each doing something. I (Noel) ask about it one thing at a time:
// little ones find a friend with a tap; everything else is answered out
// loud, and a grown-up taps how it went. Nothing is recorded, ever (no
// microphone): the grown-up's tap is the only measure (numbers only).
// The friend (pet) runs over to whoever the ask is about; Kailia cheers.
// Content and level plan: lib/pictureTalk.ts. Look: Lantern & Paper.

const OWNER = 'picture-talk';
const INK = '#1F2340';
const PAPER = '#F6EEDF';
const CREAM = '#FFF7E6';
const LANTERN = '#F4AE3F';
const LEAF = '22px 6px 22px 6px';
const LEAF_S = '16px 5px 16px 5px';

/** The grown-up's taps, best first (scored 3 → 0). */
const RATINGS = [
  { id: 'sentence', label: 'A whole sentence', score: 3 },
  { id: 'words', label: 'A few words', score: 2 },
  { id: 'showed', label: 'Pointed or showed', score: 1 },
  { id: 'notyet', label: 'Not yet', score: 0 },
] as const;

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

/** Where the five friends stand in the picture (% of the scene). */
const SPOTS = [[17, 56], [47, 50], [77, 55], [27, 90], [60, 92]];
const KAILIA_X = 89;
const GROUND = 97;

function Scenery({ sky, ground }: { sky: [string, string]; ground: string }) {
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="pt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={sky[0]} /><stop offset="1" stopColor={sky[1]} /></linearGradient>
      </defs>
      <rect width="100" height="100" fill="url(#pt-sky)" />
      <path d="M0 40 Q20 30 40 37 T80 33 T100 36 V60 H0z" fill={ground} opacity="0.55" />
      <rect y="44" width="100" height="56" fill={ground} />
      <path d="M0 44 Q25 41 50 44 T100 43" fill="none" stroke={INK} strokeWidth="0.35" opacity="0.5" />
      <path d="M-5 100 Q30 70 52 66 T105 60" fill="none" stroke="#E9D9B4" strokeWidth="7" opacity="0.8" />
      <g filter="url(#kp-brush)">
        {[[6, 38, 7], [94, 36, 8], [70, 34, 5]].map(([x, y, r], i) => (
          <g key={i}>
            <rect x={x - 0.8} y={y} width="1.6" height="8" fill="#8A5A34" stroke={INK} strokeWidth="0.3" />
            <circle cx={x} cy={y - r * 0.4} r={r} fill="#2E5B45" stroke={INK} strokeWidth="0.4" />
          </g>
        ))}
        <circle cx="30" cy="12" r="4.5" fill="#FFE3A8" stroke={INK} strokeWidth="0.3" />
        {[[52, 10], [64, 16]].map(([x, y], i) => <path key={i} className="pt-cloud" d={`M${x} ${y} q3 -4 7 -1 q4 -2 6 2 q3 0 2 3 h-15 q-2 -2 0 -4z`} fill="#FFFFFF" stroke={INK} strokeWidth="0.3" />)}
      </g>
    </svg>
  );
}

export default function PictureTalkPage() {
  const fit = useGameFit('picture-talk');
  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<'intro' | 'playing' | 'levelDone'>('intro');
  const plan = useMemo(() => talkPlan(level), [level]);
  const { scene, asks } = plan;

  const [ai, setAi] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [misses, setMisses] = useState(0);
  const [wobble, setWobble] = useState<{ i: number; n: number } | null>(null);
  const [cheer, setCheer] = useState<{ i: number; n: number } | null>(null);
  const [noelLine, setNoelLine] = useState('');
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('excited');
  const [kailiaHop, setKailiaHop] = useState(0);
  const [done, setDone] = useState(false);
  const [earned, setEarned] = useState(0);
  const statsRef = useRef({ finds: 0, findFirstTry: 0, misses: 0, sentence: 0, words: 0, showed: 0, notyet: 0, startedAt: 0 });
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

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('picture-talk', fit.startLevel)); }, [fit.startLevel]);

  const ask = asks[ai];

  const showAsk = useCallback((i: number) => {
    const a = asks[i];
    if (!a) return;
    setAnswered(false); setMisses(0);
    setNoelLine(a.line); setNoelMood('excited');
    testHook('pictureTalk', { level, at: i, of: asks.length, kind: a.kind, actors: a.actors });
    say(a.line, { owner: OWNER });
  }, [asks, level]);

  const startLevel = useCallback(() => {
    timers.current.forEach(clearTimeout); timers.current = [];
    statsRef.current = { finds: 0, findFirstTry: 0, misses: 0, sentence: 0, words: 0, showed: 0, notyet: 0, startedAt: Date.now() };
    setAi(0); setDone(false);
    setPhase('playing');
    setNoelLine(scene.hello); setNoelMood('excited');
    say(scene.hello, { owner: OWNER });
    later(() => showAsk(0), 3400);
  }, [scene.hello, showAsk]);

  function goOn() {
    if (ai + 1 < asks.length) {
      later(() => { setAi(ai + 1); showAsk(ai + 1); }, 1900);
      return;
    }
    later(() => {
      setDone(true);
      setNoelLine(TALK_DONE); setNoelMood('celebrating');
      say(TALK_DONE, { owner: OWNER });
      sfx.fanfare();
      setKailiaHop(n => n + 1);
      fire(50, 50, [LANTERN, CREAM, '#A63D62', '#2E5B45'], 20, 110);
      const s = statsRef.current;
      logQuestMetric('communication', 'picture-talk', {
        level, asks: asks.length, hardestMonths: Math.max(...asks.map(a => a.age)), finds: s.finds, findFirstTry: s.findFirstTry,
        findMisses: s.misses, sentence: s.sentence, words: s.words, showed: s.showed, notYet: s.notyet, totalMs: Date.now() - s.startedAt,
      });
      // effort counts: a "not yet" is never a miss for the level ladder, only a slower climb
      const slips = s.misses + s.notyet;
      setEarned(levelStarlight(level, slips));
      awardStarlight(levelStarlight(level, slips));
      recordGameLevel('picture-talk', level, roundEase(slips, asks.length));
    }, 1900);
    later(() => setPhase('levelDone'), 5400);
  }

  function tapFriend(i: number) {
    if (phase !== 'playing' || !ask || answered || done) return;
    chime.tap();
    if (ask.kind !== 'find') { setCheer({ i, n: nextN() }); return; } // a tap while talking just makes them wave
    hushOwn(OWNER);
    if (ask.actors.includes(i)) {
      statsRef.current.finds += 1;
      if (misses === 0) statsRef.current.findFirstTry += 1;
      setAnswered(true);
      sfx.good();
      setCheer({ i, n: nextN() });
      setPetMood('cheer'); setKailiaHop(n => n + 1);
      const line = TALK_FOUND[statsRef.current.finds % TALK_FOUND.length];
      setNoelLine(line); setNoelMood('celebrating');
      say(line, { owner: OWNER });
      fire(SPOTS[i][0], SPOTS[i][1] - 12, [LANTERN, CREAM, '#2E5B45'], 10, 60);
      goOn();
      return;
    }
    statsRef.current.misses += 1;
    sfx.hmm();
    setWobble({ i, n: nextN() });
    const n = misses + 1;
    setMisses(n);
    const line = n >= 2 ? `${pet.name} flew over to help. Look where ${pet.name} is!` : TALK_LOOK;
    setNoelLine(line); setNoelMood('thinking');
    say(line, { owner: OWNER });
  }

  function rate(score: number, id: (typeof RATINGS)[number]['id']) {
    if (!ask || answered || done) return;
    hushOwn(OWNER);
    setAnswered(true);
    statsRef.current[id] += 1;
    const line = score === 0 ? TALK_TRY : TALK_THANKS[ai % TALK_THANKS.length];
    setNoelLine(line); setNoelMood(score === 0 ? 'happy' : 'celebrating');
    say(line, { owner: OWNER });
    if (score > 0) { sfx.good(); setPetMood('cheer'); setKailiaHop(n => n + 1); }
    for (const i of ask.actors) setCheer({ i, n: nextN() });
    goOn();
  }

  function tickle() {
    chime.tap();
    if (ask?.kind === 'find' && !answered) { setMisses(m => Math.max(m, 2)); return; }
    setPetMood('dance');
    later(() => setPetMood('idle'), 1300);
  }

  const hint = ask?.kind === 'find' && !answered && misses >= 2;
  const focus = ask && ask.kind !== 'find' && !done ? ask.actors : [];
  const petSpot = ask && ask.actors.length && (ask.kind !== 'find' || hint) && !done ? SPOTS[ask.actors[0]] : null;
  const talkAsk = ask && ask.kind !== 'find' && !answered && !done;
  const critterSize = Math.round(58 * sc);

  return (
    <main className="relative overflow-hidden min-h-screen pb-6" style={{ background: '#151A33', isolation: 'isolate' }}>
      <style>{`
        @keyframes pt-drift { 0%,100% { transform: translateX(0) } 50% { transform: translateX(3px) } }
        .pt-cloud { animation: pt-drift 6s steps(18) infinite; }
        @keyframes pt-focus { 0%,100% { box-shadow: 0 0 0 3px ${LANTERN}, 0 0 14px rgba(244,174,63,.6) } 50% { box-shadow: 0 0 0 5px ${LANTERN}, 0 0 22px rgba(244,174,63,.9) } }
        .pt-focus { animation: pt-focus 1.2s steps(6) infinite; }
        @media (prefers-reduced-motion: reduce) { .pt-cloud, .pt-focus { animation: none } }
      `}</style>
      <GameBackdrop mode="play" />
      <div data-play-col className="max-w-md lg:max-w-6xl mx-auto px-3 lg:px-8 relative">

        <div className="flex items-center justify-between pt-4 pb-2 px-1 relative z-10">
          <Link href="/play" className="kp-back h-11 px-3 inline-flex items-center text-sm font-bold"
            style={{ background: CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 3px 0 ${INK}`, fontFamily: 'var(--ks-display, inherit)' }}>← Map</Link>
          <h1 className="text-xl font-extrabold" style={{ color: CREAM, fontFamily: 'var(--ks-display, inherit)' }}>
            Picture Talk <span className="text-sm font-bold ml-1" style={{ color: LANTERN }}>Level {level}</span>
          </h1>
          <span className="w-16" aria-hidden="true" />
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Picture Talk"
              theme={{ bg: 'radial-gradient(120% 80% at 50% 0%, #2B3160 0%, #1F2340 55%, #151A33 100%)', accent: LANTERN, accent2: '#E38B1E' }}
              pet={pet}
              story={<><p>The Story Keepers painted a busy picture. Everyone in it is doing something!</p>
                <p>I&apos;ll ask about the picture. Find friends with a tap, and tell me the answers out loud. A grown-up taps how it went.</p></>}
              extras={<div className="flex items-end justify-center gap-2">{scene.actors.slice(0, 3).map(a => <span key={a.who} className="float inline-block"><CritterSprite species={a.who} size={44} animate={false} /></span>)}</div>}
              levels={<LevelPath gameId="picture-talk" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Start the picture talk</>}
              onStart={startLevel}
              footer={<SkillIntro gameId="picture-talk" />}
            />
          </div>
        )}

        {phase === 'playing' && (
          <div className="relative z-10 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-x-8 lg:items-start lg:mt-2">
            <div ref={fieldRef} data-play-field className="relative w-full overflow-hidden select-none"
              style={{ aspectRatio: '1 / 0.86', borderRadius: LEAF, border: `2.5px solid ${INK}`, boxShadow: `0 6px 0 ${INK}` }}>
              <Scenery sky={scene.sky} ground={scene.ground} />
              {scene.actors.map((a, i) => {
                const [x, y] = SPOTS[i];
                const glow = focus.includes(i) || (hint && ask!.actors.includes(i));
                const happy = cheer?.i === i;
                return (
                  <button key={`${scene.id}-${i}-${wobble?.i === i ? wobble.n : 0}-${happy ? cheer!.n : 0}`} data-friend={i} data-story-friend={a.who}
                    aria-label={`The ${a.name} with the ${a.thingName}`} onClick={() => tapFriend(i)}
                    className={`absolute inline-flex items-end gap-0.5 p-1 ${wobble?.i === i ? 'shake' : ''} ${happy ? 'kp-hop' : ''} ${glow ? 'pt-focus' : ''}`}
                    style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%,-100%)', zIndex: Math.round(y / 10), borderRadius: LEAF_S, background: glow ? 'rgba(255,247,230,0.5)' : 'transparent' }}>
                    <CritterSprite species={a.who} size={critterSize} />
                    <span className="relative inline-block" style={{ marginLeft: -6 }}>
                      <Thing id={a.thing} size={Math.round(critterSize * 0.55)} />
                    </span>
                    {a.feel === 'sad' && <span className="absolute" style={{ left: '20%', top: '40%' }} aria-hidden="true"><Thing id="drop" size={Math.round(critterSize * 0.16)} /></span>}
                    {a.feel === 'happy' && <span className="absolute" style={{ left: '8%', top: '-6%' }} aria-hidden="true"><Thing id="heart-pink" size={Math.round(critterSize * 0.26)} /></span>}
                  </button>
                );
              })}
              <KailiaActor x={KAILIA_X} y={GROUND} h={Math.round(88 * sc)} hop={kailiaHop} moveMs={900} z={3} />
              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={petSpot ? (petSpot[0] - 17 >= 7 ? petSpot[0] - 17 : petSpot[0] + 19) : 8} y={petSpot ? Math.min(GROUND, petSpot[1] + 2) : GROUND} h={Math.round(46 * sc)}
                  mood={petSpot ? 'talk' : petMood} moodKey={petMoodKey} moveMs={650} onTap={tickle} z={2} tapLabel={`Ask ${pet.name} for a hint`} />
              </div>
              {burstLayer}
            </div>
            {/* on a computer everything else stacks in the right column */}
            <div className="lg:col-start-2">

            <div className="mt-3 lg:mt-0 lg:col-start-2 flex items-center gap-3 p-3"
              style={{ background: CREAM, border: `2.5px solid ${INK}`, borderRadius: LEAF, boxShadow: `0 5px 0 ${INK}` }}>
              <PandaSprite size={46} expression={noelMood} style={{ flexShrink: 0 }} />
              {/* this game speaks for itself, so the bubble is data-guide only; a tap hears it again */}
              <button data-guide onClick={() => say(noelLine, { owner: OWNER })} className="flex-1 text-left font-bold leading-snug"
                style={{ color: INK, fontSize: 17, fontFamily: 'var(--ks-text, inherit)' }}>{noelLine}</button>
              <span className="flex gap-1.5 self-start mt-1" aria-hidden="true">
                {asks.map((_, i) => (
                  <span key={i} data-ask-dot={i < ai || (i === ai && answered) ? 'done' : i === ai ? 'now' : 'next'} className="inline-block w-3 h-3"
                    style={{ borderRadius: '6px 2px 6px 2px', background: i < ai || (i === ai && answered) ? LANTERN : 'rgba(31,35,64,0.15)', border: i === ai && !answered ? `2px solid ${INK}` : undefined }} />
                ))}
              </span>
            </div>

            {/* the grown-up taps how the answer went (only for out-loud asks) */}
            {talkAsk && (
              <div data-rate className="mt-3 lg:col-start-2 p-3 float-up-in" style={{ background: PAPER, border: `2px solid ${INK}`, borderRadius: LEAF }}>
                <p className="font-bold" style={{ color: INK, fontSize: 15 }}>Grown-up: how did the answer go?</p>
                {ask.listen && <p className="mt-0.5" style={{ color: '#4A4F70', fontSize: 13 }}>Listen for: {ask.listen}</p>}
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {RATINGS.map(r => (
                    <button key={r.id} data-rating={r.id} onClick={() => rate(r.score, r.id)} className="min-h-[52px] px-2 font-bold leading-tight"
                      style={{ background: r.score === 3 ? LANTERN : CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 3px 0 ${INK}`, fontSize: 15, fontFamily: 'var(--ks-display, inherit)' }}>
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="text-center text-[12px] mt-3 lg:col-start-2" style={{ color: PAPER, opacity: 0.8 }}>
              Grown-ups: there is no wrong answer. Wait a few seconds, then say it back in a slightly longer sentence.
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
            trophy={<span className="inline-flex gap-1" style={{ filter: 'drop-shadow(0 0 18px rgba(244,174,63,0.6))' }}>{scene.actors.slice(0, 2).map(a => <CritterSprite key={a.who} species={a.who} size={64} animate={false} />)}</span>}
            message={<>You talked all about the picture. The Story Keepers loved every answer!</>}
            earned={earned}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('picture-talk', level)); setPhase('intro'); }}>Next picture <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}
