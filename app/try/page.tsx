'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import KailiaSprite from '@/components/characters/KailiaSprite';
import PandaSprite from '@/components/characters/PandaSprite';
import LivingSky from '@/components/scenery/LivingSky';
import { DEMO_GAME_PATH, isDemoActive, startDemo } from '@/lib/demo';
import { useAssessment } from '@/context/AssessmentContext';

// "Try one game first": a family can play Firefly Catch before signing
// up or agreeing to anything. Coming back here after playing, the page
// asks whether they'd like the whole adventure.
export default function TryPage() {
  const router = useRouter();
  const { state, loaded } = useAssessment();
  const [played, setPlayed] = useState(false);

  useEffect(() => {
    // already set up? the real map is the better place to be
    if (loaded && state.assessmentCompleted) { router.replace('/play'); return; }
    setPlayed(isDemoActive()); // eslint-disable-line react-hooks/set-state-in-effect
  }, [loaded, state.assessmentCompleted, router]);

  const play = () => { startDemo(); router.push(DEMO_GAME_PATH); };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden text-center"
      style={{ background: 'linear-gradient(180deg, #1F2340 0%, #1D3A33 100%)' }}>
      <LivingSky mood="night" placement="absolute" opacity={0.6} />
      <div className="relative z-10 max-w-md w-full">
        <div className="relative flex items-end justify-center gap-1 mb-6" style={{ minHeight: 140 }}>
          {/* a lantern-lit patch of ground so they stand, never float */}
          <span aria-hidden className="absolute left-1/2 -translate-x-1/2 rounded-[50%]"
            style={{ bottom: -8, width: 260, height: 24, background: 'radial-gradient(closest-side, rgba(244,174,63,0.5), rgba(244,174,63,0))' }} />
          <KailiaSprite size={110} expression={played ? 'celebrating' : 'happy'} />
          <PandaSprite size={120} expression={played ? 'excited' : 'happy'} />
        </div>

        {!played ? (
          <>
            <h1 className="ks-bubbly ks-wrap text-4xl">Try a game with Kailia</h1>
            <p className="text-lg text-amber-50 mt-3">
              Help Kailia catch fireflies to light her lantern. No sign-up, and nothing is saved.
            </p>
            <button onClick={play}
              className="ks-stamp mt-7 w-full sm:w-auto px-12" style={{ boxShadow: '0 6px 0 #0c0f22' }}>
              Play Firefly Catch →
            </button>
          </>
        ) : (
          <>
            <h1 className="ks-bubbly ks-wrap text-4xl">Want the whole adventure?</h1>
            <p className="text-lg text-amber-50 mt-3">
              Six lands, a daily pet friend, and a clear picture of how your child is growing.
              A grown-up sets it up in about a minute.
            </p>
            <Link href="/story"
              className="ks-stamp mt-7 w-full" style={{ boxShadow: '0 6px 0 #0c0f22' }}>
              Start the adventure →
            </Link>
            <button onClick={play}
              className="ks-stamp ks-stamp-paper mt-4 w-full" style={{ boxShadow: '0 5px 0 #0c0f22' }}>
              Play again
            </button>
          </>
        )}
        <p className="mt-6 text-sm">
          <Link href="/" className="ks-link font-bold text-amber-50">← Front page</Link>
        </p>
      </div>
    </main>
  );
}
