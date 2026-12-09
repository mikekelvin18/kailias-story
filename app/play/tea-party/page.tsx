'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import { CritterSprite } from '@/components/characters/CritterSprite';
import SkillIntro from '@/components/SkillIntro';
import LevelPath from '@/components/LevelPath';
import { useTalkMoment } from '@/components/TalkMoment';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import KailiaActor from '@/components/games/KailiaActor';
import { usePlayPet } from '@/components/games/playPet';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import { chime } from '@/components/friends/voice';
import { Thing, Things } from '@/components/art/things';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import { roundEase } from '@/lib/ageBands';
import { buzzGood } from '@/lib/haptics';
import { logQuestMetric } from '@/lib/metrics';
import { awardStarlight, recordGameLevel, levelStarlight, levelAfter } from '@/lib/rewards';
import { soundEnabled } from '@/lib/accessibility';
import { audioCtx, sfxOut } from '@/lib/sfx';
import { say, hushOwn } from '@/lib/voice';
import { testHook } from '@/lib/testHooks';
import { teaPlan, TEA_OOPS, type TeaMoment } from '@/lib/teaParty';

// ─── Kailia's Tea Party ──────────────────────────────────────────────────────
// Village of the Story Keepers (communication: manners and friendship).
// Forest friends come to Kailia's garden party one at a time. At each visit
// the child picks what Kailia says (hello, please, thank you, sharing,
// sorry, comforting, turns, including, kind honesty…). A kind pick: Kailia
// says it with a hop, the friend serves the guest a treat, the guest beams
// and sits down at the table. Any other pick is never "wrong": the guest's
// face droops a little and Noel says "let's try a kinder way". Two of those
// and the friend runs over to the kind words (a hint), as in Story Sparks.
//
// The table fills up guest by guest, so the party itself is the progress
// bar. Content, ages and the level plan: lib/teaParty.ts.
//
// Voice: this game speaks for itself (say()), so Noel's bubble is NOT
// marked data-read-aloud. Pre-readers hear the question and then each
// choice, with the bubble being read lit up; every choice also has its own
// little speaker. All sentences are recorded in Noel's voice.

const OWNER = 'tea-party';
// Lantern & Paper look (brand guide 2026-12-08): night ink, paper, one lantern-gold thing to tap
const INK = '#1F2340';
const PAPER = '#F6EEDF';
const CREAM = '#FFF7E6';
const LANTERN = '#F4AE3F';
const LEAF = '22px 6px 22px 6px';
const LEAF_S = '16px 5px 16px 5px';
const NIGHT = 'radial-gradient(120% 80% at 50% 0%, #2B3160 0%, #1F2340 55%, #151A33 100%)';

function playNotes(notes: { f: number; t: number; d: number }[]) {
  if (!soundEnabled()) return;
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    notes.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = f;
      gain.gain.setValueAtTime(0.11, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + d);
      osc.connect(gain).connect(sfxOut(ctx));
      osc.start(ctx.currentTime + t); osc.stop(ctx.currentTime + t + d);
    });
  } catch { /* sound optional */ }
}
const sfx = {
  kind: () => { buzzGood(); playNotes([{ f: 659, t: 0, d: 0.12 }, { f: 880, t: 0.09, d: 0.12 }, { f: 1175, t: 0.18, d: 0.22 }]); },
  clink: () => playNotes([{ f: 1568, t: 0, d: 0.08 }, { f: 2093, t: 0.05, d: 0.12 }]),
  hmm: () => playNotes([{ f: 392, t: 0, d: 0.14 }, { f: 349, t: 0.14, d: 0.2 }]),
  fanfare: () => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.12, d: 0.15 }, { f: 784, t: 0.24, d: 0.15 }, { f: 1047, t: 0.36, d: 0.45 }]),
};

// ── Where everyone stands (% of the scene) ──
const GROUND = 97;          // feet of the front row
const KAILIA_X = 13;
const PET_X = 30;
const GUEST_X = 84;         // where a visiting friend stands to be greeted
const OFF_X = 120;          // off the right edge (arriving / going home)
const TABLE = { cx: 57, top: 60, rx: 31, hem: 73, feet: 84 };
const SEAT_Y = 62.5;        // seated guests' feet (behind the treats and the cloth)
const SEATS = [57, 44, 70, 33, 81];
// the treats stand BETWEEN the seats, low on the cloth's front edge, so a
// seated guest is never hidden behind one (round 16: Koala looked like it
// stood on the table holding the apple)
const TREAT_XS = [50.5, 63.5, 37.5];
// where held things are drawn (% of the scene): in Kailia's hands and in
// front of the visiting guest
const KAILIA_HOLD = { x: KAILIA_X + 6, y: 82 };
const GUEST_HOLD = { x: GUEST_X - 10, y: 88 };

const msSince = (t: number) => Date.now() - t;

/** One painted thing someone is holding (moves across when it is passed). */
interface Held { key: string; id: string; at: 'kailia' | 'guest'; slot: number; of: number; }

type GuestPose = 'walk' | 'wait' | 'droop' | 'happy' | 'seat' | 'gone';

interface Shown { m: TeaMoment; x: number; y: number; pose: GuestPose; }

