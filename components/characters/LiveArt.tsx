'use client';

// ── Live art ──
// Brings one of Kelvin's still pictures (a pet, a land) to life with the
// same motion language as LiveCharacter, minus the blinking rig:
//   • 'pet'  — breathes from the feet, takes a small happy hop now and
//              then, and squishes + hops when tapped
//   • 'land' — floats gently like an island in the sky, with a soft shadow
//              below that shrinks as it rises
// Every instance runs on its own rhythm (seeded from useId) so a row of
// pets never moves in step. "Reduce motion" stills it (globals.css).
//
// Pictures live in public/art/{pets,lands}/; see the art kit doc for how
// they are made.
//
// A pet with a rig in rigs.ts also moves its parts (blinks, head tilt,
// wing and tail) on top of this whole-picture motion, via RigCanvas.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import RigCanvas from './RigCanvas';
import { rigFor, TALK_FRAMES } from './rigs';
import { petCall } from '@/lib/petSounds';

interface Props {
  src: string;
  alt: string;
  /** width (px, or any CSS width); height follows the picture */
  size: number | string;
  kind?: 'pet' | 'land';
  /** let a tap squish and hop it (off when it sits inside a button) */
  pokeable?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** false: just the breathing picture, no moving-parts canvas. For small
   *  extras in a crowd (a game's opening row of friends), so a phone never
   *  has too many drawing canvases alive at once. */
  rigged?: boolean;
  /** a talking critter (one with a mouth-open picture in TALK_FRAMES):
   *  every change of this number makes it say something (three quick
   *  syllables) and wiggle its parts, e.g. on each firefly caught */
  say?: number;
}

// how long the mouth is open / closed for one happy "ya-ya-yay!" (ms),
// and the little chirp now and then while it waits (Neon's art pack guide)
const SAY = [155, 110, 170, 110, 315];
const CHIRP = [240];
function calmRoot() {
  return typeof document !== 'undefined' && document.documentElement.dataset.calm === 'true';
}
function stillRoot() {
  return typeof document !== 'undefined' && (document.documentElement.dataset.reducedMotion === 'true'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export default function LiveArt({ src, alt, size, kind = 'pet', pokeable = kind === 'pet', className, style, rigged = true, say = 0 }: Props) {
  const id = useId();
  const [poked, setPoked] = useState(0);
  const [taps, setTaps] = useState(0);
  const [rigReady, setRigReady] = useState(false);
  const onRigReady = useCallback((ready: boolean) => setRigReady(ready), []);
  const bodyRef = useRef<HTMLSpanElement>(null);
  const seed = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const delay = `${-(seed % 29) / 10}s`;
  const idle = kind === 'land' ? 'art-float' : 'art-breathe';
  const anim = poked ? 'live-poke' : idle;
  const rig = kind === 'pet' && rigged ? rigFor(src) : null;

  // ── talking (Neon's 2-picture critters) ──
  // The mouth-open picture is swapped in by the rig (no new drawing) or,
  // without WebGL, a second picture stacked exactly on top is shown: the
  // file of an <img> never changes, so there is no flicker on iPhones.
  const openSrc = kind === 'pet' ? TALK_FRAMES[src] : undefined;
  const talkFrames = useMemo(() => (openSrc ? [src, openSrc] : undefined), [src, openSrc]);
  const [mouth, setMouth] = useState(false);
  const talkTimers = useRef<number[]>([]);
  const speak = useCallback((pattern: number[]) => {
    if (!openSrc) return;
    talkTimers.current.forEach(t => window.clearTimeout(t));
    talkTimers.current = [];
    const k = calmRoot() ? 1.4 : 1;
    let at = 0;
    setMouth(true);
    pattern.forEach((ms, i) => {
      at += ms * k;
      talkTimers.current.push(window.setTimeout(() => setMouth(i % 2 === 1), at));
    });
  }, [openSrc]);
  useEffect(() => () => talkTimers.current.forEach(t => window.clearTimeout(t)), []);
  // a happy chirp every 3.5–4.5 s while it waits (never in the first
  // 5 s, so a picture of a fresh screen always shows the resting face),
  // on its own seeded rhythm, and not at all with Reduce motion
  useEffect(() => {
    if (!openSrc) return;
    let n = seed;
    const next = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
    let timer = 0;
    const plan = (wait: number) => {
      timer = window.setTimeout(() => {
        if (!stillRoot() && document.visibilityState === 'visible') speak(CHIRP);
        plan((3500 + next() * 1000) * (calmRoot() ? 1.4 : 1));
      }, wait);
    };
    plan(5000 + next() * 1500);
    return () => window.clearTimeout(timer);
  }, [openSrc, seed, speak]);
  // told to say something from outside (a catch, a cheer)
  const saidRef = useRef(say);
  useEffect(() => {
    if (say === saidRef.current) return;
    saidRef.current = say;
    speak(SAY);
    setTaps(t => t + 1);
  }, [say, speak]);

  const poke = () => {
    if (kind === 'pet') petCall(src); // each friend answers with its own call
    speak(SAY);
    setPoked(p => p + 1);
    setTaps(t => t + 1);
    // restart the squish if it is already playing (the body is not
    // remounted, so a rigged pet's canvas survives the tap)
    const el = bodyRef.current;
    if (el && poked) { el.style.animation = 'none'; void el.offsetHeight; el.style.animation = ''; }
  };

  return (
    <span
      className={className}
      style={{ display: 'inline-block', position: 'relative', width: size, cursor: pokeable ? 'pointer' : undefined, ...style }}
      onClick={pokeable ? poke : undefined}
      data-talk={openSrc ? (mouth ? 'open' : 'closed') : undefined}
    >
      <span key={`s${poked}`} aria-hidden="true" className={`${anim}-shadow live-ground`}
        style={{ animationDelay: poked ? undefined : delay, ...(kind === 'land' ? { left: '12%', right: '12%', bottom: '-6%', height: '12%' } : null) }} />
      <span
        ref={bodyRef}
        className={anim}
        onAnimationEnd={e => { if (e.animationName === 'live-poke') setPoked(0); }}
        style={{ display: 'block', position: 'relative', transformOrigin: '50% 100%', animationDelay: poked ? undefined : delay }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} draggable={false} className="live-art"
          style={{ display: 'block', width: '100%', height: 'auto', opacity: rigReady ? 0 : 1 }} />
        {openSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={openSrc} alt="" aria-hidden="true" draggable={false} className="live-art"
            style={{ position: 'absolute', left: 0, top: 0, display: 'block', width: '100%', height: 'auto', opacity: !rigReady && mouth ? 1 : 0 }} />
        )}
        {rig && <RigCanvas src={src} frames={rig.talk ? talkFrames : undefined} rig={rig} poke={taps} seed={seed} onReady={onRigReady} mouth={mouth} />}
      </span>
    </span>
  );
}
