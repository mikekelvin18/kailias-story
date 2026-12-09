'use client';

// ── Actor: the friend playing inside its game ──
// The friend is not a picture in the corner; it lives in the scene. It
// can fly or walk to a spot (x, y in % of the stage, measured at its
// feet), turn to face where it is going, talk, cheer, wobble ("oops",
// never "no"), and dance. Tapping it makes it giggle and call out
// in its own voice (lib/petSounds.ts).
//
// usePetMood() gives a mood plus a setter; one-shot moods (cheer, oops)
// fall back to the resting mood by themselves.

import { useCallback, useEffect, useRef, useState } from 'react';
import LiveArt from '@/components/characters/LiveArt';
import { petWidth } from '@/lib/companionTrails';
import { petCall, preloadPetCall } from '@/lib/petSounds';

export type Mood = 'idle' | 'fly' | 'talk' | 'cheer' | 'oops' | 'dance';

const ONE_SHOT: Partial<Record<Mood, number>> = { cheer: 1100, oops: 900 };

export function usePetMood(rest: Mood = 'idle') {
  const [state, setState] = useState<{ mood: Mood; n: number }>({ mood: rest, n: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const set = useCallback((mood: Mood) => {
    if (timer.current) clearTimeout(timer.current);
    setState(s => ({ mood, n: s.n + 1 }));
    const ms = ONE_SHOT[mood];
    if (ms) timer.current = setTimeout(() => setState(s => ({ mood: 'idle', n: s.n + 1 })), ms);
  }, []);
  return [state.mood === 'idle' ? rest : state.mood, state.n, set] as const;
}

interface Props {
  art: string;
  name: string;
  /** feet position, % of the stage */
  x: number;
  y: number;
  /** picture height in px */
  h: number;
  mood?: Mood;
  moodKey?: number;
  /** how long a move to a new spot takes */
  moveMs?: number;
  /** face left instead of right (the pictures face the viewer, so this only tilts the turn) */
  flip?: boolean;
  onTap?: () => void;
  shadow?: boolean;
  z?: number;
  /** a soft light behind the friend, so it stands out from a busy or same-colored scene */
  halo?: string;
  /** what a tap does, for screen readers (default "Tickle <name>"); games
   *  where a tap asks the friend for help say so (Muse round 7) */
  tapLabel?: string;
}

export default function Actor({ art, name, x, y, h, mood = 'idle', moodKey = 0, moveMs = 600, flip, onTap, shadow = true, z = 5, halo, tapLabel }: Props) {
  const w = petWidth(art, h);
  const cls = mood === 'idle' ? '' : `fg-${mood}`;
  // the friend answers with its own call when it cheers or dances (not on
  // every single cheer: at most every few seconds, so it stays a treat)
  useEffect(() => {
    if (mood === 'cheer' || mood === 'dance') petCall(art, { cheer: true });
  }, [mood, moodKey, art]);
  // its call is ready before the first tap
  useEffect(() => { preloadPetCall(art); }, [art]);
  // round 13: a tap always shows a reaction right away, whatever the game
  // does with it: a little puff of hearts and sparkles rises from the friend
  const [giggles, setGiggles] = useState(0);
  const tap = onTap ? () => { petCall(art); setGiggles(g => g + 1); onTap(); } : undefined;
  return (
    <div data-actor={name} className="absolute" style={{
      left: `${x}%`, top: `${y}%`, width: w, height: h, marginLeft: -w / 2, marginTop: -h, zIndex: z,
      transition: `left ${moveMs}ms cubic-bezier(.45,.05,.4,1), top ${moveMs}ms cubic-bezier(.3,-0.3,.4,1)`,
      pointerEvents: onTap ? 'auto' : 'none',
    }}>
      {halo && (
        <span aria-hidden="true" className="absolute rounded-full" style={{ left: '-30%', right: '-30%', top: '-12%', bottom: '-6%', background: `radial-gradient(closest-side, ${halo}, ${halo}00)`, opacity: 0.7 }} />
      )}
      {giggles > 0 && (
        <span key={giggles} data-giggle aria-hidden="true" className="absolute pointer-events-none" style={{ left: '50%', top: '8%', zIndex: 2 }}>
          {[-1, 0, 1].map(k => (
            <span key={k} className="fg-giggle absolute" style={{ ['--gx' as string]: `${k * 22}px`, animationDelay: `${(k + 1) * 70}ms` } as React.CSSProperties}>
              <svg viewBox="0 0 24 24" width={k === 0 ? 22 : 16} height={k === 0 ? 22 : 16}>
                {k === 0
                  ? <path d="M12 21 C5 15 2 12 2 8 A4.6 4.6 0 0 1 12 5.5 A4.6 4.6 0 0 1 22 8 C22 12 19 15 12 21Z" fill="#FF7AB6" stroke="#3b2416" strokeWidth="1.6" />
                  : <path d="M12 2 L14.6 9.4 L22 12 L14.6 14.6 L12 22 L9.4 14.6 L2 12 L9.4 9.4Z" fill="#FFE066" stroke="#3b2416" strokeWidth="1.4" strokeLinejoin="round" />}
              </svg>
            </span>
          ))}
        </span>
      )}
      {shadow && mood !== 'fly' && (
        <span aria-hidden="true" className="absolute left-[18%] right-[18%] -bottom-[4%] h-[10%] rounded-[50%]" style={{ background: 'rgba(0,0,0,0.22)', filter: 'blur(2px)' }} />
      )}
      <div style={{ transform: `scaleX(${flip ? -1 : 1})`, transition: 'transform 0.25s', transformOrigin: '50% 100%' }}>
        {/* a new mood replays its move by handing the move class to the
            other of two wrappers (moodKey goes up by one each time), never
            by re-creating the friend: that used to build a new WebGL
            drawing context on every cheer (round 11 QA, Potion Sort crash) */}
        <div className={moodKey % 2 ? cls : ''} style={{ transformOrigin: '50% 100%' }}
          onClick={tap} role={onTap ? 'button' : undefined} aria-label={onTap ? (tapLabel ?? `Tickle ${name}`) : undefined}>
          <div className={moodKey % 2 ? '' : cls} style={{ transformOrigin: '50% 100%' }}>
            <LiveArt src={art} alt={name} size={w} kind="pet" pokeable={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
