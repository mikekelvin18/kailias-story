'use client';

// ── Game frame: the opening and the celebration every game shares ──
// <GameIntro> is the title card a child sees before playing. The game's
// name pops in letter by letter, Kailia runs in from the side and stops
// to say hi, Noel waves, the friend drops in, and Noel tells the story in
// a speech bubble. A big glowing Play button breathes until it is tapped.
//
// <GameFinish> is the party at the end of a level. Confetti falls, light
// rays turn behind the gang, Kailia jumps for joy with her drawn jump,
// the friend dances, and the starlight flies into a counter that counts up.
//
// Each game passes its own colors, words and extras (its level map, its
// potions, its cards...), so every game keeps its own look inside one
// shared, polished frame. Everything respects Reduce motion: the scene
// simply appears, still.

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { characterArt } from '@/components/characters/characters.config';
import PandaSprite from '@/components/characters/PandaSprite';
import RunnerSprite from '@/components/characters/RunnerSprite';
import KailiaSprite from '@/components/characters/KailiaSprite';
import LiveArt from '@/components/characters/LiveArt';
import StarIcon from '@/components/games/StarIcon';
import { seeded } from '@/components/friends/kit/Stage';
import { useReducedMotion } from '@/components/world/useReducedMotion';
import { petWidth } from '@/lib/companionTrails';
import { ReadAloudControls } from '@/components/NarrationPlayer';
import { hushOwn } from '@/lib/voice';

interface Pet { art: string; name: string }

interface Theme {
  /** page background (any CSS background) */
  bg: string;
  /** the game's main color: title glow, platform, Play button */
  accent: string;
  /** a second color for the Play button gradient */
  accent2?: string;
  /** text color of the Play button */
  ink?: string;
}

/** The warm gold used for every "next level" button. */
export const GOLD = { accent: '#FDE047', accent2: '#FBBF24', ink: '#3b2416' };

/** The game's name, each letter popping in on its own beat. */
function Title({ text, accent }: { text: string; accent: string }) {
  return (
    <h1 className="gf-title" aria-label={text} style={{ ['--gf-accent' as string]: accent } as CSSProperties}>
      {text.split(' ').map((word, w, words) => (
        <span key={w} className="inline-block whitespace-nowrap" aria-hidden="true">
          {[...word].map((ch, i) => {
            const n = words.slice(0, w).join('').length + i;
            return <span key={i} className="gf-letter" style={{ animationDelay: `${n * 0.02}s` }}>{ch}</span>;
          })}
          {w < words.length - 1 && <span className="gf-letter">&nbsp;</span>}
        </span>
      ))}
    </h1>
  );
}

