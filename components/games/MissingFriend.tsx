'use client';

// "Who is missing?" lineup for the wild-friend memory riddle (Kailia's Trail
// and Kailia's Journey). Muse round 7: the old "Still here:" row only listed
// who stayed, squeezed together, so the riddle could only be guessed. Now
// everyone keeps their spot and the one who slipped away leaves an empty
// spot with a "?" (so you can tell WHERE someone went missing). It stays a
// memory riddle first; after one slip (`shadow`) the spot fills with a dark
// shadow of the missing friend's shape, so the answer can be checked on
// screen instead of guessed.

import { useEffect, useState } from 'react';
import { Critter } from '@/components/characters/CritterSprite';

export default function MissingFriend({ full, gap, size = 44, tone = 'light', shadow = false }:
  { full: string[]; gap: number; size?: number; tone?: 'light' | 'dark'; shadow?: boolean }) {
  return (
    <div data-missing-lineup className="flex gap-2 justify-center flex-wrap my-1">
      {full.map((c, i) => i === gap ? (
        <span key={i} data-missing-gap className="relative inline-flex items-end justify-center rounded-2xl"
          style={{ width: size + 10, height: size + 10, border: `2.5px dashed ${tone === 'light' ? '#64748B' : '#CBD5E1'}`, background: tone === 'light' ? '#F1F5F9' : 'rgba(255,255,255,0.12)' }}>
          {/* its shadow: the same picture, filled dark */}
          {shadow && (
            <span data-missing-shadow aria-hidden="true" className="bounce-in" style={{ filter: 'brightness(0)', opacity: 0.38 }}>
              <Critter emoji={c} size={size} animate={false} />
            </span>
          )}
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-2xl font-extrabold"
            style={{ color: '#FFFFFF', textShadow: '0 0 4px #1E293B, 0 2px 0 #1E293B' }}>?</span>
          <span className="sr-only">an empty spot: someone was here</span>
        </span>
      ) : (
        <span key={i} className="inline-flex items-end justify-center" style={{ width: size + 10, height: size + 10 }}>
          <Critter emoji={c} size={size} />
        </span>
      ))}
    </div>
  );
}

// ── Round 11 QA: the "remember everyone" look is the child's, not a flash ──
// Muse: the owl's lineup was on screen ~3 s and the answer had to be recalled
// from a flash. Now the lineup stays until the child taps "I remember!"
// (it can be tapped after a short look, and the game moves on by itself
// only after a long while, so a child who doesn't tap is never stuck),
// and the question has a "Look again" button that shows everyone again.


/** How long the lineup stays at least, and at most if nobody taps. */
export const MEMORY_LOOK_MIN_MS = 1500;
export const MEMORY_LOOK_MAX_MS = 15000;
/** How long "Look again" shows everyone. */
export const LOOK_AGAIN_MS = 3500;

/** The "I remember!" button under the lineup; calls onReady once. */
export function RememberButton({ onReady }: { onReady: () => void }) {
  const [canTap, setCanTap] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setCanTap(true), MEMORY_LOOK_MIN_MS);
    const b = setTimeout(onReady, MEMORY_LOOK_MAX_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [onReady]);
  return (
    <button type="button" data-remember-ready disabled={!canTap} onClick={onReady}
      className={`mt-4 min-h-[56px] px-7 rounded-full text-lg font-extrabold text-white shadow-lg transition-opacity ${canTap ? 'pulse' : ''}`}
      style={{ background: '#0E7490', opacity: canTap ? 1 : 0.45 }}>
      I remember! <span aria-hidden="true">✓</span>
    </button>
  );
}

/** The riddle's lineup with a "Look again" button: shows everyone for a
 *  few seconds, then the empty spot again. `onLook` counts the looks. */
export function MissingFriendWithLook({ full, gap, size = 44, shadow = false, onLook }:
  { full: string[]; gap: number; size?: number; shadow?: boolean; onLook?: () => void }) {
  const [looking, setLooking] = useState(false);
  useEffect(() => {
    if (!looking) return;
    const t = setTimeout(() => setLooking(false), LOOK_AGAIN_MS);
    return () => clearTimeout(t);
  }, [looking]);
  const button = (
    <button type="button" data-look-again disabled={looking}
      onClick={() => { setLooking(true); onLook?.(); }}
      className="min-h-[48px] px-4 rounded-full text-base font-extrabold inline-flex items-center gap-2 self-center"
      style={{ background: looking ? '#E2E8F0' : '#E0F2FE', color: '#0C4A6E', border: '2px solid #7DD3FC' }}>
      <EyeIcon /> {looking ? 'Look…' : 'Look again'}
    </button>
  );
  // the button sits at the end of the lineup's own row, so the riddle card
  // is no taller than before and the answers stay in view
  return (
    <div className="flex items-center justify-center flex-wrap gap-x-3">
      {looking ? (
        <div data-look-again-showing className="flex gap-2 justify-center flex-wrap my-1">
          {full.map((c, i) => (
            <span key={i} className="inline-flex items-end justify-center rounded-2xl" style={{ width: size + 10, height: size + 10, background: '#FEF9C3' }}>
              <Critter emoji={c} size={size} animate={false} />
            </span>
          ))}
        </div>
      ) : (
        <MissingFriend full={full} gap={gap} size={size} shadow={shadow} />
      )}
      {button}
    </div>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true">
      <path d="M2 12 Q12 3 22 12 Q12 21 2 12z" fill="#FFFFFF" stroke="#0C4A6E" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="4" fill="#0C4A6E" />
      <circle cx="13.3" cy="10.7" r="1.2" fill="#FFFFFF" />
    </svg>
  );
}
