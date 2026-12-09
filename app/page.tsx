'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import LivingSky from '@/components/scenery/LivingSky';
import { FRONT_SCENES, sceneY, type SkyPhase } from '@/lib/frontScene';
import NoelHello from '@/components/NoelHello';
import { IntroOnFirstOpen, WatchStoryButton } from '@/components/IntroVideo';
import { useAssessment } from '@/context/AssessmentContext';
import { SETUP_STEPS } from '@/components/ui/StepGuide';

// The front page, in the app's own "Lantern & Paper" look (app/identity.css).
// Kelvin 2026-12-08: Kailia and Noel stand in a painted scene that follows
// the clock (night forest after dark, sunny meadow in the daytime), every
// word is centered, and the whole page keeps the drifting cloud silhouettes
// with the boxes floating on them.

/** Daytime is 6 am to 6 pm on this device's own clock. `?sky=day|night`
 *  forces one (for checking both looks). */
function useSkyPhase(): SkyPhase | null {
  const [phase, setPhase] = useState<SkyPhase | null>(null);
  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get('sky');
    const h = new Date().getHours();
    const next = forced === 'day' || forced === 'night' ? forced : (h >= 6 && h < 18 ? 'day' : 'night');
    const t = setTimeout(() => setPhase(next), 0);
    return () => clearTimeout(t);
  }, []);
  return phase;
}

