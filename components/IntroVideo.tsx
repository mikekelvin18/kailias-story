'use client';

// Kailia & Noel's intro cartoon (Kelvin 2026-12-08: "use that video as an
// intro"). It opens by itself once, the first time this device visits the
// front page, with a Skip button. After that a "Watch the story" button
// replays it whenever a child wants.
//
// Privacy: the only thing remembered is a device flag that the intro was
// seen (no child data, nothing leaves the device). Sound needs a tap on
// phones, so the intro waits on a big "Watch" button instead of
// autoplaying muted. App music pauses while it plays.

import { useEffect, useRef, useState } from 'react';
import { music } from '@/lib/music';
import { finishTapToStart } from '@/components/TapToStart';

export const INTRO_SEEN_KEY = 'kailia_intro_seen_v1';
const SRC = '/video/kailia-intro.mp4';
const POSTER = '/video/kailia-intro-poster.jpg';
// Upright phones get a tall cut of the same cartoon that fills the screen
// (Kelvin 2026-12-09: a small wide rectangle on a phone looked lost).
const TALL_SRC = '/video/kailia-intro-tall.mp4';
const TALL_POSTER = '/video/kailia-intro-tall-poster.jpg';
const TALL_QUERY = '(max-aspect-ratio: 3/4)';

const INK = '#1F2340';
const NIGHT = '#151A33';
const CREAM = '#FFF7E6';
const LANTERN = '#F4AE3F';
const LEAF = '22px 6px 22px 6px';

function seen(): boolean {
  try { return localStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch { return true; }
}
function markSeen() {
  try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* private mode: just show it again next time */ }
}

function IntroPlayer({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [tall] = useState(() => typeof window !== 'undefined' && window.matchMedia(TALL_QUERY).matches);

  const close = () => {
    markSeen();
    video.current?.pause();
    music().resume();
    finishTapToStart();
    onClose();
  };
  const play = () => {
    music().pause();
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    void v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); music().resume(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label="Kailia and Noel's story" data-testid="intro-video"
      className="fixed inset-0 z-[100] flex items-center justify-center" style={{ background: NIGHT }}>
      {/* The Watch button never sits on Kailia or Noel: below the picture on
          an upright phone, up in the treetops when the picture fills the screen. */}
      <style>{`
        .intro-play { left: 50%; transform: translateX(-50%); top: calc(50% + 28.125vw + 28px); }
        .intro-play.tall { top: auto; bottom: calc(7% + env(safe-area-inset-bottom)); }
        @media (min-aspect-ratio: 16/12) { .intro-play { top: 9%; } }
      `}</style>
      <video ref={video} src={tall ? TALL_SRC : SRC} poster={tall ? TALL_POSTER : POSTER} playsInline preload="metadata"
        onEnded={close} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)}
        data-tall={tall ? '1' : undefined}
        className={`w-full h-full ${tall ? 'object-cover' : 'object-contain'}`} />
      {!playing && (
        <button type="button" onClick={play} data-testid="intro-play"
          className={`intro-play ${tall ? 'tall ' : ''}absolute whitespace-nowrap flex items-center gap-3 text-2xl font-extrabold active:translate-y-1`}
          style={{ background: LANTERN, color: INK, border: `2.5px solid ${INK}`, borderRadius: LEAF,
            boxShadow: `0 6px 0 ${INK}`, padding: '16px 30px', minHeight: 64 }}>
          <svg width="22" height="24" viewBox="0 0 22 24" aria-hidden="true"><path d="M2 2 L20 12 L2 22 Z" fill={INK} /></svg>
          Watch Kailia&apos;s story
        </button>
      )}
      <button type="button" onClick={close} data-testid="intro-skip"
        className="absolute text-lg font-bold active:translate-y-0.5"
        style={{ top: 'calc(16px + env(safe-area-inset-top))', right: 16, background: CREAM, color: INK,
          border: `2px solid ${INK}`, borderRadius: LEAF, boxShadow: `0 4px 0 ${INK}`, padding: '10px 22px', minHeight: 48 }}>
        Skip
      </button>
    </div>
  );
}

/** Opens the intro once per device (not for test robots, unless ?intro=1). */
export function IntroOnFirstOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get('intro') === '1';
    const robot = typeof navigator !== 'undefined' && navigator.webdriver;
    if (forced || (!robot && !seen())) setOpen(true);
  }, []);
  return open ? <IntroPlayer onClose={() => setOpen(false)} /> : null;
}

/** "Watch the story" button: replays the intro any time. `compact` is a small
 *  stacked button that sits beside the characters without moving the page. */
export function WatchStoryButton({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid="watch-story" aria-label="Watch the story"
        className={`${compact ? 'flex flex-col items-center gap-1 text-[13px] leading-tight' : 'inline-flex items-center gap-2'} font-bold active:translate-y-0.5 ${className}`}
        style={{ background: CREAM, color: INK, border: `2px solid ${INK}`, borderRadius: compact ? '16px 5px 16px 5px' : LEAF,
          boxShadow: `0 4px 0 ${INK}`, padding: compact ? '8px 8px 7px' : '10px 22px', minHeight: 48, width: compact ? 78 : undefined }}>
        <svg width={compact ? 20 : 16} height={compact ? 22 : 18} viewBox="0 0 22 24" aria-hidden="true"><path d="M2 2 L20 12 L2 22 Z" fill={INK} /></svg>
        {compact ? <span>Watch the story</span> : 'Watch the story'}
      </button>
      {open && <IntroPlayer onClose={() => setOpen(false)} />}
    </>
  );
}
