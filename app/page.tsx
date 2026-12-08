'use client';

import Link from 'next/link';
import NoelHello from '@/components/NoelHello';
import { useAssessment } from '@/context/AssessmentContext';
import { SETUP_STEPS } from '@/components/ui/StepGuide';

// The front page, in the app's own "Lantern & Paper" look (app/identity.css):
// a painted night forest leads, the title is set like a storybook cover, and
// everything a parent needs to read sits on paper below, separated by ink
// rules instead of white cards.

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

  return (
    <main className="min-h-screen flex flex-col" style={{ background: 'var(--ks-paper)', color: 'var(--ks-ink)' }}>
      {/* ── The painting leads: Kailia's night forest, lanterns lit ── */}
      <section className="relative overflow-hidden" style={{ minHeight: 'min(640px, 78svh)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/backdrops/forest-path.webp" alt="" aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: '50% 70%' }} />
        {/* night ink at the top so the title reads, clear over the path */}
        <div aria-hidden="true" className="absolute inset-0"
          style={{ background: 'linear-gradient(180deg, rgba(21,26,51,0.86) 0%, rgba(21,26,51,0.55) 34%, rgba(21,26,51,0) 58%)' }} />

        <div className="relative z-10 mx-auto w-full max-w-xl px-4 pt-12 sm:pt-16 text-center">
          {/* the name as a bubbly sticker on one line; letters bounce in */}
          <h1 className="ks-bubbly" style={{ fontSize: 'clamp(42px, 12.4vw, 76px)' }} aria-label="Kailia's Story">
            {Array.from('Kailia\u2019s Story').map((ch, i) => (
              <span key={i} aria-hidden="true" className={ch === ' ' ? '' : 'gf-letter'}
                style={{ animationDelay: `${0.05 * i}s` }}>{ch === ' ' ? '\u00a0' : ch}</span>
            ))}
          </h1>
          <p className="ks-text mx-auto mt-5 max-w-[20rem] text-[18px] leading-[1.45]" style={{ color: 'rgba(255,247,230,0.94)' }}>
            A magical adventure that grows with your child.
          </p>
          <p className="ks-text mt-2 text-[15px] font-medium" style={{ color: 'var(--ks-lantern)' }}>
            For ages 6 months to 12 years
          </p>
        </div>

        {/* Kailia and Noel on the forest path; a tap and Noel says hi */}
        <div className="relative z-10 mt-6 flex justify-center pb-6">
          <NoelHello />
        </div>

        {/* torn paper edge where the painting meets the page */}
        <svg className="ks-tear absolute bottom-0 left-0" viewBox="0 0 390 26" preserveAspectRatio="none" aria-hidden="true">
          <path fill="currentColor" d="M0 14 L18 9 L31 15 L52 7 L70 13 L88 6 L109 14 L127 10 L149 16 L166 8 L188 13 L207 5 L226 12 L247 9 L262 15 L284 7 L303 13 L322 8 L341 15 L360 9 L377 13 L390 8 V26 H0 Z" />
        </svg>
      </section>

      {/* ── On paper: the one action, then the story for grown-ups ── */}
      <section className="relative mx-auto w-full max-w-xl px-6 pt-4">
        <Link href={returning ? '/play' : '/story'} className="ks-stamp w-full">
          {returning ? `Continue${state.childName ? ` with ${state.childName}` : ' the adventure'}` : 'Start the adventure'}
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M10.5 4.5 16 10l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
        {!returning ? (
          <p className="ks-text mt-5 text-[16px]" style={{ color: 'var(--ks-ink-2)' }}>
            Not sure yet?<br /><Link href="/try" className="ks-link whitespace-nowrap" style={{ color: 'var(--ks-ink)' }}>Try one game first, no sign-up</Link>
          </p>
        ) : (
          <p className="ks-text mt-5 text-[16px]" style={{ color: 'var(--ks-ink-2)' }}>
            Welcome back! Kailia and Noel saved your place on the map.
          </p>
        )}

        {/* three short chapters, set like a book: numeral, title, a line */}
        <h2 className="ks-display mt-14 text-[34px] font-semibold">How it works</h2>
        <ol className="mt-5">
          {CHAPTERS.map((c, i) => (
            <li key={c.title} className={`flex gap-5 py-5 ${i ? 'ks-rule' : ''}`}>
              <span className="ks-numeral w-8 shrink-0 text-right" aria-hidden="true">{i + 1}</span>
              <div>
                <p className="ks-display text-[23px] font-semibold">{c.title}</p>
                <p className="ks-text mt-1.5 text-[16px] leading-[1.55]" style={{ color: 'var(--ks-ink-2)' }}>{c.text}</p>
              </div>
            </li>
          ))}
        </ol>

        {/* the promise to parents, as a quiet pull-quote, not a box */}
        <blockquote className="mt-10 pl-5" style={{ borderLeft: '4px solid var(--ks-moss)' }}>
          <p className="ks-display text-[24px] font-medium italic leading-[1.25]" style={{ color: 'var(--ks-moss)' }}>
            It never feels like a test to your child.
          </p>
          <p className="ks-text mt-3 text-[15px] leading-[1.6]" style={{ color: 'var(--ks-ink-2)' }}>
            Activities are inspired by child development research and checked against everyday
            milestones. Everything stays on this device.
          </p>
        </blockquote>

        {!returning && (
          <p className="ks-text mt-10 text-[14px] leading-[1.7]" style={{ color: 'var(--ks-ink-2)' }} aria-label="How setup goes">
            Free to start. Setup takes about a minute:{' '}
            {SETUP_STEPS.map((s, i) => (
              <span key={s.label}>
                <span className="whitespace-nowrap" style={{ color: 'var(--ks-ink)', fontWeight: 600 }}>{s.label}</span>{i < SETUP_STEPS.length - 1 ? ', ' : '.'}
              </span>
            ))}
          </p>
        )}
      </section>

      {/* ── Footer on night ink; bottom room so the sound button never sits on a link ── */}
      <footer className="mt-16 w-full" style={{ background: 'var(--ks-night)', color: 'var(--ks-cream)' }}>
        <div className="mx-auto max-w-xl px-6 pt-8 ks-text text-[15px] flex flex-wrap gap-x-6 gap-y-3"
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
