'use client';

// ── Noel rolls in like a panda ball (Kelvin 2026-12-08) ──
// Curled into a ball, Noel tumbles in from the side with a few shrinking
// bounces (a little squash on each landing), rocks to a stop, sits up
// dizzy and pops up with a ta-da. Motion: lib/noelRoll.ts (one pure
// function, shared with the video export and tests/logic/noel-roll.spec.ts).
// Pictures: Kelvin's ChatGPT art in public/characters/{,painted/}noel/roll/.
//
// Round 12 rule: every pose is a stacked background picture that is shown
// or hidden, never an <img> whose file changes, so nothing blinks while
// loading. `t` (seconds) lets a video export or a test hold any moment;
// without it the entrance plays once from mount. Reduce motion: he is just
// standing there.

import { useEffect, useRef, useState } from 'react';
import { characterArt } from './characters.config';
import { ROLL_DURATION, rollPose, type RollFrame } from '@/lib/noelRoll';
import { useHiddenUnderOverlay } from './overlayPictures';

const art = (f: Exclude<RollFrame, 'stand'>) => characterArt('noel', `roll/${f}`);

/** each pose's height, as a multiple of the ball's size (bottom-anchored, centred) */
const POSE_HEIGHT: Record<RollFrame, number> = {
  ball: 1, 'ball-front': 1, sit: 1.3, pop: 1.75, stand: 1.75,
};

interface Props {
  /** ball size in px (Noel standing is about 1.75 × this tall) */
  size: number;
  /** side he rolls in from */
  from?: 'left' | 'right';
  /** hold this moment (seconds) instead of playing; for videos and checks */
  t?: number;
  /** delay before he starts rolling, in seconds */
  delay?: number;
  onDone?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

export default function RollingNoel({ size, from = 'left', t: heldT, delay = 0, onDone, className, style }: Props) {
  const [playT, setPlayT] = useState(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);
  const hidden = useHiddenUnderOverlay();

  useEffect(() => {
    if (heldT !== undefined) return;
    const reduce = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    // Reduce motion: the first frame is already the end (standing there)
    const start = reduce ? -Infinity : performance.now() + delay * 1000;
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / 1000);
      setPlayT(Math.min(t, ROLL_DURATION));
      if (t < ROLL_DURATION) raf = requestAnimationFrame(tick);
      else done.current?.();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [heldT, delay]);

  const t = heldT ?? playT;
  const pose = rollPose(t);
  const r = size / 2;
  const dir = from === 'left' ? 1 : -1;
  const x = pose.x * r * dir;
  const lift = pose.lift * r;
  
  const frames: RollFrame[] = ['ball', 'sit', 'pop', 'stand'];
  return (
    <div
      className={className}
      data-actor="noel"
      data-noel-roll={pose.frame}
      aria-hidden
      style={{
        position: 'relative', width: size * 1.4, height: size * POSE_HEIGHT.stand,
        visibility: hidden ? 'hidden' : undefined, pointerEvents: 'none', ...style,
      }}
    >
      {/* the moving body: slides and hops; squash is anchored at his feet */}
      <div style={{
        position: 'absolute', left: '50%', bottom: 0, width: 0, height: 0,
        transform: `translate(${x}px, ${-lift}px) scale(${pose.sx}, ${pose.sy})`,
        transformOrigin: '0 0',
      }}>
        {frames.map(f => {
          const h = size * POSE_HEIGHT[f];
          const isBall = f === 'ball';
          const url = f === 'stand' ? characterArt('noel', 'portrait-front') : art(f as Exclude<RollFrame, 'stand'>);
          return (
            <div key={f} data-roll-pose={f} style={{
              position: 'absolute', bottom: 0, left: isBall ? -r : -h * 0.6,
              width: isBall ? size : h * 1.2, height: h,
              backgroundImage: `url(${url})`, backgroundSize: 'contain',
              backgroundRepeat: 'no-repeat', backgroundPosition: 'center bottom',
              // a ball turns around its own middle; its bottom stays on the ground
              // rolling in from the right is the same roll seen in a mirror
              transform: `${from === 'right' ? 'scaleX(-1) ' : ''}${isBall ? `rotate(${pose.angle}rad)` : ''}` || undefined,
              transformOrigin: '50% 50%',
              opacity: pose.frame === f ? 1 : 0,
            }} />
          );
        })}
      </div>
    </div>
  );
}