/** Slow sparkles drifting up the whole screen, behind everything. */
// ── painted land backdrops ──
// Kelvin's full-screen land paintings (public/art/backdrops/) sit behind a
// game in place of the plain colour, softened so they never fight the game
// for a child's attention:
//   • 'story' (opening and end screens): a little soft and dimmed, with a
//     calm pool of shade in the middle where the words and buttons are
//   • 'play' (while the child is playing): blurred, greyed and darkened
//     into quiet shapes, and completely still, so only the game's own
//     targets glow and move
// "Calm mode" (grown-ups' Display settings) hides the painting altogether
// and leaves the plain colour (globals.css, .gf-backdrop).
// A game with no painting yet keeps its theme colour.
const BACKDROPS: Record<string, string> = {
  'fine-motor': '/art/backdrops/forest-falls.webp',
  'firefly-catch': '/art/backdrops/forest-falls.webp',
  'firefly-trails': '/art/backdrops/forest-path.webp',
  // Dragon's Treasure Cave (math)
  'snack-quest': '/art/backdrops/treasure-cave.webp',
  'dragon-bridge': '/art/backdrops/treasure-cave.webp',
  // Whispering Signposts (reading)
  'reading': '/art/backdrops/signpost-meadow.webp',
  'journey': '/art/backdrops/signpost-meadow.webp',
  'trail-walk': '/art/backdrops/signpost-meadow.webp',
  // Village of the Story Keepers (communication)
  'story-sparks': '/art/backdrops/story-village.webp',
  // Echo Caves (sensory)
  'sensory': '/art/backdrops/echo-caves.webp',
  'echo-song': '/art/backdrops/echo-caves.webp',
  // Owl's Tower (processing)
  'hidden-friends': '/art/backdrops/owl-tower.webp',
  'sky-mail': '/art/backdrops/owl-tower.webp',
  'moonlight-match': '/art/backdrops/owl-tower.webp',
  'potion-sort': '/art/backdrops/owl-tower.webp',
  // bonus realms (Kelvin's paintings, 2026-12-05)
  'cargo-count': '/art/backdrops/space-outpost.webp',
  'reef-explorer': '/art/backdrops/coral-reef.webp',
};
const BACKDROP_LOOK = {
  story: { filter: 'blur(1.5px) saturate(0.78) brightness(0.92)', veil: 'linear-gradient(180deg, rgba(8,12,34,0) 55%, rgba(8,12,34,0.62) 100%), radial-gradient(120% 62% at 50% 46%, rgba(8,12,34,0.66) 0%, rgba(8,12,34,0.5) 55%, rgba(8,12,34,0.26) 100%)' },
  play: { filter: 'blur(7px) saturate(0.5) brightness(0.72)', veil: 'rgba(6,10,28,0.5)' },
};
/** The parent needs `position: relative` and `isolation: isolate`. */
export function GameBackdrop({ mode = 'story' }: { mode?: 'story' | 'play' }) {
  const game = (usePathname() ?? '').match(/\/play\/([^/]+)/)?.[1];
  const src = game ? BACKDROPS[game] : undefined;
  if (!src) return null;
  const look = BACKDROP_LOOK[mode];
  return (
    <div aria-hidden="true" className="gf-backdrop absolute inset-0 pointer-events-none overflow-hidden" style={{ zIndex: -1 }}>
      {/* drawn a little larger than the screen so the blur has no pale edge */}
      <div className="absolute" style={{ inset: -16, backgroundImage: `url(${src})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: look.filter }} />
      <div className="absolute inset-0" style={{ background: look.veil }} />
    </div>
  );
}

function StarDust({ n = 22, seed = 5 }: { n?: number; seed?: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const s = 4 + seeded(i, seed) * 7;
        return (
          <span key={i} className="gf-dust absolute rounded-full" style={{
            left: `${seeded(i, seed + 1) * 100}%`, top: `${20 + seeded(i, seed + 2) * 85}%`, width: s, height: s,
            animationDuration: `${7 + seeded(i, seed + 3) * 8}s`, animationDelay: `${-seeded(i, seed + 4) * 14}s`,
          }} />
        );
      })}
    </div>
  );
}

/** Kailia, Noel and the friend standing together on a glowing little stage. */
function Gang({ pet, accent, party, kailiaH = 132 }: { pet: Pet; accent: string; party?: boolean; kailiaH?: number }) {
  const reduced = useReducedMotion();
  // Kailia runs in from the left (side view), then turns to face us like
  // Noel and the friend (Kelvin 2026-11-28: "a forward facing Kailia so it's
  // not awkward that Noel and the pet are facing forward and she is sideways").
  // Facing front she is the rigged portrait: she breathes, blinks, sways her
  // hair and, at a party, keeps hopping.
  // nothing until mounted, so the turn never plays before the run-in
  const [kailia, setKailia] = useState<'run' | 'front' | null>(null);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- the entrance starts once the screen is on */
    if (reduced) { setArrived(true); setKailia('front'); return; }
    setKailia('run');
    /* eslint-enable react-hooks/set-state-in-effect */
    const raf = requestAnimationFrame(() => setArrived(true));
    const t = setTimeout(() => setKailia('front'), 950);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); };
  }, [reduced]);

  const kw = Math.round(kailiaH * 0.82);
  const petH = Math.round(kailiaH * 0.56);
  // the front portrait's box is 1.3× its width tall; she stands a little
  // shorter than Noel, who is a giant panda
  const frontSize = Math.round((kailiaH * 1.04) / 1.3);
  return (
    <div className="gf-cast relative mx-auto" style={{ width: 340, maxWidth: '100%', height: kailiaH + 34, marginTop: 26 /* room for Noel's happy hop under the title */ }}>
      {/* the glowing stage they stand on */}
      <span aria-hidden="true" className="gf-stage absolute left-1/2 rounded-[50%]" style={{
        bottom: 0, width: 300, height: 46, marginLeft: -150,
        background: `radial-gradient(closest-side, ${accent}AA, ${accent}33 70%, transparent)`,
      }} />
      <div className="absolute flex items-end justify-center gap-1" style={{ left: 0, right: 0, bottom: 18 }}>
        <span className={reduced ? '' : 'gf-enter-right'} style={{ animationDelay: '0.15s' }}>
          {/* at a party Noel keeps jumping for joy (round 13: he stood still) */}
          <span className={party && !reduced ? 'gf-party-bounce inline-block' : 'inline-block'} style={{ animationDelay: '1.1s', transformOrigin: '50% 100%' }}>
            {party
              // Noel cheers with both paws up (Kelvin's pose, in his own scarf)
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={characterArt('noel', 'cheer')} alt="Noel" data-party-pose="noel" className="character-art-shadow block"
                  style={{ height: Math.round(kailiaH * 0.92), width: 'auto' }} />
              : <PandaSprite size={Math.round(kailiaH * 0.84)} expression="excited" />}
          </span>
        </span>
        <span style={{
          display: 'inline-block', transform: arrived ? 'translateX(0)' : 'translateX(-70vw)',
          transition: reduced ? 'none' : 'transform 0.95s cubic-bezier(.25,.75,.3,1)',
        }}>
          {kailia === null
            ? <span className="inline-block" style={{ width: kw, height: kailiaH }} />
            : kailia === 'run'
            ? <RunnerSprite character="kailia" action="run" width={kw} height={kailiaH} fps={11} />
            : (
              <span className={reduced ? 'inline-block' : 'gf-turn inline-block'} style={{ transformOrigin: '50% 100%' }}>
                <span className={party && !reduced ? 'gf-party-bounce inline-block' : 'inline-block'} style={{ animationDelay: '0.45s', transformOrigin: '50% 100%' }}>
                  {/* at a party she jumps for joy in Kelvin's jump pose (2026-12-04) */}
                  {party
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={characterArt('kailia', 'cheer')} alt="Kailia" data-party-pose="kailia" className="character-art-shadow block"
                        style={{ height: Math.round(kailiaH * 1.06), width: 'auto' }} />
                    : <KailiaSprite size={frontSize} expression="happy" />}
                </span>
              </span>
            )}
        </span>
        <span className={reduced ? '' : party ? 'fg-dance inline-block' : 'gf-drop-in inline-block'}
          style={{ animationDelay: party ? '0.15s' : '0.45s', transformOrigin: '50% 100%' }}>
          <LiveArt src={pet.art} alt={pet.name} size={petWidth(pet.art, petH)} kind="pet" />
        </span>
      </div>
    </div>
  );
}

/** The big round Play button: it breathes, shines, and squishes when pressed. */
/** A drawn "go" arrow for buttons (a ▶ character turns into a blue emoji
    box on iPhones, so buttons never use it). */
export function GoArrow({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true"
      style={{ display: 'inline-block', verticalAlign: '-0.12em', marginLeft: '0.3em' }}>
      <path d="M6 3.6 Q4.6 2.8 4.6 4.4 V15.6 Q4.6 17.2 6 16.4 L15.6 11.1 Q16.9 10 15.6 8.9 Z" fill="currentColor" />
    </svg>
  );
}

export function PlayButton({ onClick, children, theme, href }: { onClick?: () => void; children: ReactNode; theme: Omit<Theme, 'bg'>; href?: string }) {
  const style: CSSProperties = {
    background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent2 ?? theme.accent})`,
    color: theme.ink ?? '#FFFFFF',
    // white words on a light gradient get a dark brown edge so they read
    // (well over 3:1 against the button's lightest part; contrast check)
    ...(theme.ink ? {} : { textShadow: '0 2px 0 rgba(59,36,22,0.75), 0 0 3px rgba(59,36,22,0.85), 0 0 10px rgba(0,0,0,0.3)' }),
    ['--gf-accent' as string]: theme.accent,
  } as CSSProperties;
  const inner = <><span className="gf-shine" aria-hidden="true" /><span className="relative whitespace-nowrap">{children}</span></>;
  return href
    ? <Link href={href} className="gf-cta" style={style}>{inner}</Link>
    : <button type="button" onClick={onClick} className="gf-cta" style={style}>{inner}</button>;
}

/** The start button under a game's opening card. Every game intro uses this
    one component so they all behave the same: it sits in the normal page flow
    below the level picker (never floating over it), with 20px above it and
    the phone's safe area below it. Tapping it stops Noel reading the story
    card right away (the game's own first line, said after, still plays). */
export function IntroStart({ onStart, theme, children }: { onStart: () => void; theme: Omit<Theme, 'bg'>; children: ReactNode }) {
  return (
    <div className="gf-cta-dock" data-intro-start="">
      <div className="gf-rise-in" style={{ animationDelay: '0.16s' }}><PlayButton onClick={() => { hushOwn('read-aloud'); onStart(); }} theme={theme}>{children}</PlayButton></div>
    </div>
  );
}

interface IntroProps {
  title: string;
  theme: Theme;
  pet: Pet;
  /** what Noel says: the story of this game, a few short sentences */
  story: ReactNode;
  /** the game's own things to show off (its pieces, a picker...) */
  extras?: ReactNode;
  /** usually <LevelPath .../> */
  levels?: ReactNode;
  /** the Play button; leave both out when the extras hold the choices (pick a hero, pick a mailbag) */
  startLabel?: ReactNode;
  onStart?: () => void;
  /** anything under the button: a back link, the grown-ups' note */
  footer?: ReactNode;
  backHref?: string;
  /** Noel reads the story aloud by himself; turn off for a game that speaks or listens on its own */
  readAloud?: boolean;
}

export function GameIntro({ title, theme, pet, story, extras, levels, startLabel, onStart, footer, backHref = '/play', readAloud = true }: IntroProps) {
  return (
    <main data-testid="game-intro" data-game-intro="" className="gf-screen" style={{ background: theme.bg }}>
      <GameBackdrop />
      <StarDust />
      {/* On a phone one column; on a computer (round 10 QA: "a narrow phone
          column with empty sides") two: the story on the left, the level map
          and Start on the right, so the screen is used like a game's. */}
      <div data-intro-col className="relative max-w-sm lg:max-w-5xl w-full mx-auto px-4 lg:px-8 pt-3 pb-8 text-center">
        {/* "← Map" on the left; the sound button docks in the slot on the right
            (components/GameMusic.tsx), inside this screen so nothing covers it */}
        <div className="flex items-center justify-between">
          <Link href={backHref} className="gf-back">← Map</Link>
          <span data-sound-slot="" className="inline-flex items-center" />
        </div>
        <Title text={title} accent={theme.accent} />
        <div className="lg:grid lg:grid-cols-2 lg:gap-10 lg:items-start lg:mt-2">
          <div className="min-w-0">
            <Gang pet={pet} accent={theme.accent} />
            <div className="gf-bubble mt-3 text-left" style={{ animationDelay: '0.1s' }} {...(readAloud ? { 'data-read-aloud': '' } : {})}>
              <span className="gf-bubble-tail" aria-hidden="true" />
              <div className="text-gray-900 text-[17px] lg:text-xl font-bold leading-snug space-y-2">{story}</div>
            </div>
            {/* play/pause, replay and speed for Noel reading the story above */}
            {readAloud && <div className="gf-rise-in mt-3" style={{ animationDelay: '0.11s' }}><ReadAloudControls tone="dark" /></div>}
            {extras && <div className="gf-rise-in mt-4" style={{ animationDelay: '0.12s' }}>{extras}</div>}
          </div>
          <div className="min-w-0 lg:max-w-md lg:mx-auto lg:w-full">
            {levels && <div className="gf-rise-in mt-4" style={{ animationDelay: '0.14s' }}>{levels}</div>}
            {onStart && <IntroStart onStart={onStart} theme={theme}>{startLabel}</IntroStart>}
            {footer && <div className="mt-4">{footer}</div>}
          </div>
        </div>
      </div>
    </main>
  );
}

/** Confetti falling over the whole screen: paper bits, stars and ribbons. */
function Confetti({ n = 60, colors, only, big }: { n?: number; colors: string[]; only?: number; big?: boolean }) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true" style={{ zIndex: 1 }}>
      {Array.from({ length: n }, (_, i) => {
        const kind = only ?? i % 4;
        const s = (big ? 14 : 8) + seeded(i, big ? 48 : 41) * 9;
        const c = colors[i % colors.length];
        return (
          <span key={i} className="gf-confetti absolute" style={{
            left: `${seeded(i, 42) * 100}%`, top: '-6%',
            animationDuration: `${3.2 + seeded(i, 43) * 2.6}s`, animationDelay: `${seeded(i, 44) * 2.4 - (i > n / 2 ? 2.5 : 0)}s`,
            ['--sway' as string]: `${(seeded(i, 45) - 0.5) * 140}px`,
            ['--spin' as string]: `${(seeded(i, 46) > 0.5 ? 1 : -1) * (360 + seeded(i, 47) * 720)}deg`,
          } as CSSProperties}>
            {kind === 0 && <span className="block gf-flutter" style={{ width: s, height: s * 0.55, background: c, borderRadius: 2 }} />}
            {kind === 1 && <span className="block rounded-full" style={{ width: s * 0.7, height: s * 0.7, background: c }} />}
            {kind === 2 && (
              <svg viewBox="0 0 24 24" width={s * 1.3} height={s * 1.3} className="block">
                <path d="M12 1.8l2.9 6.6 7.2.7-5.4 4.8 1.6 7.1L12 17.3 5.7 21l1.6-7.1L1.9 9.1l7.2-.7z" fill={c} stroke="#FFFFFF" strokeWidth="1.4" strokeLinejoin="round" />
              </svg>
            )}
            {kind === 3 && <span className="block gf-flutter" style={{ width: s * 0.35, height: s * 1.6, background: c, borderRadius: 4 }} />}
          </span>
        );
      })}
    </div>
  );
}

