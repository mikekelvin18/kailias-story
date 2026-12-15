'use client';

// ── The Lantern Gate: the very first screen of the app (Kelvin 2026-12-10) ──
// "Lantern Gate with subtle glow": the painted forest is fully lit from the
// first frame (no dark start, no fade from black). The painted lanterns get a
// small warm halo that breathes, a few fireflies drift, Kailia (left) and
// Noel (right) fade in on the grass within the first second with a soft warm
// light behind them, and one big "Tap to start" button gently pulses. On the
// tap the lanterns brighten for a moment and the front page's tagline card
// slides up (app/page.tsx), with Kailia and Noel standing in the same spot.
//
// The painting and lantern glows are placed with CSS only (html[data-sky]
// set in <head> by SCENE_BOOT_SCRIPT), so the server-rendered first frame is
// already the bright scene. Checks: tests/look/lantern-gate.spec.ts.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import KailiaSprite from '@/components/characters/KailiaSprite';
import PandaSprite from '@/components/characters/PandaSprite';
import { LANTERNS, castLayout } from '@/lib/frontScene';

/** The day or night painting, full screen, chosen by html[data-sky] (CSS). */
export function ScenePainting() {
  return <div aria-hidden="true" className="ks-scene-painting absolute inset-0" />;
}

/** A warm halo on every painted lantern plus a few drifting fireflies.
 *  `boost` brightens the halos for a moment (the tap). */
export function SceneLights({ boost = false }: { boost?: boolean }) {
  return (
    <div aria-hidden="true" className="ks-scene-lights absolute inset-0 pointer-events-none overflow-hidden" data-boost={boost ? '' : undefined}>
      {LANTERNS.map((l, i) => (
        <span key={i} className="ks-lantern-glow" data-lantern-glow=""
          style={{ ['--fx' as string]: l.x, ['--fy' as string]: l.y, ['--fr' as string]: l.r, animationDelay: `${i * 0.15}s` }} />
      ))}
      {FIREFLIES.map(([x, y, d, t], i) => (
        <span key={`f${i}`} className="ks-firefly" data-firefly=""
          style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${d}s`, animationDuration: `${t}s` }} />
      ))}
    </div>
  );
}

// x %, y %, delay s, drift s (4 to 6 s each, Kelvin's spec): spread over the
// scene, mostly in the air and along the path, never on the button
const FIREFLIES: ReadonlyArray<[number, number, number, number]> = [
  [12, 34, 0, 5.2], [84, 28, 0.6, 4.6], [70, 52, 1.2, 5.8], [22, 60, 0.3, 4.4], [90, 66, 1.8, 5.0],
  [46, 22, 0.9, 6.0], [34, 74, 2.1, 4.8], [60, 40, 1.5, 5.4], [8, 48, 2.6, 4.2],
];

/** Kailia and Noel side by side on the grass, each with a warm light behind. */
export function GateCast({ scale }: { scale: number }) {
  return (
    <div className="ks-cast-bob relative flex items-end justify-center gap-2" data-gate-cast="" style={{ minHeight: Math.round(130 * scale) }}>
      <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 pointer-events-none"
        style={{ bottom: -Math.round(6 * scale), width: '96%', height: Math.round(18 * scale), borderRadius: '50%',
          background: 'radial-gradient(closest-side, rgba(10,20,10,0.42), rgba(10,20,10,0))' }} />
      <div className="ks-cast-glow relative">
        <KailiaSprite size={Math.round(104 * scale)} expression="happy" />
      </div>
      <div className="ks-cast-glow relative" style={{ animationDelay: '0.08s' }}>
        <PandaSprite size={Math.round(114 * scale)} expression="happy" />
      </div>
    </div>
  );
}

export default function LanternGate({ closing, onStart, onLeave }: { closing: boolean; onStart: () => void; onLeave: () => void }) {
  // Kailia and Noel need the screen size to stand on the painted grass; they
  // fade in as soon as it is known (well inside the first second)
  const [cast, setCast] = useState<ReturnType<typeof castLayout> | null>(null);
  useEffect(() => {
    const m = () => setCast(castLayout(window.innerWidth, window.innerHeight));
    m();
    window.addEventListener('resize', m);
    return () => window.removeEventListener('resize', m);
  }, []);
  const sideways = cast ? cast.compact : false;
  // drawn by the server for a bright first frame; it becomes the "Tap to
  // start" dialog once the page is live (a tap before that can't be heard)
  const live = cast !== null;

  return (
    <div role={live ? 'dialog' : undefined} aria-label={live ? 'Tap to start' : undefined} onClick={onStart} data-lantern-gate="" data-live={live ? '' : undefined} data-closing={closing ? '' : undefined}
      className="ks-gate fixed inset-0 z-[90] cursor-pointer select-none text-center overflow-hidden">
      <ScenePainting />
      <SceneLights boost={closing} />

      {/* the name, exactly where the front page has it */}
      <div className="ks-gate-fade ks-front-title-wrap relative z-10 mx-auto w-full max-w-xl px-4 pt-12 sm:pt-16 pointer-events-none">
        <h1 className="ks-bubbly ks-front-title" style={{ fontSize: 'clamp(42px, 12.4vw, 76px)' }} aria-label="Kailia's Story">
          {Array.from('Kailia’s Story').map((ch, i) => (
            <span key={i} aria-hidden="true">{ch === ' ' ? ' ' : ch}</span>
          ))}
        </h1>
      </div>

      {/* Kailia on the left, Noel on the right, feet on the painted grass */}
      {cast && (
        <div className="absolute inset-x-0 top-0 flex justify-center pointer-events-none" style={{ height: cast.feet, zIndex: 5 }}>
          <div className="self-end" data-ground-feet={cast.feet}>
            {/* same room above them as the front page's "Tap to say hi!" bubble */}
            <GateCast scale={cast.scale} />
          </div>
        </div>
      )}

      {/* the one action: a big lantern button that gently breathes */}
      <div className="ks-gate-fade absolute inset-x-0 flex justify-center z-10"
        style={{ bottom: `calc(${sideways ? 56 : 76}px + env(safe-area-inset-bottom))` }}>
        <div className="relative">
          <button type="button" autoFocus data-gate-start=""
            onClick={e => { e.stopPropagation(); onStart(); }}
            className="ks-stamp ks-gate-button relative" style={{ minWidth: 264, minHeight: sideways ? 62 : 70, fontSize: 27 }}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
            Tap to start
          </button>
          {/* Kelvin's own pointing hand */}
          <span aria-hidden="true" className="pointer-events-none absolute" style={{ right: -40, bottom: -46 }}>
            <span className="kp-taphint-tap block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/pointer/hand.webp" alt="" width={78} height={78} draggable={false} style={{ filter: 'drop-shadow(0 6px 8px rgba(10,5,30,0.45))' }} />
            </span>
          </span>
        </div>
      </div>

      {/* footer at the very bottom */}
      <div className="ks-gate-fade absolute inset-x-0 flex justify-center z-10" style={{ bottom: `calc(${sideways ? 6 : 14}px + env(safe-area-inset-bottom))` }}>
        <Link href="/try" data-gate-footer="" onClick={e => { e.stopPropagation(); onLeave(); }}
          className="ks-text ks-gate-footer px-4 py-1.5 text-[15px] font-semibold">
          Try one game first, no sign-up
        </Link>
      </div>
    </div>
  );
}
