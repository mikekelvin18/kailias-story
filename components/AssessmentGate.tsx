'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { DEMO_GAME_PATH, isDemoActive } from '@/lib/demo';
import { useAssessment } from '@/context/AssessmentContext';
import KailiaSprite from '@/components/characters/KailiaSprite';

// Shared gate for every child-facing content route (the world map, the
// quest library, printables) — used by each of their layout.tsx files.
// A child can't reach any quest or worksheet without an assessment on
// file for the active profile, so difficulty/adaptivity always has real
// data behind it instead of silently defaulting.
//
// This has to be duplicated per top-level route (not just /play/*)
// because Next.js layouts only nest within their own route tree —
// /activities and /printables are siblings of /play, not children of
// it, so wrapping only app/play/layout.tsx left them completely
// unprotected: the bottom nav's Quests/Print tabs could reach real
// content without ever passing through /setup.
// what a game's loading moment says (add a game here to give it its own)
const LOADING: Record<string, { title: string; hint: string }> = {
  '/play/noel-bowling': { title: "Noel's Bowling", hint: 'Getting the lane ready...' },
};

export default function AssessmentGate({ children }: { children: React.ReactNode }) {
  const { state, loaded } = useAssessment();
  const router = useRouter();
  const pathname = usePathname();
  // Try-before-sign-up: a family that tapped "Try one game first" on the
  // front page may play the one demo game. Nothing is saved (every store
  // is consent-gated and there is no consent yet); any other page sends
  // them back to the "liked it?" screen instead of the setup steps.
  const demo = loaded && !state.assessmentCompleted && isDemoActive();
  const demoAllowed = demo && pathname === DEMO_GAME_PATH;

  useEffect(() => {
    if (loaded && !state.assessmentCompleted && !demoAllowed) {
      router.replace(demo ? '/try' : '/setup');
    }
  }, [loaded, state.assessmentCompleted, router, demo, demoAllowed]);

  if (demoAllowed) {
    return (
      <>
        {children}
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 rounded-full pl-4 pr-1.5 py-1.5 shadow-lg text-sm font-bold whitespace-nowrap"
          style={{ background: 'rgba(255,255,255,0.96)', color: '#3B0764' }}>
          <span>Trying it out · nothing is saved</span>
          <Link href="/try" className="rounded-full px-3 py-1 text-white" style={{ background: '#7C3AED' }}>Done</Link>
        </div>
        <div className="kp-paper" aria-hidden="true" />
      </>
    );
  }

  if (!loaded || !state.assessmentCompleted) {
    // the moment before a game opens: never a bare screen (Kelvin 2026-12-10,
    // Noel's Bowling): the game's name, a turning star and what is getting ready
    const ready = LOADING[pathname ?? ''];
    return (
      <main data-loading className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center"
        style={{ background: 'linear-gradient(180deg, #7dd3fc 0%, #bae6fd 30%, #bef264 70%, #86efac 100%)' }}>
        {ready && <h1 className="ks-bubbly text-4xl font-extrabold" style={{ color: '#1F2340' }}>{ready.title}</h1>}
        <KailiaSprite size={150} expression="thinking" className="float" />
        <svg className="kp-loading-star" width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 1.8l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 16.7l-6.1 3.5 1.5-6.8L2.2 8.8l6.9-.7z" fill="#FDE047" stroke="#3b2416" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        <p className="text-lg font-bold" style={{ color: '#1F2340' }}>{ready?.hint ?? 'Getting ready...'}</p>
        <style>{`.kp-loading-star { animation: kp-loading-turn 1s linear infinite; } @keyframes kp-loading-turn { to { transform: rotate(360deg); } }`}</style>
      </main>
    );
  }

  return (
    <>
      {children}
      {/* hand-painted paper grain over every child-facing screen (globals.css) */}
      <div className="kp-paper" aria-hidden="true" />
    </>
  );
}