// Round 13 (animation review: "every celebration is the same sparse
// template"): three kinds of party, picked from the game and level so the
// next level throws a different one. Each is fuller than the old confetti.
type PartyKind = 'confetti' | 'stars' | 'balloons';
function partyKind(title: string, game: string): PartyKind {
  const key = `${game}|${title}`;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return (['confetti', 'stars', 'balloons'] as const)[Math.abs(h) % 3];
}
function Party({ kind, colors }: { kind: PartyKind; colors: string[] }) {
  return (
    <div data-party={kind} className="contents">
      <Confetti n={kind === 'confetti' ? 96 : 54} colors={colors} only={kind === 'stars' ? 2 : undefined} />
      {kind === 'balloons' && <Balloons colors={colors} />}
      {kind === 'stars' && <Confetti n={30} colors={['#FDE047', '#FFFFFF', '#FDE68A']} only={2} big />}
    </div>
  );
}
/** Balloons float up past the party, swaying on their strings. */
function Balloons({ colors }: { colors: string[] }) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true" style={{ zIndex: 1 }}>
      {Array.from({ length: 14 }, (_, i) => {
        const s = 34 + seeded(i, 71) * 26;
        const c = colors[i % colors.length] === '#FFFFFF' ? '#C4B5FD' : colors[i % colors.length];
        return (
          <span key={i} className="gf-balloon absolute" style={{
            left: `${4 + seeded(i, 72) * 92}%`, bottom: -s * 2,
            animationDuration: `${5 + seeded(i, 73) * 3}s`, animationDelay: `${seeded(i, 74) * 3 - 0.6}s`,
            ['--sway' as string]: `${(seeded(i, 75) - 0.5) * 80}px`,
          } as CSSProperties}>
            <svg viewBox="0 0 40 64" width={s} height={s * 1.6} className="block">
              <path d="M20 46 Q16 54 22 58 Q26 61 20 64" stroke="#3b2416" strokeWidth="1.3" fill="none" />
              <ellipse cx="20" cy="22" rx="17" ry="21" fill={c} stroke="#3b2416" strokeWidth="2" />
              <path d="M17 43 L23 43 L20 47 Z" fill={c} stroke="#3b2416" strokeWidth="1.5" strokeLinejoin="round" />
              <ellipse cx="13" cy="14" rx="4" ry="6" fill="#FFFFFF" opacity="0.55" />
            </svg>
          </span>
        );
      })}
    </div>
  );
}

