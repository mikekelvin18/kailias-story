'use client';

// Directional sprite for the top-down "Kailia's Journey" world — uses the
// same smooth turnaround art as the rest of the site so the overworld
// avatar matches the character's look everywhere else.
//
// Round 12 QA: all four facings live in ONE picture
// (public/characters/{painted/,}{kailia,noel}/overworld-sheet.png, made by
// scripts/make-overworld-sheet.py). The old sprite changed its picture file
// every time she turned; a picture whose file changes while it is still
// loading or decoding reports "loading or decoding failed" for a moment
// (Muse's checker caught it right after the deer, when she turns to walk
// on). Now the picture never changes: turning slides the sheet.

import { useEffect, useState } from 'react';
import { characterArt } from './characters.config';

export type Facing = 'front' | 'back' | 'left' | 'right';
const FACING_INDEX: Record<Facing, number> = { front: 0, back: 1, left: 2, right: 3 };

interface Props {
  character: 'kailia' | 'noel';
  facing: Facing;
  walking?: boolean;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

// Round 13: Kailia walking toward us or to the side uses Kelvin's 4-pose
// walk (left step, pass, right step, pass). Like the sheet, these pictures
// never change their file: all four sit stacked and only one shows.
const WALK_ORDER = [1, 0, 3, 0];
const WALK = [1, 2, 3, 4].map(i => characterArt('kailia', `walk-${i}` as `walk-${1 | 2 | 3 | 4}`));

export default function OverworldSprite({ character, facing, walking = false, size = 48, className, style }: Props) {
  const h = size * 1.3;
  const walkArt = character === 'kailia' && facing !== 'back';
  const stepping = walking && walkArt;
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!stepping) return;
    const id = setInterval(() => setStep(n => n + 1), 125);
    return () => clearInterval(id);
  }, [stepping]);
  const showing = WALK_ORDER[step % WALK_ORDER.length]; // a new walk carries on from the last step
  return (
    <div
      data-overworld-facing={facing}
      className={`character-art-shadow ${walking ? 'overworld-bob' : 'kp-idle-bob'} ${className ?? ''}`}
      style={{ position: 'relative', width: size, height: h, transformOrigin: '50% 100%', ...style }}
    >
      {walkArt && (
        <div data-walk-frames aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, width: size, height: h,
          transform: facing === 'left' ? 'scaleX(-1)' : undefined, visibility: stepping ? 'visible' : 'hidden' }}>
          {WALK.map((u, i) => (
            // backgrounds, not <img>: still one Kailia picture in the page (round 12)
            <span key={u} style={{ position: 'absolute', inset: 0, backgroundImage: `url(${u})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%',
              visibility: stepping && showing === i ? 'visible' : 'hidden' }} />
          ))}
        </div>
      )}
      <div style={{ width: size, height: h, overflow: 'hidden', position: 'relative', visibility: stepping ? 'hidden' : 'visible' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={characterArt(character, 'overworld-sheet')}
          alt={character}
          width={size * 4}
          height={h}
          // eager and decoded off the main thread; the src never changes
          loading="eager"
          decoding="async"
          draggable={false}
          style={{
            position: 'absolute', left: 0, top: 0, width: size * 4, height: h, maxWidth: 'none',
            transform: `translateX(${-FACING_INDEX[facing] * size}px)`,
          }}
        />
      </div>
    </div>
  );
}