// The guest walks in with a CSS animation that ENDS where it stands, so it
// is fully on screen even if timers run late (round 16: Hedgehog stayed
// half off the right edge in a slow browser tab until the answer).
const ARRIVE = `@keyframes tp-arrive { from { left: ${OFF_X}% } to { left: ${GUEST_X}% } }`;

function Guest({ g, size }: { g: Shown; size: number }) {
  const seated = g.pose === 'seat';
  return (
    <div data-story-friend={g.m.who} data-guest-pose={g.pose} className="absolute pointer-events-none" style={{
      left: `${g.x}%`, top: `${g.y}%`, transform: 'translate(-50%, -100%)',
      zIndex: seated ? 2 : 7, opacity: g.pose === 'gone' ? 0 : 1,
      transition: 'left 1.1s cubic-bezier(.45,.05,.4,1), top 1.1s cubic-bezier(.3,-0.3,.4,1), opacity 0.4s 0.8s',
      animation: g.pose === 'walk' && g.x === GUEST_X ? 'tp-arrive 1.1s cubic-bezier(.45,.05,.4,1) both' : undefined,
    }}>
      <span key={g.pose} className={`relative inline-block ${g.pose === 'happy' ? 'kp-hop' : g.pose === 'droop' ? 'tp-droop' : g.pose === 'walk' ? 'tp-walk' : ''}`}
        style={{ transform: g.x > 60 && g.pose !== 'seat' ? 'scaleX(-1)' : undefined }}>
        <CritterSprite species={g.m.who} size={seated ? Math.round(size * 0.72) : size} />
        {g.pose === 'happy' && (
          <span aria-hidden="true" className="absolute tp-hearts" style={{ left: '50%', top: '-12%' }}>
            <Thing id="heart-pink" size={22} />
          </span>
        )}
      </span>
    </div>
  );
}

/** The garden: soft sky, hedges, swaying bunting and the party table. */
function Garden({ sky, flags, cloth, clothDark }: { sky: [string, string]; flags: string[]; cloth: string; clothDark: string }) {
  const flagXs = Array.from({ length: 11 }, (_, i) => 4 + i * 9.2);
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="tp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} /><stop offset="1" stopColor={sky[1]} />
        </linearGradient>
        <linearGradient id="tp-lawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B7E4A0" /><stop offset="1" stopColor="#8FCB7A" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill="url(#tp-sky)" />
      <g filter="url(#kp-brush)">
        <path d="M0 50 Q14 40 28 47 T56 44 T84 46 T100 42 V70 H0z" fill="#CDEBC0" />
        <path d="M-2 56 Q10 46 22 54 Q32 47 44 55 Q56 48 68 55 Q80 47 92 54 Q98 50 102 53 V72 H-2z" fill="#9FD48E" stroke="#3b2416" strokeWidth="0.35" />
        <rect x="0" y="62" width="100" height="38" fill="url(#tp-lawn)" />
        <path d="M0 63 Q25 60 50 63 T100 62" fill="none" stroke="#7DBB69" strokeWidth="0.6" />
        {/* a little white garden fence along the hedge */}
        <path d="M0 55.5 H100 M0 59 H100" stroke="#FFFDF5" strokeWidth="0.9" />
        {Array.from({ length: 21 }, (_, i) => (
          <path key={i} d={`M${i * 5 + 0.8} 61.5 V54 L${i * 5 + 1.8} 52.4 L${i * 5 + 2.8} 54 V61.5z`} fill="#FFFDF5" stroke="#3b2416" strokeWidth="0.25" />
        ))}
        {/* soft flowers in the grass */}
        {[[6, 70, '#F9A8D4'], [24, 66, '#FDE68A'], [94, 69, '#C4B5FD'], [4, 88, '#FDE68A'], [96, 90, '#F9A8D4'], [44, 92, '#FFFFFF']].map(([x, y, c], i) => (
          <g key={i}>
            {[0, 72, 144, 216, 288].map(a => <circle key={a} cx={(x as number) + Math.cos(a * Math.PI / 180) * 1.1} cy={(y as number) + Math.sin(a * Math.PI / 180) * 1.1} r="0.9" fill={c as string} stroke="#3b2416" strokeWidth="0.15" />)}
            <circle cx={x as number} cy={y as number} r="0.6" fill="#F59E0B" />
          </g>
        ))}
      </g>
      {/* the bunting sways gently (12 fps, held frames: tp-sway) */}
      <g className="tp-sway" style={{ transformOrigin: '50% 0%' }}>
        <path d="M0 5 Q50 17 100 5" fill="none" stroke="#3b2416" strokeWidth="0.45" />
        {flagXs.map((x, i) => {
          const y = 5 + 12 * (1 - Math.pow((x - 50) / 50, 2)) * 0.98;
          return <path key={i} d={`M${x - 3} ${y - 0.3} L${x + 3} ${y + 0.3} L${x} ${y + 7}z`} fill={flags[i % flags.length]} stroke="#3b2416" strokeWidth="0.35" strokeLinejoin="round" />;
        })}
      </g>
      {/* the party table: wooden legs, a scalloped cloth with folds, a round top */}
      <g filter="url(#kp-brush)">
        {[-0.62, -0.22, 0.22, 0.62].map(k => (
          <path key={k} d={`M${TABLE.cx + k * TABLE.rx - 1} ${TABLE.hem - 1} L${TABLE.cx + k * TABLE.rx - 0.8} ${TABLE.feet} H${TABLE.cx + k * TABLE.rx + 0.8} L${TABLE.cx + k * TABLE.rx + 1} ${TABLE.hem - 1}z`}
            fill="#B7793E" stroke="#3b2416" strokeWidth="0.35" />
        ))}
        <ellipse cx={TABLE.cx} cy={TABLE.feet + 0.6} rx={TABLE.rx * 0.8} ry="1.4" fill="#3b2416" opacity="0.12" />
        <path d={`M${TABLE.cx - TABLE.rx} ${TABLE.top} L${TABLE.cx - TABLE.rx - 2} ${TABLE.hem}
          ${Array.from({ length: 8 }, (_, i) => {
            const x0 = TABLE.cx - TABLE.rx - 2 + (i + 1) * ((TABLE.rx + 2) * 2) / 8;
            return `Q${x0 - (TABLE.rx + 2) / 8} ${TABLE.hem + 3} ${x0} ${TABLE.hem}`;
          }).join(' ')}
          L${TABLE.cx + TABLE.rx} ${TABLE.top}z`} fill={cloth} stroke="#3b2416" strokeWidth="0.5" strokeLinejoin="round" />
        {[-0.7, -0.35, 0, 0.35, 0.7].map(k => (
          <path key={k} d={`M${TABLE.cx + k * TABLE.rx} ${TABLE.top + 5} Q${TABLE.cx + k * (TABLE.rx + 1.5)} ${(TABLE.top + TABLE.hem) / 2 + 2} ${TABLE.cx + k * (TABLE.rx + 2)} ${TABLE.hem + 1}`}
            fill="none" stroke={clothDark} strokeWidth="0.4" opacity="0.55" />
        ))}
        <ellipse cx={TABLE.cx} cy={TABLE.top + 0.8} rx={TABLE.rx + 0.4} ry="5.2" fill={clothDark} stroke="#3b2416" strokeWidth="0.5" />
        <ellipse cx={TABLE.cx} cy={TABLE.top} rx={TABLE.rx} ry="4.6" fill={cloth} stroke="#3b2416" strokeWidth="0.4" />
        <ellipse cx={TABLE.cx} cy={TABLE.top - 0.6} rx={TABLE.rx - 7} ry="2.4" fill="#FFFFFF" opacity="0.45" />
        <path d={`M${TABLE.cx - TABLE.rx + 1} ${TABLE.top + 6.5} Q${TABLE.cx} ${TABLE.top + 11} ${TABLE.cx + TABLE.rx - 1} ${TABLE.top + 6.5}`} fill="none" stroke="#FFFFFF" strokeWidth="0.8" strokeDasharray="1.6 1.6" opacity="0.9" />
      </g>
      <ellipse cx="50" cy="98.5" rx="48" ry="2" fill="#3b2416" opacity="0.08" />
    </svg>
  );
}