/** A number that counts up to `to` over `ms`, starting from `from` × to, after `delay` ms. */
function useCountUp(to: number, ms: number, from = 0, delay = 0) {
  const start = Math.max(1, Math.round(to * from));
  const [n, setN] = useState(ms > 0 ? Math.min(to, start) : to);
  useEffect(() => {
    if (ms <= 0) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms));
      setN(Math.round(start + (to - start) * (1 - (1 - k) * (1 - k))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, start, delay]);
  return ms > 0 ? n : to;
}

/** Starlight earned: little stars fly in and the number counts up with a pop. */
function StarCounter({ earned, accent }: { earned: number; accent: string }) {
  const reduced = useReducedMotion();
  // The real number shows from the first frame (a quick look or a
  // screenshot never catches "+0"); the counter pops when the flying stars land.
  const [pops, setPops] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const t = setTimeout(() => setPops(p => p + 1), 1000);
    return () => clearTimeout(t);
  }, [earned, reduced]);
  // Round 13: the number counts up while the stars fly in (from a little
  // under half, so a quick look never catches "+0"), landing on the total
  // as the counter pops
  const shown = useCountUp(earned, reduced ? 0 : 900, 0.4, 250);
  return (
    <div className="relative inline-flex items-center justify-center mt-2" style={{ height: 64 }}>
      {!reduced && Array.from({ length: 6 }, (_, i) => (
        <span key={i} className="gf-fly-star absolute" style={{
          animationDelay: `${0.15 + i * 0.1}s`,
          ['--from-x' as string]: `${(seeded(i, 61) - 0.5) * 260}px`, ['--from-y' as string]: `${-110 - seeded(i, 62) * 80}px`,
        } as CSSProperties}>
          <StarIcon size={26} />
        </span>
      ))}
      <span key={pops} className="gf-counter" data-star-count={shown} style={{ ['--gf-accent' as string]: accent } as CSSProperties}>
        <StarIcon size={30} /> <span className="tabular-nums">+{shown}</span> <span className="text-base font-extrabold opacity-80">starlight</span>
      </span>
    </div>
  );
}

