'use client';

// ── Live character ──
// Makes the still Kailia/Noel portrait move like a character in a real
// game, using only the one front-facing picture:
//   • breathing: the body gently rises and settles from the feet
//   • blinking: real eyelids close over the eyes every few seconds
//   • excited/celebrating: a happy hop loop with squash & stretch
//   • tap/click: a jelly squish and a hop, so kids can poke them
//   • depth: soft light from the upper left and shade on the lower right,
//     painted only inside the character's own outline (a mask made from
//     the same picture), a soft ground shadow that shrinks when they hop,
//     and a slow, small body turn — so the flat picture reads as a
//     rounded figure standing in the scene, not a sticker on top of it
//   • where WebGL is available the picture itself bends (mesh rig, see
//     meshRig.ts / rigs.ts): her head tilts, hair and arms sway, eyes
//     blink by closing, and a tap makes her wave; the eyelid overlay and
//     the light/shade masks are then switched off (the rig shades itself)
// Each character blinks on its own rhythm (derived from useId, not
// Math.random, so server and browser agree). "Reduce motion" turns it
// all off via globals.css.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import RigCanvas from './RigCanvas';
import { rigFor } from './rigs';
import { useHiddenUnderOverlay } from './overlayPictures';
import { talkMouthFor } from './talkMouths';
import { loadMouths, mouthOpen, onTalking } from '@/lib/voice';

// Eye positions measured on portrait-front.png (pixels of the source art).
// The overlay SVG uses the same pixel grid, so these line up exactly.
const RIGS = {
  kailia: {
    w: 361, h: 600, aspect: 1.3,
    lid: '#F7D6B8', lash: '#3a2a4a',
    eyes: [[122, 207], [240, 207]] as [number, number][], rx: 27, ry: 30,
  },
  noel: {
    w: 376, h: 493, aspect: 1.2,
    lid: '#221B20', lash: '#6b5f68',
    eyes: [[132, 150], [245, 150]] as [number, number][], rx: 22, ry: 24,
  },
};

interface Props {
  character: 'kailia' | 'noel';
  src: string;
  size: number;
  mood: 'calm' | 'excited';
  className?: string;
  style?: React.CSSProperties;
  /** the mouth moves with this character's own spoken lines (talkMouths.ts) */
  talks?: boolean;
}

