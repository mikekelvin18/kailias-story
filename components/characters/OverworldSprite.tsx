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

export default function OverworldSprite({ character, facing, walking = false, size = 48, className, style }: Props) {
  const h = size * 1.3;
  return (
    <div
      data-overworld-facing={facing}
      className={`character-art-shadow ${walking ? 'overworld-bob' : ''} ${className ?? ''}`}
      style={{ width: size, height: h, ...style }}
    >
      <div style={{ width: size, height: h, overflow: 'hidden', position: 'relative' }}>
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
