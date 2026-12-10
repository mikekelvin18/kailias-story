'use client';

// ── Three looks for the very first screen (Kelvin 2026-12-10: "like a
// million-dollar app the moment it opens"). Preview-only until he picks:
// the front page shows one when opened with ?open=a|b|c. All three keep the
// brand ("Lantern & Paper"), real painted art (no emojis), calm motion, and
// land on the same front page with Kailia and Noel on the grass.
//   A  Lantern Gate     the painting itself is the start screen
//   B  Light-Up         a lantern glow opens the scene; Kailia walks in, Noel hops in
//   C  Storybook Cover  a paper book cover that swings open on tap

import { useEffect, useState } from 'react';
import KailiaSprite from '@/components/characters/KailiaSprite';
import PandaSprite from '@/components/characters/PandaSprite';
import OverworldSprite from '@/components/characters/OverworldSprite';
import { FRONT_SCENES, sceneY, type SkyPhase } from '@/lib/frontScene';

export type OpeningLook = 'a' | 'b' | 'c';

function phaseNow(): SkyPhase {
  const forced = new URLSearchParams(window.location.search).get('sky');
  if (forced === 'day' || forced === 'night') return forced;
  const h = new Date().getHours();
  return h >= 6 && h < 18 ? 'day' : 'night';
}

function useScreen() {
  const [s, setS] = useState({ vw: 390, vh: 844 });
  useEffect(() => {
    const m = () => setS({ vw: window.innerWidth, vh: window.innerHeight });
    m();
    window.addEventListener('resize', m);
    return () => window.removeEventListener('resize', m);
  }, []);
  return s;
}

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    try { setR(window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reducedMotion === 'true'); } catch { /* fine */ }
  }, []);
  return r;
}

/** The bubbly one-line name, letters bouncing in. */
function Title({ size, delay = 0 }: { size: string; delay?: number }) {
  return (
    <h1 className="ks-bubbly" style={{ fontSize: size }} aria-label="Kailia's Story">
      {Array.from('Kailia’s Story').map((ch, i) => (
        <span key={i} aria-hidden="true" className={ch === ' ' ? '' : 'gf-letter'}
          style={{ animationDelay: `${delay + 0.05 * i}s` }}>{ch === ' ' ? ' ' : ch}</span>
      ))}
    </h1>
  );
}