interface FinishProps {
  /** big ribbon words, e.g. "Level 3 complete!" */
  title: string;
  theme: Theme;
  pet: Pet;
  /** one or two short happy lines */
  message?: ReactNode;
  earned?: number;
  /** the game's own trophy (its potions, its gems...), shown above the gang */
  trophy?: ReactNode;
  /** buttons: usually next level + back to the map */
  actions: ReactNode;
}

export function GameFinish({ title, theme, pet, message, earned, trophy, actions }: FinishProps) {
  const reduced = useReducedMotion();
  const path = usePathname() ?? '';
  return (
    <main data-testid="game-finish" data-game-finish="" className="gf-screen flex items-center" style={{ background: theme.bg }}>
      <GameBackdrop />
      {!reduced && <Party kind={partyKind(title, path)} colors={['#FDE047', '#F472B6', '#60A5FA', '#4ADE80', '#FFFFFF', '#FB923C', theme.accent]} />}
      <div className="relative max-w-sm w-full mx-auto px-4 py-8 text-center" style={{ zIndex: 2 }}>
        {/* Low visual (grown-ups' setting): one still gold star in place of the confetti */}
        <span aria-hidden="true" className="gf-still-star mx-auto mb-2"><StarIcon size={64} /></span>
        <div className="relative">
          <span aria-hidden="true" className="gf-rays absolute left-1/2 top-1/2" />
          <div className="gf-ribbon relative" style={{ ['--gf-accent' as string]: theme.accent } as CSSProperties}>
            <span className="relative">{title}</span>
          </div>
          {trophy && <div className="gf-drop-in relative mt-3 inline-block" style={{ animationDelay: '0.3s' }}>{trophy}</div>}
          <div className="relative mt-2"><Gang pet={pet} accent={theme.accent} party kailiaH={140} /></div>
        </div>
        {/* a soft dark card under the words: the confetti falls behind it, never across the letters */}
        {message && <div className="gf-rise-in mt-3 text-white font-bold text-lg leading-snug drop-shadow rounded-2xl px-4 py-3" style={{ animationDelay: '0.6s', background: 'rgba(15,10,40,0.7)' }}>{message}</div>}
        {earned != null && earned > 0 && <StarCounter earned={earned} accent={theme.accent} />}
        <div className="gf-rise-in mt-5 flex gap-3 justify-center flex-wrap" style={{ animationDelay: '1.1s' }}>{actions}</div>
      </div>
    </main>
  );
}

/** A quieter second button (e.g. "Back to the map") that matches the frame. */
export function SoftButton({ href, onClick, children }: { href?: string; onClick?: () => void; children: ReactNode }) {
  const inner = <span className="whitespace-nowrap">{children}</span>;
  return href
    ? <Link href={href} className="gf-soft">{inner}</Link>
    : <button type="button" onClick={onClick} className="gf-soft">{inner}</button>;
}
