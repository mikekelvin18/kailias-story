'use client';

import StarTotal from '@/components/ui/StarTotal';
import { RestSoonSign, useRestSoon } from '@/components/PlayTimer';
import ChildAvatar from '@/components/characters/ChildAvatar';
import Link from 'next/link';
import { useEffect, useMemo, useState, useRef, useSyncExternalStore } from 'react';
import { subscribeTapToStart, tapToStartShowing } from '@/components/TapToStart';
import { useRouter } from 'next/navigation';
import { useAssessment } from '@/context/AssessmentContext';
import KailiaSprite from '@/components/characters/KailiaSprite';
import MapKailia, { walkMs } from '@/components/world/MapKailia';
import { useReducedMotion } from '@/components/world/useReducedMotion';
import LiveArt from '@/components/characters/LiveArt';
import PandaSprite from '@/components/characters/PandaSprite';
import {
  LANDS, BONUS_LANDS, Land, AdventureProgress, loadProgress, rememberLaunchLand, markCelebrated, launchLand, mapCheerLand, clearMapCheer,
  coreQuests, landStars, isLandComplete, isLandUnlocked, isBonusLandUnlocked, areRealmsOpen, currentLandIndex, isQuestFree,
} from '@/lib/adventure';
import { developmentalBand, BAND_INFO } from '@/lib/difficulty';
import { bandForMonths, PLAY_TOGETHER_NOTE, shiftedMonths } from '@/lib/ageBands';
import { useChildGamePrefs } from '@/hooks/useGameFit';
import { todaysQuests, getTodayReports, todayKey, ParentActivity, DOMAIN_META, ActivityDomain } from '@/lib/activities';
import { loadRewards, explorerLevel, COMPANIONS, RewardsState, pendingCompanionReveal, markCompanionCelebrated } from '@/lib/rewards';
import { isPremium } from '@/lib/premium';
import { takeReturnPath, clearReturnPath } from '@/lib/returnTo';
import { TRAILS, companionFor } from '@/lib/companionTrails';
import BottomNav from '@/components/BottomNav';
import CarePet from '@/components/carepet/CarePet';
import PopupClose, { OnTop } from '@/components/PopupClose';
import CalmToggle from '@/components/CalmToggle';
import FeelingsCheck from '@/components/FeelingsCheck';
import { LAND_FEELING } from '@/lib/wellbeing';
import { JUMP_FEELINGS_KEY } from '@/lib/jump';
import ThemeToggle from '@/components/ThemeToggle';
import { scopedKey, activeChild } from '@/lib/family';
import { useHubTheme } from '@/hooks/useHubTheme';
import { PineTree, Mushroom, Rainbow } from '@/components/scenery/Scenery';
import { Thing } from '@/components/art/things';
import { Sun, Moon, Sparkle, Butterfly, Flower, Birds, StarIcon, LockIcon } from '@/components/scenery/SkyDecor';
import LivingSky from '@/components/scenery/LivingSky';
import HomeHouse from '@/components/scenery/HomeHouse';

interface DecorItem {
  C: (props: { size?: number; className?: string }) => React.ReactElement; // illustrated SVG
  x: number; y: number; s: number;
  still?: boolean;   // has no motion of its own, so give it a gentle float
}

const DAILY_SEEN_KEY = 'kailia_daily_seen_v1';

// ── Tiny sound effects (no audio files needed) ────────────────────────────────

import { soundEnabled } from '@/lib/accessibility';
import { audioCtx, sfxOut } from '@/lib/sfx';
import { say } from '@/lib/voice';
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
  } catch { /* sound is a bonus, never an error */ }
}

const sfx = {
  open:   () => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.08, d: 0.2 }]),
  locked: () => playNotes([{ f: 392, t: 0, d: 0.1 }, { f: 440, t: 0.09, d: 0.14 }]), // a soft "not yet", never a low buzz
  play:   () => playNotes([{ f: 523, t: 0, d: 0.1 }, { f: 659, t: 0.07, d: 0.1 }, { f: 784, t: 0.14, d: 0.25 }]),
  fanfare:() => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.12, d: 0.15 }, { f: 784, t: 0.24, d: 0.15 }, { f: 1047, t: 0.36, d: 0.4 }]),
  // Kailia's soft little footsteps along the trail (low and short, never a high hold)
  steps:  (ms: number) => playNotes(Array.from({ length: Math.max(2, Math.floor(ms / 250)) }, (_, i) => ({ f: i % 2 ? 330 : 294, t: i * 0.25, d: 0.06 }))),
  // her "yay!" pose back on the map after a won game
  cheer:  () => playNotes([{ f: 659, t: 0, d: 0.12 }, { f: 784, t: 0.1, d: 0.12 }, { f: 1047, t: 0.2, d: 0.3 }]),
};

// ── Map decorations (pure charm) ──────────────────────────────────────────────
// Two skies to choose from — a bright daytime map (friendlier, easier to
// read at a glance) or the original moonlit one, picked with the shared
// hub theme toggle (lib/theme.ts, hooks/useHubTheme.ts) and remembered
// per-device (not child data, just a display preference).

// Every decoration is a drawn illustration with its own motion — the sun
// turns, sparkles twinkle, the butterfly flaps, the flower sways
// (components/scenery/SkyDecor.tsx). The clouds are no longer decorations
// here: real-looking clouds drift across the whole map behind everything
// (components/scenery/LivingSky.tsx). `still` scenery (mountains, trees)
// gets the gentle float it always had. The mountain and volcano were
// dropped once the lands became painted islands: they crowded the labels.
const DECOR_BRIGHT: DecorItem[] = [
  { C: Sun, x: 6,  y: 2,  s: 44 }, { C: Rainbow, x: 34, y: 6,  s: 46, still: true },
  { C: Sparkle, x: 40, y: 12, s: 16 }, { C: Birds, x: 70, y: 27, s: 34 },
  { C: Sparkle, x: 36, y: 34, s: 13 },
  { C: Flower, x: 8,  y: 47, s: 20 }, { C: Mushroom, x: 45, y: 78, s: 26, still: true },
  { C: PineTree, x: 33, y: 90, s: 32, still: true }, { C: PineTree, x: 60, y: 93, s: 26, still: true },
  { C: Sparkle, x: 20, y: 95, s: 14 }, { C: Butterfly, x: 66, y: 54, s: 22 },
];

const DECOR_DARK: DecorItem[] = [
  { C: Moon, x: 6,  y: 2,  s: 44 }, { C: Sparkle, x: 55, y: 5,  s: 18 },
  { C: Sparkle, x: 40, y: 12, s: 14 }, { C: Sparkle, x: 82, y: 14, s: 12 },
  { C: Sparkle, x: 36, y: 34, s: 13 },
  { C: Flower, x: 8,  y: 47, s: 20 }, { C: Mushroom, x: 45, y: 78, s: 26, still: true },
  { C: PineTree, x: 33, y: 90, s: 32, still: true }, { C: PineTree, x: 60, y: 93, s: 26, still: true },
  { C: Sparkle, x: 20, y: 95, s: 14 }, { C: Butterfly, x: 66, y: 54, s: 22 },
];

const IDLE_LINES = [
  "Where should we explore today?",
  "Kailia says every explorer starts somewhere!",
  "Tap a land to visit it with us!",
  "I brought bamboo snacks for the journey!",
  "No rush — we go at YOUR pace!",
  "See Kailia's little house? Tap it to visit her garden!",
  "Kailia's flowers are waiting at home. Shall we water them?",
];