export default function TeaPartyPage() {
  const fit = useGameFit('tea-party');
  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<'intro' | 'playing' | 'levelDone'>('intro');
  const plan = useMemo(() => teaPlan(level, fit.look.maxChoices), [level, fit.look.maxChoices]);
  const { theme, moments } = plan;

  const [idx, setIdx] = useState(0);
  const [guests, setGuests] = useState<Shown[]>([]);
  const [order, setOrder] = useState<{ kind: boolean; t: string }[]>([]);
  const [readingAt, setReadingAt] = useState(-1);       // the choice Noel is reading right now
  const [picked, setPicked] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null); // Kailia's speech bubble
  const [oopsHere, setOopsHere] = useState(0);
  const [askedHelp, setAskedHelp] = useState(false);
  const [noelLine, setNoelLine] = useState('');
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('excited');
  const [kailiaHop, setKailiaHop] = useState(0);
  const [petX, setPetX] = useState(PET_X);
  const [serving, setServing] = useState<{ id: number; to: number } | null>(null);
  const [party, setParty] = useState(false);
  const [earned, setEarned] = useState(0);
  const [held, setHeld] = useState<Held[]>([]);
  // the Continue button: after kind words, the child taps it to meet the
  // next friend (round 16 P0: nothing showed how to go on, and a child got
  // stuck tapping Noel's bubble). It wiggles when the friend is tapped.
  const [nudge, setNudge] = useState(0);
  const statsRef = useRef({ oops: 0, firstTry: 0, hints: 0, startedAt: 0 });
  const busyRef = useRef(false);
  const advancedRef = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  // the little show after a kind pick (serving, the guest sitting down):
  // its own timers, cleared when the child taps Continue early
  const showTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const show = (fn: () => void, ms: number) => { showTimers.current.push(setTimeout(fn, ms)); };
  const clearShow = () => { showTimers.current.forEach(clearTimeout); showTimers.current = []; };
  // Every read-aloud chain (the question, then each choice) carries a token.
  // Any tap that speaks (a "Hear it", a choice, the bubble) takes a new
  // token, so a chain that was waiting to read the next choice stops and
  // never talks over, or after, the line the child asked for (round 16 P0:
  // "Hear it" played another choice's words).
  const readTok = useRef(0);
  useEffect(() => () => { timers.current.forEach(clearTimeout); showTimers.current.forEach(clearTimeout); hushOwn(OWNER); }, []);

  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const { layer: burstLayer, fire } = useBursts();
  const talk = useTalkMoment('tea-party');
  // pre-readers (under 7) hear every choice read out after the question
  const readChoices = fit.look.reading === 'none' || fit.look.reading === 'cvc';
  // characters grow with the scene (a computer's scene is much wider than a phone's)
  const fieldRef = useRef<HTMLDivElement>(null);
  const [sc, setSc] = useState(1);
  useEffect(() => {
    const el = fieldRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setSc(Math.max(0.85, Math.min(1.7, el.clientWidth / 366))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);
  const guestSize = Math.round((fit.look.band === 'together' || fit.look.band === 'little' ? 76 : 70) * sc);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('tea-party', fit.startLevel)); }, [fit.startLevel]);

  const moment = moments[idx];

  /** Noel asks, then (for pre-readers) reads each choice with its bubble lit up. */
  const speakAsk = useCallback((m: TeaMoment, opts: { kind: boolean; t: string }[]) => {
    setReadingAt(-1);
    const tok = ++readTok.current;
    const readFrom = (i: number) => {
      if (tok !== readTok.current) return;
      if (i >= opts.length) { setReadingAt(-1); return; }
      setReadingAt(i);
      say(opts[i].t, { owner: OWNER, onDone: () => later(() => readFrom(i + 1), 250) });
    };
    say(m.ask, { owner: OWNER, onDone: () => { if (readChoices && tok === readTok.current) later(() => readFrom(0), 300); } });
  }, [readChoices]);

  /** Say one line by itself: stops any chain and any line already playing. */
  const sayOnly = useCallback((text: string, onDone?: () => void) => {
    readTok.current += 1;
    hushOwn(OWNER);
    say(text, { owner: OWNER, onDone });
  }, []);

  const showMoment = useCallback((i: number) => {
    const m = moments[i];
    if (!m) return;
    const opts = [{ kind: true, t: m.kind }, ...m.oops.slice(0, plan.choices - 1).map(t => ({ kind: false, t }))];
    // shuffle the choices so the kind one is not always first
    for (let k = opts.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [opts[k], opts[j]] = [opts[j], opts[k]]; }
    setOrder(opts);
    setPicked(null); setSaid(null); setOopsHere(0); setAskedHelp(false); setPetX(PET_X);
    setNoelLine(m.ask); setNoelMood('excited');
    // what the words talk about is in the picture: the honey jar in
    // Hedgehog's paws, Kailia's two cookies
    setHeld([
      ...(m.mine ?? []).map((id, k, a) => ({ key: `${m.id}-k${k}`, id, at: 'kailia' as const, slot: k, of: a.length })),
      ...(m.hold ?? []).map((id, k, a) => ({ key: `${m.id}-g${k}`, id, at: 'guest' as const, slot: k, of: a.length })),
    ]);
    // the guest walks in from the garden gate (tp-arrive), already placed where it stands
    setGuests(gs => [...gs.filter(g => g.pose === 'seat'), { m, x: GUEST_X, y: GROUND, pose: 'walk' }]);
    later(() => setGuests(gs => gs.map(g => (g.m.id === m.id && g.pose === 'walk' ? { ...g, pose: 'wait' } : g))), 1200);
    testHook('teaParty', { level, moment: m.id, at: i, of: moments.length, kindAt: opts.findIndex(o => o.kind) });
    later(() => speakAsk(m, opts), 500);
  }, [moments, plan.choices, level, speakAsk]);

  const startLevel = useCallback(() => {
    timers.current.forEach(clearTimeout); timers.current = [];
    showTimers.current.forEach(clearTimeout); showTimers.current = [];
    statsRef.current = { oops: 0, firstTry: 0, hints: 0, startedAt: Date.now() };
    busyRef.current = false; advancedRef.current = true;
    setGuests([]); setIdx(0); setParty(false); setServing(null); setHeld([]);
    setPhase('playing');
    setNoelLine(theme.hello);
    say(theme.hello, { owner: OWNER });
    later(() => showMoment(0), 2600);
  }, [theme.hello, showMoment]);

  function choose(o: { kind: boolean; t: string }, slot: number) {
    if (phase !== 'playing' || busyRef.current || picked || !moment) return;
    readTok.current += 1; hushOwn(OWNER); setReadingAt(-1);
    if (o.kind) {
      busyRef.current = true;
      advancedRef.current = false;
      if (oopsHere === 0 && !askedHelp) statsRef.current.firstTry += 1;
      sfx.kind();
      setPicked(o.t); setSaid(o.t);
      setNoelLine(moment.yay); setNoelMood('celebrating');
      setKailiaHop(n => n + 1);
      setPetMood('cheer');
      fire(50, 108 + slot * 4, [LANTERN, CREAM, '#A63D62', '#2E5B45'], 12, 70);
      const m = moment;
      // the friend carries a treat to the guest, and a held thing changes hands
      show(() => {
        setPetX(GUEST_X - 14); setServing({ id: Date.now(), to: GUEST_X }); sfx.clink();
        if (m.pass) setHeld(hs => passOne(hs, m.pass!));
      }, 700);
      show(() => {
        setGuests(gs => gs.map(g => (g.m.id === m.id ? { ...g, pose: 'happy' } : g)));
        say(m.yay, { owner: OWNER });
        fire(GUEST_X, 70, [LANTERN, CREAM, '#A63D62'], 10, 60);
      }, 1500);
      show(() => { setPetX(PET_X); setSaid(null); }, 2300);
      // the guest takes a seat at the table (or waves and walks home)
      show(() => { setServing(null); seatGuest(m); }, 3400);
      // when it is the last guest, the whole table cheers by itself; the
      // party screen still waits for Continue (or comes after a while)
      testHook('teaPartyFeedback', { moment: m.id, at: idx, of: moments.length });
    } else {
      statsRef.current.oops += 1;
      sfx.hmm();
      setGuests(gs => gs.map(g => (g.m.id === moment.id ? { ...g, pose: 'droop' } : g)));
      later(() => setGuests(gs => gs.map(g => (g.m.id === moment.id && g.pose === 'droop' ? { ...g, pose: 'wait' } : g))), 1400);
      setPetMood('oops');
      const n = oopsHere + 1;
      setOopsHere(n);
      const line = n >= 2 ? `${pet.name} flew over to help. Look where ${pet.name} is!` : TEA_OOPS[(statsRef.current.oops - 1) % TEA_OOPS.length];
      if (n >= 2) statsRef.current.hints += 1;
      setNoelLine(line); setNoelMood('thinking');
      say(line, { owner: OWNER });
    }
  }

  function passOne(hs: Held[], dir: 'to-kailia' | 'to-guest'): Held[] {
    const from: Held['at'] = dir === 'to-kailia' ? 'guest' : 'kailia';
    const to: Held['at'] = dir === 'to-kailia' ? 'kailia' : 'guest';
    const mine = hs.filter(h => h.at === from);
    if (!mine.length) return hs;
    const give = dir === 'to-kailia' ? mine[0] : mine[mine.length - 1];
    const already = hs.filter(h => h.at === to).length;
    return hs.map(h => (h === give ? { ...h, at: to, slot: already, of: already + 1 } : h))
      .map(h => (h.at === from ? { ...h, of: mine.length - 1, slot: Math.min(h.slot, mine.length - 2) } : h));
  }

  function seatGuest(m: TeaMoment) {
    setGuests(gs => {
      if (gs.some(g => g.m.id === m.id && (g.pose === 'seat' || g.pose === 'gone'))) return gs;
      const seated = gs.filter(g => g.pose === 'seat').length;
      return gs.map(g => g.m.id !== m.id ? g
        : m.leaves ? { ...g, x: OFF_X, pose: 'gone' }
        : { ...g, x: SEATS[seated % SEATS.length], y: SEAT_Y, pose: 'seat' });
    });
    // whatever the guest was holding goes to the table with it
    setHeld(hs => hs.filter(h => h.at !== 'guest'));
  }

  /** Continue: the one way on after kind words (the button, or the whole
   *  feedback area). Finishes the little show at once, then the next friend
   *  walks in, or the party begins after the last one. */
  function goOn() {
    if (phase !== 'playing' || !moment || !picked || advancedRef.current) return;
    advancedRef.current = true;
    clearShow();
    setServing(null); setSaid(null); setPetX(PET_X);
    seatGuest(moment);
    busyRef.current = false;
    if (idx + 1 < moments.length) {
      const next = () => { setIdx(i => i + 1); showMoment(idx + 1); };
      // after the first guest, Kailia pauses: "Your turn!" (talking, nothing recorded)
      if (idx === 0) talk.maybe(next, `level-${level}`); else next();
      return;
    }
    // the whole table cheers, then the party screen
    setParty(true);
    setNoelLine('What a kind party! Everyone feels welcome.'); setNoelMood('celebrating');
    sayOnly('What a kind party! Everyone feels welcome.');
    sfx.fanfare();
    fire(50, 40, [LANTERN, CREAM, '#A63D62', '#2E5B45'], 22, 120);
    const s = statsRef.current;
    logQuestMetric('communication', 'tea-party', {
      level, guests: moments.length, firstTry: s.firstTry, oopsPicks: s.oops, hints: s.hints,
      hardestMonths: Math.max(...moments.map(mm => mm.age)), totalMs: msSince(s.startedAt),
    });
    setEarned(levelStarlight(level, s.oops));
    awardStarlight(levelStarlight(level, s.oops));
    recordGameLevel('tea-party', level, roundEase(s.oops, moments.length));
    later(() => setPhase(p => (p === 'playing' ? 'levelDone' : p)), 2600);
  }

  // tapping the friend asks for help: it hops over beside the kind words
  function tickle() {
    chime.tap();
    if (!picked && phase === 'playing' && moment) {
      if (!askedHelp) statsRef.current.hints += 1;
      setAskedHelp(true);
      const line = `${pet.name} flew over to help. Look where ${pet.name} is!`;
      setNoelLine(line);
      sayOnly(line);
      return;
    }
    // on the feedback screen the friend's hint is the way on: it dances and
    // the Continue button wiggles (same "Ask for a hint" button everywhere)
    setNudge(n => n + 1);
    setPetMood('dance');
    later(() => setPetMood('idle'), 1300);
  }

  const hintOn = (oopsHere >= 2 || askedHelp) && !picked;

  return (
    <main className="relative overflow-hidden min-h-screen pb-6" style={{ background: '#151A33', isolation: 'isolate' }}>
      <style>{`
        @keyframes tp-sway { 0%,100% { transform: rotate(-0.6deg) } 50% { transform: rotate(0.6deg) } }
        .tp-sway { animation: tp-sway 5s steps(30) infinite; }
        @keyframes tp-walk { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-5%) } }
        .tp-walk > * { animation: tp-walk 0.36s steps(3) infinite; }
        @keyframes tp-droop { 0% { transform: translateY(0) scaleY(1) } 30% { transform: translateY(4%) scaleY(0.9) } 70% { transform: translateY(3%) scaleY(0.93) } 100% { transform: translateY(0) scaleY(1) } }
        .tp-droop > :first-child { animation: tp-droop 1.2s ease-in-out; transform-origin: 50% 100%; }
        @keyframes tp-hearts { 0% { transform: translate(-50%, 0) scale(0.4); opacity: 0 } 25% { opacity: 1 } 100% { transform: translate(-50%, -160%) scale(1.1); opacity: 0 } }
        .tp-hearts { animation: tp-hearts 1.4s ease-out forwards; }
        @keyframes tp-reading { 0%,100% { box-shadow: 0 5px 0 rgba(59,36,22,0.22), 0 0 0 3px #FDE68A } 50% { box-shadow: 0 5px 0 rgba(59,36,22,0.22), 0 0 0 5px #FDE68A, 0 0 18px rgba(253,230,138,0.9) } }
        .tp-reading { animation: tp-reading 1s ease-in-out infinite; }
        ${ARRIVE}
        @keyframes tp-go { 0%,100% { transform: translateX(0) } 50% { transform: translateX(6px) } }
        .tp-go-arrow { display: inline-flex; animation: tp-go 1s ease-in-out infinite; }
        @keyframes tp-nudge { 0%,100% { transform: rotate(0) scale(1) } 25% { transform: rotate(-3deg) scale(1.06) } 75% { transform: rotate(3deg) scale(1.06) } }
        .tp-nudge { animation: tp-nudge 0.5s ease-in-out 2; }
        @media (prefers-reduced-motion: reduce) { .tp-go-arrow, .tp-nudge, .tp-walk > *, .tp-droop > :first-child, .tp-reading { animation: none } }
      `}</style>
      <GameBackdrop mode="play" />
      <div data-play-col className="max-w-md lg:max-w-6xl mx-auto px-3 lg:px-8 relative">

        <div className="flex items-center justify-between pt-4 pb-2 px-1 relative z-10">
          <Link href="/play" className="kp-back h-11 px-3 inline-flex items-center text-sm font-bold"
            style={{ background: CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 3px 0 ${INK}`, fontFamily: 'var(--ks-display, inherit)' }}>← Map</Link>
          <h1 className="text-xl font-extrabold" style={{ color: CREAM, fontFamily: 'var(--ks-display, inherit)' }}>
            Tea Party <span className="text-sm font-bold ml-1" style={{ color: LANTERN }}>Level {level}</span>
          </h1>
          <span className="w-16" aria-hidden="true" />
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Kailia's Tea Party"
              theme={{ bg: NIGHT, accent: LANTERN, accent2: '#E38B1E' }}
              pet={pet}
              story={<><p>Kailia is having a party in the village garden, and forest friends are coming to visit!</p>
                <p>When a friend arrives, help Kailia choose the <strong>kind</strong> thing to say. Every kind word brings a new friend to the table!</p></>}
              extras={<div className="flex items-end justify-center gap-2"><span className="float inline-block"><Things ids={theme.treats.slice(0, 2)} size={46} /></span></div>}
              levels={<LevelPath gameId="tea-party" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Start the {theme.title}</>}
              onStart={startLevel}
              footer={<SkillIntro gameId="tea-party" />}
            />
          </div>
        )}

        {phase === 'playing' && (
          // a computer gets two columns: the party on the left, the words on the right
          <div className="relative z-10 lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-x-8 lg:items-start lg:mt-2">
            <div ref={fieldRef} data-play-field className="relative w-full overflow-hidden select-none lg:row-span-3"
              style={{ aspectRatio: '1 / 0.86', borderRadius: LEAF, border: `2.5px solid ${INK}`, boxShadow: `0 6px 0 ${INK}` }}>
              <Garden sky={theme.sky} flags={theme.flags} cloth={theme.cloth} clothDark={theme.clothDark} />

              {/* seated guests behind the table, then the treats on top of it */}
              {guests.filter(g => g.pose === 'seat').map(g => <Guest key={g.m.id} g={g} size={guestSize} />)}
              {theme.treats.slice(0, TREAT_XS.length).map((t, i) => (
                <span key={`${t}-${i}`} data-treat className="absolute pointer-events-none" style={{ left: `${TREAT_XS[i]}%`, top: `${TABLE.top + 5.5}%`, transform: 'translate(-50%, -100%)', zIndex: 3 }} aria-hidden="true">
                  <Thing id={t} size={Math.round(26 * sc)} />
                </span>
              ))}
              {serving && (
                <span key={serving.id} className="absolute pointer-events-none" aria-hidden="true" style={{ zIndex: 9, left: `${TABLE.cx}%`, top: `${TABLE.top - 4}%`, transform: 'translate(-50%,-50%)', animation: 'tp-serve 0.8s ease-in-out forwards' }}>
                  <style>{`@keyframes tp-serve { 0% { left: ${TABLE.cx}%; top: ${TABLE.top - 4}% } 60% { top: ${TABLE.top - 18}% } 100% { left: ${serving.to}%; top: 68% } }`}</style>
                  <Thing id={theme.treats[0]} size={Math.round(30 * sc)} />
                </span>
              )}

              {/* the front row: Kailia, the friend, and whoever is visiting */}
              <KailiaActor x={KAILIA_X} y={GROUND} h={Math.round(104 * sc)} hop={kailiaHop} moveMs={900} />
              {guests.filter(g => g.pose !== 'seat').map(g => <Guest key={g.m.id} g={g} size={guestSize} />)}
              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={hintOn ? GUEST_X - 17 : petX} y={GROUND} h={Math.round(64 * sc)}
                  mood={hintOn ? 'talk' : petMood} moodKey={petMoodKey} moveMs={700} onTap={tickle} z={8} tapLabel={`Ask ${pet.name} for a hint`} />
              </div>
              {/* what Kailia and the guest are holding (it changes hands after kind words) */}
              {held.map(h => {
                const spot = h.at === 'kailia' ? KAILIA_HOLD : GUEST_HOLD;
                const size = Math.round(30 * sc);
                // Kailia holds hers in a little diagonal stack in her hands
                // (her friend stands close beside her); a guest's are side by side
                const k = h.slot - (h.of - 1) / 2;
                const dx = h.at === 'kailia' ? k * 3.2 : k * 5;
                const dy = h.at === 'kailia' ? -k * 5.5 : 0;
                return (
                  <span key={h.key} data-held={h.id} data-held-by={h.at} className="absolute pointer-events-none" aria-hidden="true"
                    style={{ left: `${spot.x + dx}%`, top: `${spot.y + dy}%`, transform: 'translate(-50%, -50%)', zIndex: 9,
                      transition: 'left 0.8s cubic-bezier(.45,.05,.4,1), top 0.8s cubic-bezier(.3,-0.4,.4,1)',
                      filter: 'drop-shadow(0 2px 0 rgba(31,35,64,0.25))' }}>
                    <Thing id={h.id} size={size} />
                  </span>
                );
              })}
              {said && (
                <div data-kailia-says className="absolute bounce-in" style={{ left: '3%', bottom: '37%', maxWidth: '58%', zIndex: 10 }}>
                  <div className="px-3 py-2 font-extrabold leading-snug" style={{ background: CREAM, color: INK, border: `2.5px solid ${INK}`, borderRadius: LEAF_S, fontSize: 14, boxShadow: `0 4px 0 ${INK}` }}>{said}</div>
                  <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true" style={{ display: 'block', marginLeft: 22, marginTop: -2 }}>
                    <path d="M2 1 L16 1 L5 11z" fill={CREAM} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
                    <path d="M1 0 H17" stroke={CREAM} strokeWidth="3" />
                  </svg>
                </div>
              )}
              {party && (
                <p className="absolute left-0 right-0 text-center bounce-in pointer-events-none" style={{ top: '24%', zIndex: 11 }}>
                  <span className="inline-block px-4 py-1.5 font-extrabold" style={{ background: LANTERN, color: INK, border: `2.5px solid ${INK}`, borderRadius: LEAF_S, boxShadow: `0 4px 0 ${INK}`, fontSize: 18, fontFamily: 'var(--ks-display, inherit)' }}>Everyone is welcome!</span>
                </p>
              )}
              {burstLayer}
            </div>

            {/* after kind words (and on the party): the one clear way on */}
            {(picked || party) && (
              <div className="mt-3 lg:mt-0 lg:col-start-2 space-y-2" data-feedback>
                {picked && !party && (
                  <div className="px-4 py-3 font-extrabold leading-snug" style={{ background: LANTERN, color: INK, border: `2.5px solid ${INK}`, borderRadius: LEAF, boxShadow: `0 5px 0 ${INK}`, fontSize: 17 }}>
                    &ldquo;{picked}&rdquo;
                  </div>
                )}
                <button key={nudge} type="button" data-continue onClick={() => (party ? setPhase('levelDone') : goOn())}
                  className={`w-full inline-flex items-center justify-center gap-2 font-extrabold active:scale-[0.97] transition-transform bounce-in ${nudge ? 'tp-nudge' : ''}`}
                  style={{ minHeight: 64, background: '#2E5B45', color: CREAM, border: `2.5px solid ${INK}`, borderRadius: LEAF, boxShadow: `0 5px 0 ${INK}, 0 0 0 3px ${LANTERN}`, fontSize: 20, fontFamily: 'var(--ks-display, inherit)' }}>
                  Continue <span className="tp-go-arrow"><GoArrow size={22} /></span>
                </button>
              </div>
            )}

            {/* what Kailia could say */}
            {moment && !party && !picked && (
              <div className="mt-3 lg:mt-0 lg:col-start-2 space-y-2" data-choices>
                {order.map((o, i) => {
                  const glow = hintOn && o.kind;
                  const isPicked = picked === o.t;
                  return (
                    <div key={`${moment.id}-${o.t}`} className="relative float-up-in" style={{ animationDelay: `${i * 110}ms` }}>
                      <button data-kind={o.kind ? 'kind' : 'oops'} data-opt={i} onClick={() => choose(o, i)} disabled={!!picked && !isPicked}
                        className={`w-full text-left pl-4 pr-16 py-3 transition-transform active:scale-[0.97] ${glow ? 'hint-glow' : ''} ${readingAt === i ? 'tp-reading' : ''} ${isPicked ? 'kp-jelly' : ''}`}
                        style={{
                          minHeight: Math.max(58, Math.min(80, fit.look.minTap)),
                          background: isPicked ? LANTERN : glow ? '#FFE9BE' : CREAM, borderRadius: LEAF,
                          border: `2.5px solid ${INK}`,
                          boxShadow: glow ? `0 5px 0 ${INK}, 0 0 0 4px ${LANTERN}, 0 0 20px rgba(244,174,63,0.9)` : `0 5px 0 ${INK}`,
                          opacity: picked && !isPicked ? 0.45 : 1,
                        }}>
                        <span className="block font-extrabold leading-snug" style={{ fontSize: 17, color: INK, fontFamily: 'var(--ks-text, inherit)' }}>&ldquo;{o.t}&rdquo;</span>
                      </button>
                      {/* hear just this one */}
                      <button aria-label="Hear it" data-hear={i} onClick={() => { setReadingAt(i); sayOnly(o.t, () => setReadingAt(r => (r === i ? -1 : r))); }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-12 h-12 inline-flex items-center justify-center"
                        style={{ background: PAPER, border: `2px solid ${INK}`, borderRadius: LEAF_S }}>
                        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                          <path d="M4 9 H8 L13 5 V19 L8 15 H4z" fill={LANTERN} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
                          <path d="M16 9 Q18.5 12 16 15 M18.5 6.5 Q23 12 18.5 17.5" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div data-noel-box className="flex items-center gap-3 mt-3 p-3 lg:col-start-2"
              onClick={() => { if (party) setPhase('levelDone'); else if (picked) goOn(); }}
              style={{ background: CREAM, border: `2.5px solid ${INK}`, borderRadius: LEAF, boxShadow: `0 5px 0 ${INK}`, cursor: picked || party ? 'pointer' : undefined }}>
              <PandaSprite size={46} expression={noelMood} style={{ flexShrink: 0 }} />
              {/* this game speaks for itself, so the bubble is data-guide (not data-read-aloud); a tap hears it again */}
              {/* after kind words the whole feedback area is a Continue too */}
              <button data-guide onClick={() => {
                if (party) { setPhase('levelDone'); return; }
                if (picked) { goOn(); return; }
                if (moment && noelLine === moment.ask) speakAsk(moment, order); else sayOnly(noelLine);
              }}
                className="flex-1 text-left font-bold leading-snug" style={{ color: INK, fontSize: 17, fontFamily: 'var(--ks-text, inherit)' }}>
                {noelLine}
              </button>
              {/* one little cup per guest: filled once they joined */}
          <span className="flex gap-1.5 self-start mt-1" aria-hidden="true">
            {phase === 'playing' && moments.map((m, i) => (
              <span key={m.id} data-guest-dot={i < idx || (i === idx && picked) ? 'done' : i === idx ? 'now' : 'next'} className="inline-block w-3 h-3"
                style={{ borderRadius: '6px 2px 6px 2px', background: i < idx || (i === idx && picked) ? LANTERN : 'rgba(31,35,64,0.15)', border: i === idx && !picked ? `2px solid ${INK}` : undefined, transition: 'all 0.3s' }} />
            ))}
          </span>

            </div>
            <p className="text-center text-[12px] mt-3 lg:col-start-2" style={{ color: PAPER, opacity: 0.8 }}>
              Grown-ups: try acting the kind words out together, with real cups and plates!
            </p>
          </div>
        )}
      </div>

      {phase === 'levelDone' && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <GameFinish
            title={`Level ${level} complete!`}
            theme={{ bg: NIGHT, accent: LANTERN, accent2: '#E38B1E' }}
            pet={pet}
            trophy={<span className="inline-block" style={{ filter: 'drop-shadow(0 0 18px rgba(255,241,184,0.7))' }}><Things ids={theme.treats.slice(0, 2)} size={72} /></span>}
            message={<>The {theme.title} was a big success. Kind words made {moments.length} friends feel welcome!</>}
            earned={earned}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('tea-party', level)); setPhase('intro'); }}>Next party <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}
