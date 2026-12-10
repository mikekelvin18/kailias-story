'use client';

// ── "Tap to start!" when the app opens ──
// Phones keep every page silent until the first tap. Instead of pointing at
// the speaker (Kelvin, 2026-11-23: "what is the point of the finger to the
// speaker area if it auto make sound?"), the app opens with one friendly
// start moment: Noel waves over a big glowing start button and Kelvin's own
// pointing-hand picture (public/pointer/hand.webp) taps it. That one tap is
// part of the game, and it is also what lets the music and Noel's voice play.
//
// Shown only on pages with sound (front page, story, map, games, try-a-game),
// only when the page was opened fresh (no tap yet this visit), and it closes
// on the first tap anywhere on it. Reopening a backgrounded app doesn't show
// it again (the first tap there restarts sound by itself, see SoundStart).
// Mounted once in app/layout.tsx.

import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import PandaSprite from '@/components/characters/PandaSprite';
import { say } from '@/lib/voice';
import { HELLO } from '@/components/NoelHello';

const SOUND_PAGES = ['/', '/story', '/play', '/try'];
const wantsStart = (path: string) => SOUND_PAGES.includes(path) || path.startsWith('/play/');

// Decided once, on the first look in the browser: had this visit been
// tapped already (a page reached by tapping a link) or not?
let freshVisit: boolean | null = null;
// Shown once per browser session (reviewer 2026-11-25): after the first
// "Tap to start!" a full page reload (a jump link, the browser's reload)
// doesn't show it again; the first tap anywhere then wakes sound by itself.
const SEEN_KEY = 'kailia_tap_started_v1';
function seenThisSession() {
  try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}
function isFresh() {
  if (freshVisit === null) {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    freshVisit = !ua?.hasBeenActive && !seenThisSession();
  }
  return freshVisit;
}
const noop = () => () => {};

// Other pop-ups that must wait until "Tap to start!" is gone (the "Your
// turn!" talking moment, Grok 2026-11-27: it hid underneath the overlay).
const startListeners = new Set<() => void>();
export const subscribeTapToStart = (l: () => void) => { startListeners.add(l); return () => { startListeners.delete(l); }; };
/** True while "Tap to start!" is (or is about to be) on screen. */
export function tapToStartShowing(): boolean {
  try { return isFresh() && wantsStart(location.pathname); } catch { return false; }
}

// A game can put its how-to card on the start screen (Kelvin 2026-12-10,
// Noel's Bowling: the instructions behind the overlay were dimmed and the
// button covered them). With a card the screen is Noel on top, the card fully
// readable, then the button under it, never over it.
let howTo: ReactNode = null;
const howToListeners = new Set<() => void>();
export function setTapToStartHowTo(card: ReactNode) {
  howTo = card;
  howToListeners.forEach(l => l());
}
const subscribeHowTo = (l: () => void) => { howToListeners.add(l); return () => { howToListeners.delete(l); }; };
const readHowTo = () => howTo;
const noHowTo = () => null;

function Note({ color, d }: { color: string; d: string }) {
  return (
    <svg width="22" height="24" viewBox="0 0 18 20" aria-hidden="true">
      <path d={d} fill={color} stroke="#3b2416" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export default function TapToStart() {
  const path = usePathname() ?? '';
  const fresh = useSyncExternalStore(noop, isFresh, () => false);
  const card = useSyncExternalStore(subscribeHowTo, readHowTo, noHowTo);
  const [closing, setClosing] = useState(false);
  const [gone, setGone] = useState(false);
  if (gone || !fresh || !wantsStart(path)) return null;
  // with a how-to card everything shares the screen height (an upright or a sideways phone)
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
  const noelSize = card ? Math.round(Math.max(64, Math.min(150, vh * 0.16))) : 150;
  const button = card ? Math.round(Math.max(120, Math.min(176, vh * 0.2))) : 176;

  const start = () => {
    if (closing) return;
    freshVisit = false;
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* fine */ }
    startListeners.forEach(l => l());
    setClosing(true);
    // On the front page, Noel says hi right away (this tap lets him talk).
    if (path === '/') say(HELLO);
    setTimeout(() => setGone(true), 380);
  };

  return (
    <div role="dialog" aria-label="Tap to start" onClick={start}
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center cursor-pointer select-none"
      style={{
        background: 'radial-gradient(120% 90% at 50% 45%, rgba(43,48,92,0.84) 0%, rgba(21,26,51,0.93) 70%)',
        opacity: closing ? 0 : 1, transition: 'opacity 0.35s ease-out',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}>
      {/* Noel waves above the button */}
      <div className="kp-hop mb-2" aria-hidden="true">
        <PandaSprite size={noelSize} expression="excited" />
      </div>
      {card && (
        <div data-tap-howto
          className="mx-4 mb-5 px-5 py-3 text-center font-bold leading-snug"
          style={{ maxWidth: 520, background: '#FFF7E6', color: '#1F2340', fontSize: 18, border: '3px solid #1F2340', borderRadius: '22px 6px 22px 6px', boxShadow: '5px 5px 0 #1F2340' }}>
          {card}
        </div>
      )}

      <div className="relative">
        {/* the big start button: glows, sends out ripples, music notes float up */}
        <span aria-hidden="true" className="kp-start-glow pointer-events-none absolute inset-0 rounded-full" />
        <span aria-hidden="true" className="kp-start-ripple pointer-events-none absolute inset-0 rounded-full" />
        <span aria-hidden="true" className="kp-start-ripple pointer-events-none absolute inset-0 rounded-full" style={{ animationDelay: '1s' }} />
        <button type="button" autoFocus onClick={e => { e.stopPropagation(); start(); }}
          className="relative grid place-items-center rounded-full text-center font-extrabold text-purple-950 outline-none active:scale-95 transition-transform"
          style={{
            width: button, height: button,
            background: 'radial-gradient(circle at 38% 30%, #FFF7C2 0%, #FDE047 38%, #F59E0B 100%)',
            border: '5px solid #fff',
            boxShadow: '0 10px 30px rgba(20,10,60,0.45), inset 0 -8px 16px rgba(180,83,9,0.35)',
          }}>
          <span className="flex flex-col items-center gap-1">
            <svg width={Math.round(button * 0.26)} height={Math.round(button * 0.26)} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5.5v13l10.5-6.5z" fill="#4C1D95" stroke="#4C1D95" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
            <span className="text-xl leading-tight">Tap to start!</span>
          </span>
        </button>
        <span aria-hidden="true" className="kp-taphint-note pointer-events-none absolute" style={{ top: -10, left: '18%' }}>
          <Note color="#FDE68A" d="M7 3v11.2A3.2 3.2 0 1 0 9 17V7.5l6-1.6V2z" />
        </span>
        <span aria-hidden="true" className="kp-taphint-note pointer-events-none absolute" style={{ top: -10, left: '66%', animationDelay: '1.1s' }}>
          <Note color="#C4B5FD" d="M8 2v12.2A3.2 3.2 0 1 0 10 17V6c2 0 4 1.2 4.6 3.4C15.4 5 12 3.4 10 2z" />
        </span>
        {/* Kelvin's pointing hand, tapping the button from the lower right */}
        <span aria-hidden="true" className="pointer-events-none absolute" style={{ right: -62, bottom: -58 }}>
          <span className="kp-taphint-tap block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pointer/hand.webp" alt="" width={104} height={104} draggable={false}
              style={{ filter: 'drop-shadow(0 6px 8px rgba(10,5,30,0.45))' }} />
          </span>
        </span>
      </div>
    </div>
  );
}