/** where Kailia's house sits on the map (same viewBoxes as the lands) */
const HOME_SPOT = { portrait: { x: 55, y: 372 }, landscape: { x: 622, y: 362 } };

// weakest assessment domain → the land where it can grow
const DOMAIN_LAND: Record<string, string> = {
  writing: 'firefly-forest',
  math: 'dragons-cave',
  reading: 'whispering-signposts',
  communication: 'story-keepers',
};

// The greeting counts the lands really on the map (round 16: it said "six"
// while all eight islands were open). Names and count both come from
// LANDS/BONUS_LANDS in lib/adventure.ts, the one list of lands.
const NUMBER_WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
function landsWaiting(name: string | undefined, realmsOpen: boolean): string {
  const n = LANDS.length + (realmsOpen ? BONUS_LANDS.length : 0);
  const words = `${NUMBER_WORD[n] ?? n} magical lands are waiting!`;
  return name ? `${name}, ${words}` : words.charAt(0).toUpperCase() + words.slice(1);
}

export default function AdventureMap() {
  const { state, totalScore, devMonths, chronoMonths } = useAssessment();
  const band = developmentalBand(state.ageGroup, totalScore, devMonths);
  const { gameLevel } = useChildGamePrefs();
  const togetherBand = bandForMonths(shiftedMonths(devMonths ?? chronoMonths, gameLevel)) === 'together';
  const [progress, setProgress] = useState<AdventureProgress>({ played: {}, celebrated: [] });
  const [hydrated, setHydrated] = useState(false);
  const restSoon = useRestSoon();
  const [openLand, setOpenLand] = useState<Land | null>(null);
  // Kailia on the map (components/world/MapKailia.tsx): the land she stands
  // on (null = the current land), a walk along the trail in progress, and
  // a cheer after a won game
  const [kailiaAt, setKailiaAt] = useState<number | null>(null);
  const [walk, setWalk] = useState<{ from: number; to: number; n: number } | null>(null);
  const walkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [kailiaCheer, setKailiaCheer] = useState(0);
  const [cheerWaiting, setCheerWaiting] = useState(false);
  const reducedMotion = useReducedMotion();
  useEffect(() => () => { if (walkTimer.current) clearTimeout(walkTimer.current); }, []);
  const [celebrating, setCelebrating] = useState<Land | null>(null);
  const [feelingLand, setFeelingLand] = useState<string | null>(null);
  const [shakeId, setShakeId] = useState<string | null>(null);
  const [noelLine, setNoelLine] = useState(IDLE_LINES[0]);
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('happy');
  const [dailyPrompt, setDailyPrompt] = useState<ParentActivity[] | null>(null);
  // one pop-up per visit: if today's quests popped up, the care pet waits
  // to be tapped instead of popping up right after
  const [dailyPopped, setDailyPopped] = useState(false);
  // today's quests wait until "Tap to start!" has been tapped away
  const waitForStart = useSyncExternalStore(subscribeTapToStart, tapToStartShowing, () => true);
  const [rewards, setRewards] = useState<RewardsState>({ starlight: 0, gameLevels: {}, celebratedCompanions: [] });
  const [showGuide, setShowGuide] = useState(false);
  const [newCompanion, setNewCompanion] = useState<(typeof COMPANIONS)[number] | null>(null);
  // Kailia's cheer after a won game waits until the child can see the map:
  // "Tap to start!" gone and no pop-up over it
  const mapCovered = waitForStart || !!openLand || !!celebrating || !!newCompanion || !!feelingLand || showGuide || !!dailyPrompt;
  // (the daily pet waits too, until she has finished cheering)
  const cheered = useRef(false);
  useEffect(() => {
    if (!cheerWaiting || mapCovered || cheered.current) return;
    const t = setTimeout(() => {
      cheered.current = true;
      clearMapCheer();
      setKailiaCheer(n => n + 1);
      sfx.cheer();
      setTimeout(() => setCheerWaiting(false), 2400);
    }, 600);
    return () => clearTimeout(t);
  }, [cheerWaiting, mapCovered]);
  const { theme, name: themeName } = useHubTheme();
  const bright = themeName === 'bright';
  const [child, setChild] = useState<ReturnType<typeof activeChild>>(null);

  // activeChild() reads localStorage, which doesn't exist during SSR —
  // reading it directly in render would make the server-rendered HTML
  // (no badge) mismatch the client's first paint (badge present).
  // Loading it into state after mount keeps server and client in sync.
  useEffect(() => { setChild(activeChild()); }, []);
  // The map always opens at the top, where the lands start (reviewer
  // 2026-11-25: a phone turned sideways opened it scrolled down past the
  // lands, because the browser brought back the last page's scroll).
  useEffect(() => {
    const before = history.scrollRestoration;
    try { history.scrollRestoration = 'manual'; } catch { /* fine */ }
    window.scrollTo(0, 0);
    const again = requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => { cancelAnimationFrame(again); try { history.scrollRestoration = before; } catch { /* fine */ } };
  }, []);

  // A game started from a friend's trail sends its "back to the map" tap
  // here; go straight on to that trail instead (see lib/returnTo.ts).
  const router = useRouter();
  useEffect(() => {
    const back = takeReturnPath();
    if (back) router.replace(back);
  }, [router]);

  // A newly-unlocked companion is a one-time surprise reveal (the
  // celebration modal below) instead of a permanent row on the map —
  // pendingCompanionReveal only returns one not shown yet.
  useEffect(() => {
    const r = loadRewards();
    setRewards(r);
    const pending = pendingCompanionReveal(r);
    if (pending) setNewCompanion(pending);
  }, []);

  const [premium, setPremiumState] = useState(false);
  useEffect(() => { setPremiumState(isPremium()); }, []);

  const DECOR = bright ? DECOR_BRIGHT : DECOR_DARK;

  // Load saved progress + detect a land finished on the last game visit
  useEffect(() => {
    const p = loadProgress();
    setProgress(p);
    setHydrated(true);
    const done = LANDS.find(l => isLandComplete(p, l) && !p.celebrated.includes(l.id));
    if (done) {
      setCelebrating(done);
      sfx.fanfare();
    }
    // back from a game: Kailia stands on the land she played in, and after a
    // won game she cheers there (lib/adventure.ts mapCheerLand)
    const launched = LANDS.findIndex(l => l.id === launchLand());
    if (launched >= 0) setKailiaAt(launched);
    const cheerAt = LANDS.findIndex(l => l.id === mapCheerLand());
    if (cheerAt >= 0) {
      setKailiaAt(cheerAt);
      if (!done) setCheerWaiting(true);
    }
    // a preview jump link (/go/feelings) opens the feelings check-in
    try {
      const f = sessionStorage.getItem(JUMP_FEELINGS_KEY);
      if (f && LAND_FEELING[f]) setFeelingLand(f);
    } catch { /* fine without */ }
    // a preview jump link (/go/land/<id>, lib/jump.ts) opens one land's sheet
    try {
      const jump = sessionStorage.getItem('kailia_jump_open_land');
      sessionStorage.removeItem('kailia_jump_open_land');
      const land = jump ? [...LANDS, ...BONUS_LANDS].find(l => l.id === jump) : null;
      if (land && !done) { setOpenLand(land); setNoelLine(land.noelIntro); setNoelMood('excited'); }
    } catch { /* fine without */ }
  }, []);

  // For families below school age, today's quests ARE the main event —
  // pop them up front and center (once per day, until done or dismissed)
  useEffect(() => {
    if (!band) return;
    try {
      if (localStorage.getItem(scopedKey(DAILY_SEEN_KEY)) === todayKey()) return;
      const quests = todaysQuests(band);
      const reports = getTodayReports();
      if (quests.every(q => reports[q.id] !== undefined)) return;
      setDailyPrompt(quests);
      setDailyPopped(true);
    } catch { /* never block the map */ }
  }, [band]);

  function dismissDaily() {
    try { localStorage.setItem(scopedKey(DAILY_SEEN_KEY), todayKey()); } catch { /* ignore */ }
    setDailyPrompt(null);
  }
  // Escape closes whichever map pop-up box is open
  const escRef = useRef<() => void>(() => {});
  useEffect(() => {
    escRef.current = () => {
      if (openLand) setOpenLand(null);
      else if (showGuide) setShowGuide(false);
      else if (dailyPrompt) dismissDaily();
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') escRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);


  // tapping Noel: a happy jump, a giggle and the next thing he wants to say
  const [noelHop, setNoelHop] = useState(0);
  const noelTalkRef = useRef(0);
  function tapNoel() {
    setNoelHop(n => n + 1);
    setNoelMood('celebrating');
    noelTalkRef.current = (noelTalkRef.current + 1) % IDLE_LINES.length;
    const line = IDLE_LINES[noelTalkRef.current];
    setNoelLine(line);
    say(line);
    setTimeout(() => setNoelMood('happy'), 1400);
  }

  // Noel chats while idle
  useEffect(() => {
    const t = setInterval(() => {
      setNoelLine(IDLE_LINES[Math.floor(Math.random() * IDLE_LINES.length)]);
      setNoelMood('happy');
    }, 8000);
    return () => clearInterval(t);
  }, []);

  const curIdx = useMemo(() => currentLandIndex(progress), [progress]);

  // Gentle nudge toward the land matching the assessment's weakest domain
  const focusLandId = useMemo(() => {
    const entries = Object.entries(state.scores).filter(([, v]) => v > 0);
    if (!entries.length) return null;
    const weakest = entries.sort((a, b) => a[1] - b[1])[0][0];
    return DOMAIN_LAND[weakest] ?? null;
  }, [state.scores]);

  function tapLand(land: Land, idx: number) {
    if (!isLandUnlocked(progress, idx)) {
      sfx.locked();
      setShakeId(land.id);
      setTimeout(() => setShakeId(null), 400);
      setNoelLine(`Not yet! Let's visit ${LANDS[idx - 1].name} first — together!`);
      setNoelMood('thinking');
      return;
    }
    setNoelLine(land.noelIntro);
    setNoelMood('excited');
    const arrive = () => {
      if (walkTimer.current) clearTimeout(walkTimer.current);
      walkTimer.current = null;
      setWalk(null);
      setKailiaAt(idx);
      sfx.open();
      setOpenLand(land);
    };
    // a second tap on the land she is walking to opens it straight away
    if (walk && walk.to === idx) { arrive(); return; }
    const from = walk ? walk.to : (kailiaAt ?? curIdx);
    if (reducedMotion || from === idx || from < 0) { arrive(); return; }
    // Kailia walks along the trail to the land, then its card opens
    if (walkTimer.current) clearTimeout(walkTimer.current);
    const ms = walkMs(Math.abs(idx - from));
    setKailiaAt(from);
    setWalk(w => ({ from, to: idx, n: (w?.n ?? 0) + 1 }));
    sfx.steps(ms);
    walkTimer.current = setTimeout(arrive, ms + 60);
  }

  // Bonus realms (Space Outpost, Coral Reef) are only ever rendered once
  // already unlocked, so opening one never needs the locked-check tapLand
  // does for the main path.
  function openBonusLand(land: Land) {
    sfx.open();
    setOpenLand(land);
    setNoelLine(land.noelIntro);
    setNoelMood('excited');
  }

  function startQuest(land: Land) {
    sfx.play();
    clearReturnPath();
    // the quest's star lights up when the child finishes it (see
    // recordQuestWin), not just for opening it
    rememberLaunchLand(land.id);
    // navigation happens via the <Link>
  }

  function closeCelebration(land: Land) {
    setProgress(markCelebrated(land.id));
    setCelebrating(null);
    // then Kailia shares how she felt there and asks how the child feels
    if (LAND_FEELING[land.id]) setFeelingLand(land.id);
  }

  // Renders the map at either the phone (portrait, land.x/land.y) or
  // tablet/desktop (landscape, land.dx/land.dy) coordinates — see the
  // "The map" section below for why there are two.
  function renderMap(mode: 'portrait' | 'landscape') {
    const bonusUnlocked = hydrated && areRealmsOpen(progress);
    // Bonus lands are always ON the map (even before they're unlocked) as
    // a blurred, mysterious tease — Kailia can see a portal is forming
    // out there, building anticipation, instead of them just materializing
    // out of nowhere the moment the 6th land is finished.
    const allLands = [...LANDS, ...BONUS_LANDS];
    // They live in extra canvas room BELOW the main path (not woven into
    // its winding trail) — a separate "new realms" strip, not two more
    // stops needing a connector line drawn back across the whole map.
    const VBW = mode === 'portrait' ? 400 : 1180;
    const VBH = mode === 'portrait' ? 800 : 460;
    const gx = (land: Land) => mode === 'portrait' ? land.x : land.dx;
    const gy = (land: Land) => mode === 'portrait' ? land.y : land.dy;
    const landPts = LANDS.map(l => ({ x: gx(l), y: gy(l) }));

    return (
      <div className="relative w-full h-full rounded-3xl overflow-hidden shadow-2xl"
        style={{ border: '3px solid rgba(255,255,255,0.15)' }}>

        {/* Trail — only the main 6 lands connect; bonus lands are
            standalone portals, not stops on this path. */}
        <svg viewBox={`0 0 ${VBW} ${VBH}`} className="absolute inset-0 w-full h-full" style={{ scale: 'var(--kp-map-s, 1) var(--kp-map-sy, 1)', translate: '0 var(--kp-map-dy, 0px)' }} xmlns="http://www.w3.org/2000/svg">
          {LANDS.slice(0, -1).map((a, i) => {
            const b = LANDS[i + 1];
            const ax = gx(a), ay = gy(a), bx = gx(b), by = gy(b);
            const midY = (ay + by) / 2;
            const d = `M ${ax} ${ay} C ${ax} ${midY}, ${bx} ${midY}, ${bx} ${by}`;
            const traveled = isLandUnlocked(progress, i + 1);
            return (
              <g key={a.id}>
                <path d={d} fill="none" stroke={bright ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.07)'} strokeWidth="16" strokeLinecap="round" />
                <path d={d} fill="none"
                  stroke={traveled ? '#F59E0B' : (bright ? 'rgba(71,85,105,0.45)' : 'rgba(255,255,255,0.45)')}
                  strokeWidth={traveled ? 5 : 4}
                  strokeLinecap="round"
                  strokeDasharray={traveled ? undefined : '0.5 14'} />
              </g>
            );
          })}
        </svg>

        {/* Scenery */}
        {DECOR.map((d, i) => {
          // on the tall map the two pines stood on the bonus realms' names:
          // there they grow in the bottom corners instead
          const pine = mode === 'portrait' && d.C === PineTree ? (d.x < 50 ? { x: 3, y: 92 } : { x: 92, y: 93 }) : null;
          return (
          <span key={i} className={d.still ? 'absolute float' : 'absolute'}
            style={{ left: `${pine?.x ?? d.x}%`, top: `${pine?.y ?? d.y}%`, opacity: d.still ? 0.85 : 1, animationDelay: `${i * 0.5}s`, pointerEvents: 'none' }}>
            <d.C size={d.s} />
          </span>
          );
        })}

        {/* Kailia's house: the way into her home and garden */}
        {(() => {
          const h = HOME_SPOT[mode];
          return (
            <Link href="/play/garden" onClick={() => sfx.open()} data-home-house aria-label="Kailia's Home: visit her house and garden"
              className="absolute text-center"
              style={{ left: `calc(50% + (${(h.x / VBW) * 100}% - 50%) * var(--kp-map-s, 1))`, top: `calc(50% + (${(h.y / VBH) * 100}% - 50%) * var(--kp-map-sy, 1) + var(--kp-map-dy, 0px))`, transform: 'translate(-50%, -50%)', width: '22%', zIndex: 2 }}>
              <span className={`relative inline-block home-bounce ${mode === 'portrait' ? 'w-16 sm:w-20 lg:w-24' : ''}`} style={mode === 'portrait' ? undefined : { width: '38%' }}>
                <span aria-hidden="true" className="absolute left-1/2 top-1/2 rounded-full pulse"
                  style={{ width: '120%', height: '90%', transform: 'translate(-50%, -40%)', background: 'radial-gradient(circle, rgba(255,226,122,0.55), transparent 70%)' }} />
                <span className="relative block"><HomeHouse size={96} /></span>
              </span>
              <span className="relative block mt-0.5 text-sm lg:text-base font-extrabold whitespace-nowrap px-1.5 py-0.5 rounded-lg mx-auto w-fit"
                style={{ color: '#3B2416', background: '#FFE7A8', border: '2px solid #FFFFFF' }}>
                Home
              </span>
            </Link>
          );
        })()}

        {/* Lands */}
        {allLands.map((land, idx) => {
          const isBonus = idx >= LANDS.length;
          const unlocked = isBonus ? bonusUnlocked : (hydrated && isLandUnlocked(progress, idx));
          const complete = isLandComplete(progress, land);
          const isCurrent = idx === curIdx;
          const isFocus = focusLandId === land.id && unlocked && !complete;

          function handleClick() {
            if (isBonus) {
              if (unlocked) openBonusLand(land);
              else {
                sfx.locked();
                setShakeId(land.id);
                setTimeout(() => setShakeId(null), 400);
                setNoelLine(`A new portal is forming out there... finish a quest in every land and let's see what it is! (${LANDS.filter(l => landStars(progress, l) >= 1).length} of 6 so far)`);
                setNoelMood('thinking');
              }
              return;
            }
            tapLand(land, idx);
          }

          return (
            <button key={land.id} onClick={handleClick} data-island data-land={land.id} {...(isBonus ? { 'data-bonus': '' } : {})}
              className={`absolute text-center ${shakeId === land.id ? 'shake' : ''}`}
              style={{ left: `calc(50% + (${(gx(land) / VBW) * 100}% - 50%) * var(--kp-map-s, 1))`, top: `calc(50% + (${(gy(land) / VBH) * 100}% - 50%) * var(--kp-map-sy, 1) + var(--kp-map-dy, 0px))`, transform: 'translate(-50%, -50%)', width: '25%' }}>
              {/* Bonus lands get a spinning portal ring — dim while
                  forming, vivid once unlocked — instead of the plain
                  circle every main land uses, so finishing the adventure
                  is rewarded with something that actually feels new. */}
              {/* (an open realm with a painted island needs no ring: under the
                  island it read as a smudge) */}
              {isBonus && !(land.art && unlocked) && (
                <span className={`absolute left-1/2 top-1/2 rounded-full portal-ring ${unlocked ? 'portal-pulse' : ''}`}
                  style={{
                    width: '4.6rem', height: '4.6rem',
                    background: unlocked
                      ? `conic-gradient(from 0deg, ${land.color}, ${land.glow}, #FBBF24, ${land.color})`
                      : 'conic-gradient(from 0deg, rgba(255,255,255,0.35), rgba(255,255,255,0.05), rgba(255,255,255,0.35))',
                    filter: unlocked ? 'blur(2px)' : 'blur(3px)',
                    opacity: unlocked ? 0.9 : 0.5,
                    zIndex: 0,
                  }} />
              )}
              {land.art ? (
                // Kelvin's painted island for this land, floating gently.
                // Locked lands show the island faded with a small lock, so
                // kids can already see where they're heading.
                // (the two bonus realms are a size smaller: on the wide map they
                // stand one above the other beside Owl's Tower)
                <span className={`relative inline-block ${isBonus ? 'w-20 lg:w-24' : 'w-20 sm:w-28 lg:w-32'} transition-transform hover:scale-110`}>
                  {unlocked && isCurrent && !complete && (
                    <span aria-hidden="true" className="absolute left-1/2 top-1/2 rounded-full pulse"
                      style={{ width: '82%', height: '72%', transform: 'translate(-50%, -45%)', background: `radial-gradient(circle, ${land.glow}66, transparent 70%)` }} />
                  )}
                  <LiveArt src={land.art} alt={land.name} size="100%" kind="land" pokeable={false}
                    style={{ filter: unlocked ? (complete && !isBonus ? 'drop-shadow(0 0 6px #FBBF24)' : 'none') : isBonus ? 'grayscale(0.5) blur(1.5px) opacity(0.6)' : 'grayscale(0.85) opacity(0.6)' }} />
                  {/* a bonus realm still forming is a misty tease with a sparkle, not a lock */}
                  {!unlocked && isBonus && (
                    <span aria-hidden="true" className="absolute left-1/2 top-1/2 sparkle" style={{ transform: 'translate(-50%, -50%)' }}><Sparkle size={30} color="#FDE68A" /></span>
                  )}
                  {!unlocked && !isBonus && (
                    <span className="absolute left-1/2 top-1/2 flex items-center justify-center rounded-full w-8 h-8 sm:w-10 sm:h-10 text-base sm:text-xl"
                      style={{ transform: 'translate(-50%, -50%)', background: 'rgba(255,255,255,0.85)', border: '2px solid rgba(100,116,139,0.5)' }} aria-label="Locked"><LockIcon size={20} /></span>
                  )}
                  {/* Done / not-done corner badge, so it's clear at a glance
                      which lands are finished even though the next land
                      opens after just one quest. Bottom corner: at the top
                      it sat under the name of the land above (Story Keepers
                      over Dragon's Cave on a phone). */}
                  {unlocked && !isBonus && complete && (
                    <span className="absolute bottom-1 right-0 flex items-center justify-center rounded-full w-6 h-6 sm:w-7 sm:h-7 text-xs sm:text-sm font-extrabold text-white"
                      style={{ background: '#16A34A', border: '2px solid white' }} aria-label="Finished">✓</span>
                  )}
                  {unlocked && !isBonus && !complete && landStars(progress, land) > 0 && (
                    <span className="absolute bottom-1 -right-3 rounded-full px-1.5 py-0.5 text-[11px] sm:text-sm font-extrabold whitespace-nowrap wiggle"
                      style={{ background: '#F59E0B', color: '#3B1F00', border: '2px solid white' }}
                      aria-label={`${landStars(progress, land)} of ${coreQuests(land).length} quests done`}>
                      {landStars(progress, land)}/{coreQuests(land).length}
                    </span>
                  )}
                </span>
              ) : (
              <span className={`relative inline-flex items-center justify-center rounded-full transition-transform hover:scale-110 ${isBonus ? 'w-14 h-14 text-2xl sm:w-16 sm:h-16 sm:text-3xl' : 'w-16 h-16 text-3xl sm:w-20 sm:h-20 sm:text-4xl lg:w-24 lg:h-24 lg:text-5xl'} ${isCurrent && unlocked && !complete ? 'pulse' : ''}`}
                  style={{
                    background: unlocked ? land.sky : (isBonus ? 'rgba(80,70,120,0.55)' : 'rgba(120,120,140,0.45)'),
                    border: `3.5px solid ${complete ? '#FBBF24' : unlocked ? land.color : 'rgba(255,255,255,0.25)'}`,
                    boxShadow: unlocked ? `0 0 22px ${land.glow}88` : 'none',
                    filter: unlocked ? 'none' : (isBonus ? 'blur(1.5px) grayscale(0.5)' : 'grayscale(0.9)'),
                  }}>
                  {unlocked ? (land.icon ? <Thing id={land.icon} size={isBonus ? 34 : 44} /> : land.emoji) : (isBonus ? <Sparkle size={30} color="#FDE68A" /> : <LockIcon size={28} />)}
                  {/* Done / not-done corner badge, so it's clear at a glance
                      which lands are finished even though the next land
                      opens after just one quest. */}
                  {unlocked && !isBonus && complete && (
                    <span className="absolute -top-1 -right-1 flex items-center justify-center rounded-full w-6 h-6 sm:w-7 sm:h-7 text-xs sm:text-sm font-extrabold text-white"
                      style={{ background: '#16A34A', border: '2px solid white' }} aria-label="Finished">✓</span>
                  )}
                  {unlocked && !isBonus && !complete && landStars(progress, land) > 0 && (
                    <span className="absolute -top-2 -right-4 rounded-full px-1.5 py-0.5 text-[11px] sm:text-sm font-extrabold whitespace-nowrap wiggle"
                      style={{ background: '#F59E0B', color: '#3B1F00', border: '2px solid white' }}
                      aria-label={`${landStars(progress, land)} of ${coreQuests(land).length} quests done`}>
                      {landStars(progress, land)}/{coreQuests(land).length}
                    </span>
                  )}
                </span>
              )}
              {/* mapLabel (a shorter name where needed) + whitespace-nowrap
                  keep this to one line — a long full name wrapping to 2-3
                  lines was tall enough to overlap the land below it. The two
                  bonus realms stand side by side, so their names are a size
                  smaller on a phone and never touch. */}
              <span className={`relative block mt-1 ${isBonus ? 'text-xs' : 'text-sm'} lg:text-base font-extrabold whitespace-nowrap px-1.5 py-0.5 rounded-lg mx-auto w-fit`}
                style={{ color: unlocked ? 'white' : 'rgba(255,255,255,0.85)', background: unlocked ? 'rgba(15,23,42,0.62)' : 'rgba(51,65,85,0.55)' }}>
                {unlocked ? (land.mapLabel ?? land.name) : (isBonus ? 'A new realm…' : (land.mapLabel ?? land.name))}
              </span>
              {unlocked && (
                <span className="relative block text-[11px] sm:text-sm mt-0.5" style={{ letterSpacing: 1 }}>
                  {land.quests.map((q, qi) => (
                    <StarIcon key={q.href} size={13} dim={qi >= landStars(progress, land)} />
                  ))}
                </span>
              )}
              {isFocus && (
                <span className={`relative block text-[10px] sm:text-xs font-extrabold mt-0.5 sparkle ${bright ? 'text-amber-700' : 'text-yellow-300'}`}>Noel&apos;s pick!</span>
              )}
            </button>
          );
        })}

        {/* Kailia stands on her land's front-left grass (so the land's own
            picture stays visible), breathing and blinking. Tap another land
            and she walks there along the trail (components/world/MapKailia.tsx). */}
        {hydrated && (
          <MapKailia lands={landPts} vbw={VBW} vbh={VBH} at={kailiaAt ?? curIdx} walk={walk} cheer={kailiaCheer}
            offset={mode === 'portrait' ? { x: -24, y: -26 } : { x: -34, y: -30 }} size={mode === 'portrait' ? 50 : 46} />
        )}
      </div>
    );
  }

  return (
    <main data-map-page className="h-dvh overflow-hidden" style={{ background: theme.background, isolation: 'isolate' }}>
      <LivingSky mood={bright ? 'day' : 'night'} />
      {/* One flex column, exactly one screen tall, never scrolls — the map
          (flex-1) is the only part that gives up space when the chrome
          around it needs more, on any phone/tablet/desktop height. Bottom
          padding reserves room for the fixed BottomNav so nothing sits
          behind it. */}
      <div data-map-col className="w-full h-full max-w-md sm:max-w-2xl lg:max-w-4xl xl:max-w-5xl mx-auto px-3 flex flex-col pb-[76px] sm:pb-[112px]">

        {/* Header — wraps to a second row on narrow phones instead of
            squeezing the title or badges into each other */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-3 pb-1 sm:pt-5 sm:pb-2 px-1 flex-shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className={`text-lg sm:text-2xl font-extrabold ${theme.title} truncate`}>
              <Thing id="map" size={26} /> Kailia&apos;s World
            </h1>
            {child && (
              <Link href="/family" title={`Playing as ${child.nickname} — tap to switch`}
                className="kp-tap-pad kp-tap-pad-lg rounded-full flex-shrink-0 flex"
                style={{ border: `1.5px solid ${theme.badgeBorder}` }}>
                <ChildAvatar avatar={child.avatar} size={28} />
              </Link>
            )}
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0 ml-auto">
            <button onClick={() => setShowGuide(true)}
              className={`kp-tap-pad inline-flex items-center gap-1 min-h-[40px] px-3 rounded-full font-bold text-base ${theme.badgeText} transition-transform hover:scale-105`}
              style={{ background: theme.badgeBg, border: `1.5px solid ${theme.badgeBorder}` }}>
              {/* the numbers wait for the saved total (round 14: a "0" or a
                  count from 0 showed before it was read) */}
              <StarIcon size={14} /> <span className="inline-flex items-center gap-1" style={{ visibility: hydrated ? 'visible' : 'hidden' }}>{hydrated ? <StarTotal value={rewards.starlight} /> : <span className="tabular-nums">0</span>} · Lv {explorerLevel(rewards.starlight)}</span> <span className="hidden sm:inline" style={{ opacity: 0.7 }}>ⓘ</span>
            </button>
          </div>
        </div>
        {/* second row: the greeting, then the day/night, calm (moon) and sound
            switches (the sound button docks here from components/GameMusic.tsx,
            so it never covers the pet egg or the tab bar) */}
        <div data-map-switches className="flex items-center gap-2 px-1 mb-1 sm:mb-3 flex-shrink-0">
          <p data-map-sub className={`flex-1 min-w-0 text-base leading-tight font-semibold ${theme.subtitle}`}>
            {/* two minutes before a break reminder, a small sign takes the greeting's place (round 14) */}
            {restSoon ? <RestSoonSign />
              : landsWaiting(state.childName, hydrated && areRealmsOpen(progress))}
          </p>
          <div className="flex items-center gap-2 ml-auto flex-shrink-0">
            <ThemeToggle />
            <CalmToggle />
            <span data-sound-slot className="flex" />
          </div>
        </div>

        {/* For young explorers, today's together-quests are the MAIN course —
            so they come before the map, with a why note */}
        {band !== null && (
          <Link href="/activities" className="block min-h-[48px] mb-1.5 sm:mb-3 rounded-xl sm:rounded-2xl p-1.5 sm:p-4 transition-transform hover:scale-[1.02] active:scale-[0.98] flex-shrink-0"
            style={{ background: '#F4AE3F', border: '2px solid #1F2340', borderRadius: 'var(--ks-leaf-sm)', boxShadow: '0 4px 0 #1F2340' }}>
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="text-xl sm:text-4xl">{BAND_INFO[band].emoji}</span>
              <div className="flex-1 min-w-0">
                <p className="text-base font-extrabold text-amber-950 leading-tight truncate">
                  Play Today&apos;s Quests →
                </p>
                <p className="hidden sm:block text-xs font-semibold text-amber-900 mt-0.5">
                  for your {BAND_INFO[band].name} — ~5 minutes of real-world play together
                </p>
              </div>
            </div>
            <p className="hidden sm:block text-[11px] text-amber-900 mt-2 leading-snug" style={{ opacity: 0.85 }}>
              Because {state.childName || 'your child'} is at the {BAND_INFO[band].name} stage,
              playing together with you helps most — the map games below are the fun extra.
            </p>
          </Link>
        )}

        {/* under 3 (age band "together", lib/ageBands.ts): the lands below are
            extras to play WITH a grown-up (Grok's review 2026-11-25) */}
        {togetherBand && (
          <p data-play-together className={`text-sm font-bold px-1 mb-1 flex-shrink-0 ${theme.subtitle}`}>
            <span className="font-extrabold">Play together:</span> {PLAY_TOGETHER_NOTE}
          </p>
        )}

        {/* ── The map ──
            Two versions, toggled by CSS breakpoint (not JS), so there's no
            hydration mismatch: a tall portrait map for phones (unchanged),
            and a wide landscape map for tablet/desktop using each land's
            dx/dy — spread left-to-right so the whole world fits without
            scrolling instead of just being a wider version of the same
            vertical scroll. */}
        {/* The landscape map only replaces the portrait one when there's
            actually more width than height to use (a real desktop monitor,
            or a tablet turned sideways) — a tall narrow screen (a tablet
            held upright) keeps the portrait map, which fills that shape
            properly instead of leaving a short wide map stranded in a sea
            of empty space above and below it. */}
        <div data-map-main className="flex-1 min-h-0 flex flex-col">
          <div className="sm:landscape:hidden flex-1 min-h-0"><div data-map-portrait className="contents">{renderMap('portrait')}</div></div>
          <div className="hidden sm:landscape:flex flex-1 min-h-0">{renderMap('landscape')}</div>
        </div>

        {/* ── Friends' adventures ──
            Each companion's own trail (lib/companionTrails.ts). They open
            once all six lands are finished; before that the button stays
            as a gentle tease and Noel explains. */}
        {(() => {
          const open = hydrated && isBonusLandUnlocked(progress);
          const faces = (
            <span className="flex -space-x-2 flex-shrink-0" aria-hidden="true">
              {TRAILS.map(t => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={t.slug} src={companionFor(t).art} alt="" width={30} height={30}
                  className="rounded-full"
                  style={{ width: 30, height: 30, objectFit: 'cover', objectPosition: '50% 20%', background: '#FFFFFF',
                    border: '2px solid #FFFFFF', filter: open ? 'none' : 'grayscale(0.7) brightness(0.9)' }} />
              ))}
            </span>
          );
          const cls = 'flex items-center gap-3 mt-2 sm:mt-3 min-h-[48px] px-3 py-2 rounded-2xl text-left font-extrabold text-base flex-shrink-0 transition-transform active:scale-[0.98]';
          const style = { background: theme.panelBg, border: `1.5px solid ${theme.panelBorder}` };
          return open ? (
            <Link href="/play/friends" className={cls} style={style} onClick={() => sfx.open()}>
              {faces}<span className={`flex-1 ${theme.subtitle}`}>Friends&apos; adventures</span>
              <span aria-hidden="true" className={theme.subtitle}>→</span>
            </Link>
          ) : (
            <button className={cls} style={style} onClick={() => {
              sfx.locked();
              setNoelLine('Your friends are planning their own adventures! Finish all six lands and they\'ll take you along.');
              setNoelMood('thinking');
            }}>
              {faces}<span className={`flex-1 ${theme.subtitle}`} style={{ opacity: 0.75 }}>Friends&apos; adventures</span>
              <LockIcon size={18} />
            </button>
          );
        })()}

        {/* ── Noel's guide bar ── */}
        {/* wraps in a narrow side column (phone sideways): the pet moves under
            Noel's words instead of squeezing them to one word per line */}
        <div className="flex flex-wrap items-center gap-3 mt-2 sm:mt-4 rounded-2xl p-2.5 sm:p-3 flex-shrink-0"
          style={{ background: theme.panelBg, border: `1.5px solid ${theme.panelBorder}` }}>
          {/* Round 13: tap Noel and he jumps, giggles and tells you something
              (he used to do nothing at all); he bobs gently while waiting */}
          <button type="button" data-noel-tap={noelHop} aria-label="Tap Noel" onClick={tapNoel}
            className="flex-shrink-0 rounded-full" style={{ background: 'none', border: 0, padding: 0, lineHeight: 0 }}>
            <span className={noelHop ? (noelHop % 2 ? 'kp-hop' : 'kp-hop2') : 'kp-idle-bob'} style={{ display: 'inline-block', transformOrigin: '50% 100%' }}>
              <PandaSprite size={46} expression={noelMood} />
            </span>
          </button>
          <div data-noel-bubble className="flex-1 min-w-[7.5rem] rounded-2xl px-4 py-2 sm:py-2.5 text-base leading-snug font-semibold text-gray-800 relative"
            style={{ background: 'white' }}>
            <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0"
              style={{ borderTop: '8px solid transparent', borderBottom: '8px solid transparent', borderRight: '10px solid white' }} />
            {noelLine}
          </div>
          {/* the daily care pet (components/carepet) — pops up once a day */}
          <CarePet holdAutoOpen={cheerWaiting || dailyPopped || showGuide || !!openLand || !!celebrating || !!newCompanion || !!feelingLand} />
        </div>

        {/* Companions no longer sit in a permanent row here — unlocking one
            is now a one-time surprise (the reveal modal below), and the
            full collection is still viewable inside the ✨ Starlight panel. */}

        {/* Quests and Printables now live in the bottom nav — only Results
            needs a footer link here since it isn't one of the four tabs. */}
        <div data-map-grownups className="text-center mt-2 sm:mt-4 flex-shrink-0">
          <Link href="/results"
            className="inline-flex items-center gap-1.5 min-h-[48px] px-4 rounded-full text-sm font-extrabold shadow-sm"
            style={{ background: theme.backBg, color: theme.backText, border: `1px solid ${theme.navBorder}` }}>
            For grown-ups: progress &amp; results
          </Link>
        </div>
      </div>

      {/* ── Starlight guide — explains the whole reward system ── */}
      {showGuide && (
        <OnTop>
        <div className="fixed inset-0 z-[65] flex overflow-y-auto p-4" role="dialog" aria-modal="true" aria-label="Starlight"
          style={{ background: 'rgba(10,8,40,0.84)' }} onClick={() => setShowGuide(false)}>
          <div className="relative m-auto w-full max-w-md p-5 bounce-in"
            style={{ background: 'linear-gradient(180deg, #1F2340, #151A33)', borderRadius: 'var(--ks-leaf)', border: '3px solid var(--ks-lantern)', boxShadow: '0 7px 0 #0c0f22, 0 28px 80px rgba(0,0,0,0.5)' }}
            onClick={e => e.stopPropagation()}>
            <PopupClose onClose={() => setShowGuide(false)} color="#FBBF24" />
            <div className="text-center mb-3">
              <PandaSprite size={70} expression="excited" className="mx-auto float" />
              <h2 className="ks-bubbly text-3xl inline-flex items-center gap-2"><StarIcon size={26} /> Starlight!</h2>
            </div>
            <div className="space-y-2.5 text-base font-semibold text-amber-50">
              <p className="rounded-2xl p-3" style={{ background: 'rgba(255,255,255,0.08)' }}>
                Every quest you play sprinkles <strong className="text-yellow-300">starlight</strong> —
                you earn it for <strong>trying</strong>, not just for being right!
              </p>
              <p className="rounded-2xl p-3" style={{ background: 'rgba(255,255,255,0.08)' }}>
                Collecting starlight raises your <strong className="text-yellow-300">Explorer level</strong> —
                you are level {explorerLevel(rewards.starlight)} with {rewards.starlight} starlight!
              </p>
              <div className="rounded-2xl p-3" style={{ background: 'rgba(255,255,255,0.08)' }}>
                <p className="mb-2">Sleeping <strong className="text-yellow-300">companions</strong> wake up
                  and join the adventure at starlight milestones:</p>
                {COMPANIONS.map(c => {
                  const unlocked = rewards.starlight >= c.at;
                  return (
                    <p key={c.name} className="flex items-center gap-2 py-0.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.art} alt="" width={32} height={32} style={{ width: 32, height: 32, objectFit: 'contain', filter: unlocked ? 'none' : 'grayscale(1) brightness(0.6)' }} />
                      <span className={unlocked ? 'text-emerald-300' : 'text-slate-300'}>
                        {c.name} — {unlocked ? 'awake! ✓' : <>sleeps until <StarIcon size={12} />{c.at}</>}
                      </span>
                    </p>
                  );
                })}
                {(() => {
                  const next = COMPANIONS.find(c => rewards.starlight < c.at);
                  return next ? (
                    <p className="mt-2 text-yellow-200">
                      Only <StarIcon size={13} />{next.at - rewards.starlight} more until {next.name} the {next.kind} wakes up!
                    </p>
                  ) : <p className="mt-2 text-yellow-200">Every companion is awake — amazing!</p>;
                })()}
              </div>
            </div>
            <button onClick={() => setShowGuide(false)}
              className="ks-stamp mt-5 w-full" style={{ boxShadow: '0 6px 0 #0c0f22' }}>
              Got it!
            </button>
          </div>
        </div>
        </OnTop>
      )}

      {/* ── Today's quests popup — the main event for little ones ── */}
      {dailyPrompt && band && !waitForStart && (
        <OnTop>
        <div className="fixed inset-0 z-[65] flex overflow-y-auto p-4" role="dialog" aria-modal="true" aria-label="Today's quests"
          style={{ background: 'rgba(10,8,40,0.84)' }} onClick={dismissDaily}>
          <div className="relative m-auto w-full max-w-md p-5 bounce-in text-center"
            style={{ background: 'var(--ks-cream)', borderRadius: 'var(--ks-leaf)', border: '3px solid var(--ks-ink)', boxShadow: '0 7px 0 var(--ks-ink), 0 28px 80px rgba(10,12,30,0.5)' }}
            onClick={e => e.stopPropagation()}>
            <PopupClose onClose={dismissDaily} color="#F59E0B" />
            <PandaSprite size={84} expression="excited" className="mx-auto float" />
            <h2 className="ks-display text-3xl font-bold text-[#1F2340] mt-1">Today&apos;s Quests!</h2>
            <p className="text-base font-semibold text-[#1F2340] mb-2">
              Noel picked {dailyPrompt.length === 1 ? 'a tiny adventure' : `${dailyPrompt.length} little adventures`} for {state.childName ? `${state.childName} the` : 'your'} {BAND_INFO[band].name} {BAND_INFO[band].emoji}
            </p>
            <p className="text-sm text-[#4A4E69] mb-4 px-2 leading-snug py-2"
              style={{ borderTop: '1.5px dashed var(--ks-rule)', borderBottom: '1.5px dashed var(--ks-rule)' }}>
              At the {BAND_INFO[band].name} stage, children grow fastest by playing{' '}
              <strong>together with you</strong>. That&apos;s why Noel suggests these quests first!
              Only ~{dailyPrompt.reduce((s, q) => s + q.minutes, 0)} minutes all together.
            </p>
            <div className="space-y-2 mb-5 text-left">
              {dailyPrompt.map((q, i) => (
                <div key={q.id} className="flex items-center gap-3 p-3" style={{ background: '#FDEBC8', border: '1.5px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)' }}>
                  <span className="text-3xl">{q.emoji}</span>
                  <span className="flex-1">
                    <span className="block ks-display font-bold text-base text-[#1F2340]">{i + 1}. {q.title}</span>
                    <span className="block text-sm text-[#4A4E69]">~{q.minutes} minutes together</span>
                  </span>
                </div>
              ))}
            </div>
            <Link href="/activities" onClick={dismissDaily}
              className="ks-stamp w-full">
              Let&apos;s play together! →
            </Link>
            <button onClick={dismissDaily} className="mt-2 min-h-[48px] px-4 text-base font-semibold text-[#1F2340] ks-link">
              Maybe later
            </button>
          </div>
        </div>
        </OnTop>
      )}

      {/* ── Land panel ── */}
      {openLand && (
        <OnTop>
        <div className="fixed inset-0 z-[65] flex overflow-y-auto p-4" role="dialog" aria-modal="true" aria-label={openLand.name}
          style={{ background: 'rgba(10,8,40,0.7)' }} onClick={() => setOpenLand(null)}>
          <div className="relative m-auto w-full max-w-md p-5 bounce-in" style={{ background: openLand.sky, borderRadius: 'var(--ks-leaf)', border: '3px solid var(--ks-ink)', boxShadow: '0 7px 0 var(--ks-ink), 0 28px 80px rgba(10,12,30,0.5)' }}
            onClick={e => e.stopPropagation()}>
            <PopupClose onClose={() => setOpenLand(null)} color={openLand.color} />
            <div className="flex items-center gap-3 mb-1 pr-9">
              {openLand.art
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={openLand.art} alt="" width={72} height={72} style={{ width: 72, height: 72, objectFit: 'contain', flexShrink: 0 }} />
                : openLand.icon ? <Thing id={openLand.icon} size={64} /> : <span className="text-5xl">{openLand.emoji}</span>}
              <div>
                <h2 className="ks-display text-2xl font-bold leading-tight" style={{ color: openLand.color }}>{openLand.name}</h2>
                <p className="text-sm font-semibold text-gray-600">{openLand.tagline}</p>
                {/* The same skill name the Parent Zone and Quest Library use,
                    so grown-ups can match each land to a skill. */}
                {DOMAIN_META[openLand.domain as ActivityDomain] && (
                  <p className="inline-block mt-1 px-2 py-0.5 text-sm font-extrabold"
                    style={{ background: 'var(--ks-cream)', color: 'var(--ks-ink)', border: '1.5px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)' }}>
                    Skill: {DOMAIN_META[openLand.domain as ActivityDomain].label}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2 my-3 p-3" style={{ background: 'rgba(255,247,230,0.9)', border: '1.5px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)' }}>
              <PandaSprite size={42} expression="excited" style={{ flexShrink: 0 }} />
              <p className="text-base text-gray-700 font-medium pt-1">{openLand.noelIntro}</p>
            </div>

            {/* Lands open early (one quest is enough), so a child can wander
                ahead with an earlier land half-done. A friendly nudge back to
                the first unfinished land — never a wall, just a reminder. */}
            {(() => {
              const idx = LANDS.findIndex(l => l.id === openLand.id);
              const unfinished = idx > 0 ? LANDS.slice(0, idx).find(l => !isLandComplete(progress, l)) : undefined;
              if (!unfinished) return null;
              const left = coreQuests(unfinished).length - landStars(progress, unfinished);
              return (
                <button onClick={() => { sfx.open(); setOpenLand(unfinished); setNoelLine(unfinished.noelIntro); }}
                  className="w-full flex items-center gap-2 mb-3 p-3 text-left transition-transform hover:scale-[1.02]"
                  style={{ background: '#FDEBC8', border: '2px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)' }}>
                  {unfinished.art
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={unfinished.art} alt="" width={44} height={44} style={{ width: 44, height: 44, objectFit: 'contain', flexShrink: 0 }} />
                    : <span className="text-3xl">{unfinished.emoji}</span>}
                  <span className="flex-1 text-[15px] leading-snug font-bold text-[#1F2340]">
                    {/* round 16: say plainly that this land's games ARE open, so the nudge
                        never reads as "locked" next to games marked Play! */}
                    All the games here are open! {unfinished.name} also has {left} more {left === 1 ? 'quest' : 'quests'} whenever you like.
                  </span>
                  <span className="ks-display px-3 py-1.5 font-bold text-[#1F2340] text-sm whitespace-nowrap" style={{ background: 'var(--ks-lantern)', border: '2px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)' }}>
                    Go there →
                  </span>
                </button>
              );
            })()}

            <div className="space-y-3">
              {openLand.quests.map((q, qi) => {
                const done = (progress.played[openLand.id] ?? []).includes(q.href);
                // First quest of every land stays free forever, so a family
                // can try every skill before upgrading — the rest need Premium.
                const locked = !premium && !isQuestFree(qi);
                return (
                  <Link key={q.href} href={locked ? '/upgrade' : q.href}
                    onClick={() => !locked && startQuest(openLand)}
                    className="flex items-center gap-3 p-3 transition-transform hover:scale-[1.02] active:scale-[0.98]"
                    style={{ background: 'var(--ks-cream)', border: '2px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)', boxShadow: '0 4px 0 var(--ks-ink)', ...(locked ? { opacity: 0.75 } : {}) }}>
                    <span className="flex items-center justify-center w-12 h-12 flex-shrink-0" style={locked ? { filter: 'grayscale(0.6)' } : undefined}>
                      {q.icon ? <Thing id={q.icon} size={44} /> : <span className="text-4xl">{q.emoji}</span>}
                    </span>
                    <span className="flex-1">
                      <span data-quest-title={q.title} className="block ks-display font-bold text-lg text-[#1F2340]">
                        {q.title} {done && <StarIcon size={15} />}
                      </span>
                      <span className="block text-sm text-gray-600">{q.desc}</span>
                    </span>
                    <span className="ks-display px-4 py-2 font-bold text-white text-base whitespace-nowrap"
                      style={{ background: locked ? '#8A8676' : openLand.color, border: '2px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)' }}>
                      {locked ? <><LockIcon size={15} className="inline-block align-[-2px] mr-1" />Premium</> : done ? 'Again!' : 'Play!'}
                    </span>
                  </Link>
                );
              })}
            </div>

            <button onClick={() => setOpenLand(null)}
              className="ks-stamp ks-stamp-paper mt-5 w-full">
              ← Back to the map
            </button>
          </div>
        </div>
        </OnTop>
      )}

      {/* ── Land complete celebration ── */}
      {celebrating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{ background: 'linear-gradient(180deg, #1B2142ee, #151A33ee)' }}>
          <div className="text-center bounce-in">
            <div className="flex items-end justify-center gap-2 mb-4">
              <PandaSprite size={145} expression="celebrating" className="float" />
              <KailiaSprite size={104} expression="celebrating" className="float" style={{ animationDelay: '0.2s' }} />
            </div>
            <div className="mb-2 star-burst">
              {celebrating.art
                ? <LiveArt src={celebrating.art} alt={celebrating.name} size={130} kind="land" />
                : celebrating.icon ? <Thing id={celebrating.icon} size={110} /> : <span className="text-6xl">{celebrating.emoji}</span>}
            </div>
            <h2 className="text-3xl font-extrabold text-white drop-shadow-lg mb-2">
              You lit up {celebrating.name}!
            </h2>
            <p className="text-purple-100 font-semibold mb-6">
              Noel is SO proud of you! A new part of the map is glowing…
            </p>
            <button onClick={() => closeCelebration(celebrating)}
              className="px-10 py-4 rounded-full text-xl font-extrabold text-purple-800 shadow-xl transition-transform hover:scale-105"
              style={{ background: 'linear-gradient(135deg, #FFD700, #FF8C00)' }}>
              Keep exploring!
            </button>
          </div>
        </div>
      )}

      {/* ── New companion reveal — a one-time surprise instead of a
          permanent row, so unlocking one actually feels like something. ── */}
      {newCompanion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{ background: 'linear-gradient(180deg, #1B2142ee, #151A33ee)' }}>
          <div className="text-center bounce-in">
            <div className="mb-3 star-burst">
              <LiveArt src={newCompanion.art} alt={newCompanion.name} size={170} kind="pet" />
            </div>
            <h2 className="text-3xl font-extrabold text-white drop-shadow-lg mb-2">
              {newCompanion.name} joined you!
            </h2>
            <p className="text-purple-100 font-semibold mb-6">
              A new companion woke up, cheering you on from now on!
            </p>
            <button onClick={() => { markCompanionCelebrated(newCompanion.name); setNewCompanion(null); }}
              className="px-10 py-4 rounded-full text-xl font-extrabold text-purple-800 shadow-xl transition-transform hover:scale-105"
              style={{ background: 'linear-gradient(135deg, #FFD700, #FF8C00)' }}>
              Yay!
            </button>
          </div>
        </div>
      )}
      {/* ── Feelings check-in after each land (components/FeelingsCheck) ── */}
      {feelingLand && <FeelingsCheck land={feelingLand} onDone={() => { try { sessionStorage.removeItem(JUMP_FEELINGS_KEY); } catch { /* fine */ } setFeelingLand(null); }} />}
      <BottomNav />
    </main>
  );
}
