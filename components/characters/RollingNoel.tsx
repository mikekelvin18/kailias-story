'use client';

// ── Noel rolls like a panda ball (Kelvin 2026-12-08) ──
// Kelvin's 8 poses: he curls up (ready → squat → tuck → ball), tumbles in
// with shrinking bounces and a squash on each landing, rocks to a stop, sits
// up dizzy, gets up and hops with a ta-da. Motion: lib/noelRoll.ts (one pure
// function, shared with the film export and the checks). Pictures:
// public/characters/{,painted/}noel/roll/ (scripts/noel-roll-art.py).
//
// Round 12 rule: every pose is a stacked background picture shown or hidden,
// never an <img> whose file changes, so nothing blinks while loading.
// `t` (seconds) holds any moment for a film or a check; without it the
// entrance plays once. Reduce motion: he is simply standing there.

import { useEffect, useRef, useState } from 'react';
import { characterArt } from './characters.config';
import { BALL_FILL, POSE_PX, ROLL_POSES, SHEET_BALL, rollPose, rollTimes, type RollFrame, type RollOptions, type RollPose } from '@/lib/noelRoll';
import { useHiddenUnderOverlay } from './overlayPictures';

interface Props extends RollOptions {
  /** the ball's width in px (standing he is about 1.5 × this tall) */
  size: number;
  /** side he rolls in from (the art faces right; from the right it is mirrored) */
  from?: 'left' | 'right';
  /** hold this moment (seconds) instead of playing; for films and checks */
  t?: number;
  /** wait this long (seconds) before starting */
  delay?: number;
  onDone?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

export default function RollingNoel({ size, from = 'left', curl, turns, t: heldT, delay = 0, onDone, className, style }: Props) {
  const opts: RollOptions = { curl, turns };
  const end = rollTimes(opts).end;
  const [playT, setPlayT] = useState(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);
  const hidden = useHiddenUnderOverlay();

  useEffect(() => {
    if (heldT !== undefined) return;
    const reduce = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const start = reduce ? -Infinity : performance.now() + delay * 1000;
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / 1000);
      setPlayT(Math.min(t, end));
      if (t < end) raf = requestAnimationFrame(tick);
      else done.current?.();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [heldT, delay, end]);

  const t = heldT ?? playT;
  return <NoelRollView size={size} from={from} pose={rollPose(t, opts)} hidden={hidden} className={className} style={style} />;
}

/** Noel drawn in one pose of the roll (the games move him themselves with this). */
export function NoelRollView({ size, from = 'left', pose, hidden = false, className, style }: {
  size: number; from?: 'left' | 'right'; pose: RollPose; hidden?: boolean;
  className?: string; style?: React.CSSProperties;
}) {
  const k = size / SHEET_BALL; // screen px per sheet px
  const r = size / 2;
  const dir = from === 'left' ? 1 : -1;
  const tallest = Math.max(...Object.values(POSE_PX).map(p => p[1])) * k;
  const mirror = from === 'right' ? 'scaleX(-1) ' : '';

  return (
    <div
      className={className}
      data-actor="noel"
      data-noel-roll={pose.frame}
      aria-hidden
      style={{
        position: 'relative', width: tallest, height: tallest,
        visibility: hidden ? 'hidden' : undefined, pointerEvents: 'none', ...style,
      }}
    >
      {/* the moving body: slides and hops; squash is anchored at the ground under him */}
      <div style={{
        position: 'absolute', left: '50%', bottom: 0, width: 0, height: 0,
        transform: `translate(${pose.x * r * dir}px, ${-pose.lift * r}px) scale(${pose.sx}, ${pose.sy})`,
        transformOrigin: '0 0',
      }}>
        {ROLL_POSES.map((f: RollFrame) => {
          const isBall = f === 'ball';
          const [w, h] = isBall ? [size / BALL_FILL, size / BALL_FILL] : POSE_PX[f as Exclude<RollFrame, 'ball'>].map(v => v * k);
          return (
            <div key={f} data-roll-pose={f} style={{
              position: 'absolute', left: -w / 2,
              // the ball's square is centred on the ball, whose bottom touches the ground
              bottom: isBall ? r - w / 2 : 0,
              width: w, height: h,
              backgroundImage: `url(${characterArt('noel', `roll/${f}`)})`, backgroundSize: '100% 100%',
              transform: `${mirror}${isBall ? `rotate(${pose.angle}rad)` : ''}` || undefined,
              transformOrigin: '50% 50%',
              opacity: pose.frame === f ? 1 : 0,
            }} />
          );
        })}
      </div>
    </div>
  );
}