/** Where the painted ground is on this screen right now, in px from the top. */
function useGroundY(phase: SkyPhase | null): { feet: number; compact: boolean; scale: number } | null {
  const [g, setG] = useState<{ feet: number; compact: boolean; scale: number } | null>(null);
  useEffect(() => {
    if (!phase) return;
    const s = FRONT_SCENES[phase];
    const measure = () => {
      const vw = window.innerWidth, vh = window.innerHeight;
      // characters grow with the painting (same size against the trees on a
      // phone or a big screen), but never taller than a quarter of the screen
      const drawn = s.height * Math.max(vw / s.width, vh / s.height);
      const kailia = Math.min(drawn * 0.123, vh * 0.26);
      setG({ feet: Math.round(sceneY(s.ground, vw, vh, s)), compact: vh < 600, scale: vh < 600 ? 0.75 : Math.max(0.7, kailia / 104) });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [phase]);
  return g;
}

// What a parent gets, told as three short chapters.
const CHAPTERS = [
  { title: 'Your child plays', text: 'Short story quests with Kailia and Noel across six magical lands.' },
  { title: 'You see how they grow', text: 'Quiet check-ins on hands, words, numbers, senses and memory, in plain language.' },
  { title: 'You play together', text: 'Noel suggests tiny real-world quests for the two of you, about five minutes a day.' },
];

export default function LandingPage() {
  // A family that already finished setup goes straight back to the map
  // instead of being sent through the story intro again.
  const { state, loaded } = useAssessment();
  const returning = loaded && state.assessmentCompleted;
  const phase = useSkyPhase();
  const scene = FRONT_SCENES[phase ?? 'night'];
  const ground = useGroundY(phase);
  // once the boxes scroll up over the scene, Kailia and Noel step out of view
  // (no feet peeking out between the boxes)
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 80);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <main className="min-h-screen flex flex-col relative text-center" data-sky={phase ?? ''}
      style={{ background: '#151A33', color: 'var(--ks-ink)' }}>
      {/* ── The painting is the background of the WHOLE page (Kelvin 2026-12-08):
          it stays put while the page scrolls over it, like the Parent Zone's
          sky, with soft cloud silhouettes drifting across it ── */}
      <div aria-hidden="true" className="fixed inset-0" style={{ background: '#151A33', zIndex: 0 }}>
        {phase && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={scene.painting} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: `50% ${scene.posY * 100}%` }} />
        )}
        <div className="absolute inset-0" style={{ background: scene.veil }} />
      </div>
      {/* Kailia & Noel's cartoon intro: opens once on a device's first visit. */}
      <IntroOnFirstOpen />
      {/* clouds only in the painted sky, never drifting over the grass */}
      {phase && <div aria-hidden="true" className="fixed inset-0 pointer-events-none"
        style={{ zIndex: 0, WebkitMaskImage: 'linear-gradient(180deg, #000 0%, #000 22%, transparent 38%)', maskImage: 'linear-gradient(180deg, #000 0%, #000 22%, transparent 38%)' }}>
        <LivingSky mood={phase} placement="absolute" opacity={phase === 'day' ? 0.55 : 0.35} />
      </div>}

      {/* Kailia and Noel STAND on the painted path: their feet sit on the
          picture's ground line for this screen size (lib/frontScene.ts), and
          they stay there while the boxes scroll up over the scene. */}
      {ground && (
        <div className="fixed inset-x-0 flex justify-center pointer-events-none" data-front-cast=""
          style={{ zIndex: 5, top: 0, height: ground.feet, opacity: scrolled ? 0 : 1, transition: 'opacity 0.3s', visibility: scrolled ? 'hidden' : 'visible' }}>
          <div className="pointer-events-auto self-end" data-ground-feet={ground.feet}>
            <NoelHello scale={ground.scale} />
          </div>
        </div>
      )}

      {/* ── The name, over the sky; the page content starts just under their feet ── */}
      <section className="relative z-10 pointer-events-none" style={{ height: ground ? ground.feet + 20 : 'min(620px, 74svh)' }}>

        <div className="relative z-10 mx-auto w-full max-w-xl px-4 pt-12 sm:pt-16">
          {/* the name as a bubbly sticker on one line; letters bounce in */}
          <h1 className="ks-bubbly pointer-events-auto" style={{ fontSize: 'clamp(42px, 12.4vw, 76px)' }} aria-label="Kailia's Story">
            {Array.from('Kailia\u2019s Story').map((ch, i) => (
              <span key={i} aria-hidden="true" className={ch === ' ' ? '' : 'gf-letter'}
                style={{ animationDelay: `${0.05 * i}s` }}>{ch === ' ' ? '\u00a0' : ch}</span>
            ))}
          </h1>
          {/* the promise on a small floating slip, readable over any painting */}
          {!ground?.compact && <div className="ks-panel ks-float pointer-events-auto mx-auto mt-5 max-w-[20rem] px-4 py-3" style={{ animationDuration: '6s' }}>
            <p className="ks-text text-[17px] font-medium leading-[1.4]" style={{ color: 'var(--ks-ink)' }}>
              A magical adventure that grows with your child.
            </p>
            <p className="ks-text mt-1 text-[14px] font-semibold" style={{ color: '#B5651A' }}>
              {/* a returning family hears "welcome back" up here, clear of the sound button */}
              {returning ? 'Welcome back! Kailia and Noel saved your place.' : 'For ages 6 months to 12 years'}
            </p>
          </div>}
        </div>
      </section>

      {/* ── Below the painting: the same sky, everything centered, boxes floating ── */}
      <section className="relative z-10 mx-auto w-full max-w-xl px-5 pt-8">
        <Link href={returning ? '/play' : '/story'} className="ks-stamp w-full">
          {returning ? `Continue${state.childName ? ` with ${state.childName}` : ' the adventure'}` : 'Start the adventure'}
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M10.5 4.5 16 10l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
        {!returning && (
          <Link href="/try" className="ks-stamp ks-stamp-paper mt-4 w-full">Try one game first, no sign-up</Link>
        )}
        {/* Replays Kailia & Noel's intro cartoon any time. */}
        <WatchStoryButton className="mt-4" />

        {/* three short chapters, each a floating box: numeral, title, a line */}
        <h2 className="ks-bubbly mt-14 text-[38px]" style={{ letterSpacing: '0.01em', WebkitTextStroke: '6px var(--ks-ink)', textShadow: '0 4px 0 var(--ks-ink)' }}>How it works</h2>
        <ol className="mt-6 grid gap-5 sm:grid-cols-3">
          {CHAPTERS.map((c, i) => (
            <li key={c.title} className="ks-panel ks-float px-5 pt-4 pb-5" style={{ animationDelay: `${i * 0.6}s` }}>
              <span className="ks-numeral block" aria-hidden="true">{i + 1}</span>
              <p className="ks-display mt-1 text-[23px] font-semibold" style={{ color: 'var(--ks-ink)' }}>{c.title}</p>
              <p className="ks-text mt-1.5 text-[16px] leading-[1.55]" style={{ color: 'var(--ks-ink-2)' }}>{c.text}</p>
            </li>
          ))}
        </ol>

        {/* the promise to parents, its own floating box */}
        <div className="ks-panel ks-float mt-6 px-5 py-5" style={{ animationDelay: '1.8s', borderColor: 'var(--ks-moss)', boxShadow: '0 5px 0 var(--ks-moss)' }}>
          <p className="ks-display text-[23px] font-bold leading-[1.25]" style={{ color: 'var(--ks-moss)' }}>
            It never feels like a test to your child.
          </p>
          <p className="ks-text mt-3 text-[15px] leading-[1.6]" style={{ color: 'var(--ks-ink-2)' }}>
            Activities are inspired by child development research and checked against everyday
            milestones. Everything stays on this device.
          </p>
        </div>

        {!returning && (
          <p className="ks-panel ks-float ks-text mt-6 px-4 py-3 text-[14px] leading-[1.7]" style={{ color: 'var(--ks-ink-2)', animationDelay: '2.4s' }} aria-label="How setup goes">
            Free to start. Setup takes about a minute:<br />
            {SETUP_STEPS.map((s, i) => (
              <span key={s.label}>
                <span className="whitespace-nowrap" style={{ color: 'var(--ks-ink)', fontWeight: 600 }}>{s.label}</span>{i < SETUP_STEPS.length - 1 ? ', ' : '.'}
              </span>
            ))}
          </p>
        )}
      </section>

      {/* ── Footer on night ink; bottom room so the sound button never sits on a link ── */}
      <footer className="relative z-10 mt-16 w-full" style={{ background: 'var(--ks-night)', color: 'var(--ks-cream)' }}>
        <div className="mx-auto max-w-xl px-6 pt-8 ks-text text-[15px] flex flex-wrap justify-center gap-x-6 gap-y-3"
          style={{ paddingBottom: 'calc(80px + env(safe-area-inset-bottom))' }}>
          <Link href="/family" className="ks-link py-1">Parent Zone</Link>
          <Link href="/privacy" className="py-1 underline underline-offset-4" style={{ opacity: 0.8 }}>Privacy Policy</Link>
          <Link href="/retention" className="py-1 underline underline-offset-4" style={{ opacity: 0.8 }}>Data Retention</Link>
          <Link href="/about" className="py-1 underline underline-offset-4" style={{ opacity: 0.8 }}>About</Link>
        </div>
      </footer>
    </main>
  );
}