export default function LiveCharacter({ character, src, size, mood, className, style, talks = false }: Props) {
  const rig = RIGS[character];
  const id = useId();
  const [poked, setPoked] = useState(0);
  const [taps, setTaps] = useState(0);
  const [rigReady, setRigReady] = useState(false);
  const underOverlay = useHiddenUnderOverlay();
  const onRigReady = useCallback((r: boolean) => setRigReady(r), []);
  const meshRig = rigFor(src);
  const talk = talks ? talkMouthFor(character, src) : null;
  const mouth = useCallback(() => mouthOpen(character), [character]);
  const rootRef = useRef<HTMLSpanElement>(null);
  const mouthRef = useRef<HTMLSpanElement>(null);
  // while anyone talks, follow this character's mouth: the moving (rig)
  // version reads it itself every frame; here it is written on the page
  // (data-mouth, for the robot checks) and onto the still picture's mouth
  useEffect(() => {
    if (!talk) return;
    loadMouths();
    let raf = 0;
    let shown = -1;
    const tick = () => {
      const l = mouth();
      if (l !== shown) {
        shown = l;
        rootRef.current?.setAttribute('data-mouth', String(l));
        const el = mouthRef.current;
        if (el) {
          el.style.visibility = l ? 'visible' : 'hidden';
          el.style.backgroundPosition = `0 ${((Math.max(1, l) - 1) / 4) * 100}%`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    const off = onTalking(on => {
      cancelAnimationFrame(raf);
      if (on) raf = requestAnimationFrame(tick);
      else { shown = -1; tick(); cancelAnimationFrame(raf); }
    });
    return () => { off(); cancelAnimationFrame(raf); };
  }, [talk, mouth]);
  // stable per-instance offsets so a row of characters never moves in sync
  const seed = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const blinkDelay = `${(seed % 37) / 10}s`;
  const breathDelay = `${-(seed % 23) / 10}s`;

  // where the picture sits inside the box (objectFit: contain), for the rig canvas
  const boxH = size * rig.aspect;
  const artW = Math.min(size, boxH * rig.w / rig.h), artH = artW * rig.h / rig.w;

  const anim = poked ? 'live-poke' : mood === 'excited' ? 'live-hop' : 'live-breathe';
  const mask: React.CSSProperties = {
    position: 'absolute', inset: 0, pointerEvents: 'none',
    WebkitMaskImage: `url(${src})`, maskImage: `url(${src})`,
    WebkitMaskSize: 'contain', maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center', maskPosition: 'center',
  };

  return (
    <span
      ref={rootRef}
      className={className}
      data-talks={talk ? character : undefined}
      style={{ display: 'inline-block', position: 'relative', width: size, height: size * rig.aspect, cursor: 'pointer', ...style }}
      onClick={() => { setPoked(p => p + 1); setTaps(t => t + 1); }}
    >
      {/* ground shadow: stays on the floor, shrinks and fades as they rise */}
      <span key={`s${poked}`} className={`${anim}-shadow live-ground`} aria-hidden="true"
        style={{ animationDelay: poked ? undefined : breathDelay }} />
      <span className="live-turn" style={{ display: 'block', position: 'absolute', inset: 0, animationDelay: breathDelay }}>
      <span
        key={poked}
        className={anim}
        onAnimationEnd={e => { if (e.animationName === 'live-poke') setPoked(0); }}
        style={{ display: 'block', position: 'absolute', inset: 0, transformOrigin: '50% 100%', animationDelay: poked ? undefined : breathDelay }}
      >
        {/* eager: a lazy picture inside a full-screen pop-up or party screen
            could sit unloaded (round 11 QA: "unavailable image") */}
        {/* round 12 QA: no second picture under a pop-up (overlayPictures.ts) */}
        {!underOverlay && <Image src={src} alt={character === 'kailia' ? 'Kailia' : 'Noel'} width={size} height={size * rig.aspect}
          loading="eager" draggable={false} className="live-art" style={{ width: '100%', height: '100%', objectFit: 'contain', opacity: rigReady ? 0 : 1 }} />}
        {meshRig && (
          <span aria-hidden="true" style={{ position: 'absolute', left: (size - artW) / 2, top: (boxH - artH) / 2, width: artW, height: artH, pointerEvents: 'none' }}>
            <RigCanvas src={src} rig={meshRig} poke={taps} seed={seed} talk={talk} mouth={mouth} onReady={onRigReady} />
          </span>
        )}
        {!rigReady && <>
        {/* light and shade, clipped to the character's outline */}
        <span aria-hidden="true" className="live-shade" style={mask} />
        <span aria-hidden="true" className="live-light" style={mask} />
        {/* the talking mouth on the plain picture (no WebGL): one sheet of
            mouths as a background, never an <img> whose file changes */}
        {talk && (
          <span ref={mouthRef} aria-hidden="true" style={{
            position: 'absolute', pointerEvents: 'none', visibility: 'hidden',
            left: (size - artW) / 2 + talk.box[0] / rig.w * artW, top: (boxH - artH) / 2 + talk.box[1] / rig.h * artH,
            width: (talk.box[2] - talk.box[0]) / rig.w * artW, height: (talk.box[3] - talk.box[1]) / rig.h * artH,
            backgroundImage: `url(${talk.sheet})`, backgroundSize: '100% 500%', backgroundRepeat: 'no-repeat',
          }} />
        )}
        <svg viewBox={`0 0 ${rig.w} ${rig.h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          {rig.eyes.map(([cx, cy]) => (
            <g key={cx} className="live-lid" style={{ animationDelay: blinkDelay, transformOrigin: `${cx}px ${cy - rig.ry}px` }}>
              <ellipse cx={cx} cy={cy} rx={rig.rx} ry={rig.ry} fill={rig.lid} />
              <path d={`M ${cx - rig.rx} ${cy + rig.ry * 0.25} Q ${cx} ${cy + rig.ry * 1.05} ${cx + rig.rx} ${cy + rig.ry * 0.25}`}
                fill="none" stroke={rig.lash} strokeWidth="5" strokeLinecap="round" />
            </g>
          ))}
        </svg>
        </>}
      </span>
      </span>
    </span>
  );
}