/** A few slow glowing fireflies (code glow dots, like the approved GlowBug light). */
function Fireflies({ count = 7 }: { count?: number }) {
  const spots = [[12, 30], [82, 22], [70, 48], [20, 58], [88, 64], [45, 18], [35, 70], [60, 36]];
  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
      {spots.slice(0, count).map(([x, y], i) => (
        <span key={i} className="op-firefly" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.9}s`, animationDuration: `${7 + (i % 3) * 2}s` }} />
      ))}
    </div>
  );
}

/** Kailia and Noel standing together with a ground shadow. */
function Cast({ h }: { h: number }) {
  return (
    <div className="relative flex items-end justify-center gap-1" data-cast-row="">
      <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 pointer-events-none"
        style={{ bottom: -h * 0.05, width: '100%', height: h * 0.16, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(10,20,10,0.45), rgba(10,20,10,0))' }} />
      <KailiaSprite size={Math.round(h * 0.9)} expression="happy" />
      <PandaSprite size={Math.round(h)} expression="happy" />
    </div>
  );
}

function StartStamp({ label, delay = 0, hand = true, handRight = -46 }: { label: string; delay?: number; hand?: boolean; handRight?: number }) {
  return (
    <div className="relative op-rise" style={{ animationDelay: `${delay}s` }}>
      <span aria-hidden="true" className="op-halo" />
      <button type="button" autoFocus className="ks-stamp relative" style={{ minWidth: 240, fontSize: 25 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
        {label}
      </button>
      {hand && (
        <span aria-hidden="true" className="pointer-events-none absolute" style={{ right: handRight, bottom: -52 }}>
          <span className="kp-taphint-tap block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pointer/hand.webp" alt="" width={84} height={84} draggable={false} style={{ filter: 'drop-shadow(0 6px 8px rgba(10,5,30,0.45))' }} />
          </span>
        </span>
      )}
    </div>
  );
}

/** The painting, exactly as the front page shows it. */
function Painting({ phase, veil = true }: { phase: SkyPhase; veil?: boolean }) {
  const s = FRONT_SCENES[phase];
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={s.painting} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: `50% ${s.posY * 100}%` }} />
      {veil && <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(21,26,51,0.55) 0%, rgba(21,26,51,0) 30%, rgba(21,26,51,0) 62%, rgba(21,26,51,0.5) 100%)' }} />}
    </>
  );
}

// ── A: the painting is the start screen ──
function LanternGate({ phase }: { phase: SkyPhase }) {
  const { vw, vh } = useScreen();
  const s = FRONT_SCENES[phase];
  const sideways = vw > vh;
  const feet = Math.round(sceneY(s.ground, vw, vh, s));
  const castH = Math.round(Math.min(vh * (sideways ? 0.3 : 0.17), 190));
  return (
    <div className="absolute inset-0">
      <Painting phase={phase} />
      <Fireflies />
      <div className="absolute inset-x-0 flex justify-center px-3" style={{ top: sideways ? 14 : Math.max(36, vh * 0.07) }}>
        <Title size={sideways ? 'clamp(36px, 7vw, 64px)' : 'clamp(42px, 12.4vw, 76px)'} />
      </div>
      <div className="absolute inset-x-0 flex justify-center" style={{ top: Math.min(feet, vh - 130) - castH }}>
        <Cast h={castH} />
      </div>
      <div className="absolute inset-x-0 flex justify-center" style={{ bottom: `calc(${sideways ? 22 : Math.max(48, vh * 0.09)}px + env(safe-area-inset-bottom))` }}>
        <StartStamp label="Tap to start" />
      </div>
    </div>
  );
}

// ── B: a lantern glow opens the scene, Kailia walks in, Noel hops in ──
function LightUp({ phase }: { phase: SkyPhase }) {
  const { vw, vh } = useScreen();
  const still = useReducedMotion();
  const s = FRONT_SCENES[phase];
  const sideways = vw > vh;
  const feet = Math.round(sceneY(s.ground, vw, vh, s));
  const castH = Math.round(Math.min(vh * (sideways ? 0.3 : 0.17), 190));
  // Kailia walks in from the left, then turns to face us
  const [walking, setWalking] = useState(!still);
  useEffect(() => {
    if (still) return;
    const t = setTimeout(() => setWalking(false), 3000);
    return () => clearTimeout(t);
  }, [still]);
  const kSize = Math.round(castH * 0.86);
  return (
    <div className="absolute inset-0" style={{ background: 'var(--ks-night)' }}>
      <div className={`absolute inset-0 ${still ? '' : 'op-reveal'}`}>
        <Painting phase={phase} />
        <Fireflies />
      </div>
      {/* the lantern spark the light grows out of */}
      {!still && <span aria-hidden="true" className="op-spark" />}
      <div className="absolute inset-x-0 flex justify-center px-3" style={{ top: sideways ? 14 : Math.max(36, vh * 0.07) }}>
        <div className={still ? '' : 'op-fade'} style={{ animationDelay: '1.1s' }}>
          <Title size={sideways ? 'clamp(36px, 7vw, 64px)' : 'clamp(42px, 12.4vw, 76px)'} delay={still ? 0 : 1.1} />
        </div>
      </div>
      <div className="absolute inset-x-0 flex justify-center" style={{ top: Math.min(feet, vh - 130) - castH }}>
        <div className="relative flex items-end justify-center gap-2" style={{ height: castH }}>
          <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 pointer-events-none op-fade"
            style={{ bottom: -castH * 0.05, width: '110%', height: castH * 0.16, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(10,20,10,0.45), rgba(10,20,10,0))', animationDelay: still ? '0s' : '2.6s' }} />
          <div className={still ? '' : 'op-walk-in'} style={{ ['--walk-from' as string]: `${-vw * 0.6}px` }}>
            <OverworldSprite character="kailia" facing={walking ? 'right' : 'front'} walking={walking} size={kSize} />
          </div>
          <div className={still ? '' : 'op-hop-in'}>
            <PandaSprite size={castH} expression="happy" />
          </div>
        </div>
      </div>
      <div className="absolute inset-x-0 flex justify-center" style={{ bottom: `calc(${sideways ? 22 : Math.max(48, vh * 0.09)}px + env(safe-area-inset-bottom))` }}>
        <StartStamp label="Let's go!" delay={still ? 0 : 3.2} />
      </div>
    </div>
  );
}

// ── C: a storybook cover that swings open ──
function StorybookCover({ phase, opening }: { phase: SkyPhase; opening: boolean }) {
  const { vw, vh } = useScreen();
  const sideways = vw > vh;
  const castH = Math.round(Math.min(vh * (sideways ? 0.22 : 0.17), 180));
  return (
    <div className="absolute inset-0" style={{ background: opening ? 'rgba(21,26,51,0)' : 'var(--ks-night)', transition: 'background .8s ease', perspective: 1600 }}>
      <Fireflies count={5} />
      <div className="absolute op-cover" data-opening={opening ? '' : undefined}
        style={{ inset: sideways ? '10px 18% 10px 18%' : '18px 14px calc(18px + env(safe-area-inset-bottom)) 14px',
          background: 'var(--ks-paper)', border: '3px solid var(--ks-ink)', borderRadius: '10px 26px 26px 10px', boxShadow: '0 10px 0 var(--ks-ink), 0 24px 60px rgba(0,0,0,0.5)' }}>
        {/* the spine */}
        <span aria-hidden="true" className="absolute top-0 bottom-0 left-0" style={{ width: 18, background: 'linear-gradient(90deg, #2E5B45, #3E7459 60%, #2E5B45)', borderRight: '2.5px solid var(--ks-ink)', borderRadius: '7px 0 0 7px' }} />
        <div className="absolute flex flex-col items-center" style={{ inset: sideways ? '8px 14px 10px 30px' : '18px 14px 18px 30px' }}>
          <Title size={sideways ? 'clamp(30px, 5vw, 52px)' : 'clamp(36px, 10.5vw, 64px)'} />
          {/* the cover picture, a window onto the painted forest */}
          <div className="relative mt-3 w-full flex-1 overflow-hidden" style={{ border: '2.5px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf)', minHeight: 120 }}>
            <Painting phase={phase} veil={false} />
            <div className="absolute inset-x-0 flex justify-center" style={{ bottom: sideways ? '7%' : '9%' }}><Cast h={castH} /></div>
          </div>
          <p className="ks-text mt-2 text-[15px] font-semibold text-center" style={{ color: 'var(--ks-ink-2)', textWrap: 'balance' }}>A magical adventure that grows with your child</p>
          <div className="mt-3 mb-1"><StartStamp label="Open the book" hand={!sideways} handRight={-18} /></div>
        </div>
      </div>
    </div>
  );
}

export default function Opening({ look, closing }: { look: OpeningLook; closing: boolean }) {
  const [phase, setPhase] = useState<SkyPhase | null>(null);
  useEffect(() => { const t = setTimeout(() => setPhase(phaseNow()), 0); return () => clearTimeout(t); }, []);
  if (!phase) return <div className="absolute inset-0" style={{ background: 'var(--ks-night)' }} />;
  return (
    <div className="absolute inset-0 overflow-hidden" data-opening-look={look}>
      {look === 'a' && <LanternGate phase={phase} />}
      {look === 'b' && <LightUp phase={phase} />}
      {look === 'c' && <StorybookCover phase={phase} opening={closing} />}
    </div>
  );
}
