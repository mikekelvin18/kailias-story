'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ageInMonths } from '@/lib/milestones';
import { useAssessment } from '@/context/AssessmentContext';
import KailiaAvatar from '@/components/KailiaAvatar';
import ChildAvatar from '@/components/characters/ChildAvatar';
import PandaSprite from '@/components/characters/PandaSprite';
import { ChildProfile, activeChild, childAgeYears } from '@/lib/family';
import StepGuide from '@/components/ui/StepGuide';
import { Sparkle } from '@/components/scenery/SkyDecor';

// COPPA: children never type personal information anywhere in the app.
// The child's nickname and birth month/year come from the profile the
// PARENT created in the Parent Zone (/family) after giving consent.

function getGroupForAge(age: number) {
  if (age === 0.5) return 'infant';
  if (age === 1)   return 'toddler';
  if (age <= 4)    return 'preschool';
  return 'schoolAge';
}

export default function SetupPage() {
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [preferParent, setPreferParent] = useState(false);
  const { setChildInfo, setAssessmentType } = useAssessment();
  const router = useRouter();

  useEffect(() => { setChild(activeChild()); setLoaded(true); }, []);

  const ageNum = child ? Math.min(childAgeYears(child), 12) : 0;
  const group = child ? getGroupForAge(ageNum) : null;
  const isYoung = group === 'infant' || group === 'toddler' || group === 'preschool';
  const willUseChecklist = isYoung || preferParent;

  const handleStart = () => {
    if (!child) return;
    setChildInfo(child.nickname, ageNum, ageInMonths(child.birthYear, child.birthMonth));
    const type = willUseChecklist ? 'checklist' : 'games';
    setAssessmentType(type);
    router.push(type === 'checklist' ? '/assessment/checklist' : '/assessment/games');
  };

  const pathLabel = () => {
    if (!group) return null;
    if (group === 'infant')    return { icon: '📋', text: 'Parent Questionnaire — Infant (6–11 months)', note: 'You answer on behalf of your baby, then a few questions about their senses. About 6 minutes.', color: '#A63D62' };
    if (group === 'toddler')   return { icon: '📋', text: 'Parent Questionnaire — Toddler (12–23 months)', note: 'You answer on behalf of your toddler, then a few questions about their senses. About 6 minutes.', color: '#B4541A' };
    if (group === 'preschool') return { icon: '📋', text: 'Parent Questionnaire — Preschool (2–4 years)', note: 'You answer for your child, then a few questions about their senses. About 7 minutes.', color: '#8A5A0B' };
    if (preferParent)          return { icon: '📋', text: 'Parent Questionnaire — School Age (5–12 years)', note: 'You answer on behalf of your child, then a few questions about their senses.', color: '#2E5B45' };
    return { icon: '🎮', text: 'Fun Placement Games — School Age (5–12 years)', note: 'Your child plays 4 short mini-games with Kailia (about 8 minutes), then you answer a few questions about their senses (about 3 minutes).', color: '#2E5B45' };
  };

  const path = pathLabel();

  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center px-4 py-10 relative"
      style={{ background: 'linear-gradient(180deg, #1F2340 0%, #1D3A33 100%)' /* deep night: white words stay well above 4.5:1 */ }}
    >
      {/* Drawn sparkles twinkling behind the card (no emoji art) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {[...Array(8)].map((_, i) => (
          <span key={i} className="absolute" style={{ left: `${(i*19+3)%92}%`, top: `${(i*29+5)%85}%` }}>
            <Sparkle size={14 + (i % 3) * 6} color={['#FFF3B0', '#FFFFFF', '#FDE68A'][i % 3]} style={{ animationDelay: `${i*0.4}s` }} />
          </span>
        ))}
      </div>

      <div className="relative z-10 max-w-lg w-full">
        <StepGuide step={loaded && !child ? 2 : 3} tone="dark" className="mb-6" />
        <div className="text-center mb-6">
          <div className="float inline-block mb-3"><KailiaAvatar size={80} /></div>
          <h1 className="ks-bubbly ks-wrap text-4xl mb-3">Ready for a quick skills check?</h1>
          <p className="text-amber-50 text-lg">It takes a few minutes, then the adventure begins.</p>
        </div>

        {loaded && !child && (
          /* No profile yet → grown-ups must set up first; the child types nothing */
          <div className="ks-panel p-7 text-center" style={{ boxShadow: '0 6px 0 var(--ks-lantern)' }}>
            <PandaSprite size={90} expression="thinking" className="mx-auto mb-2" />
            <h2 className="text-xl font-extrabold text-[#1F2340] mb-2">Grown-ups go first!</h2>
            <p className="text-sm text-[#4A4E69] mb-5">
              Before the adventure starts, a parent or guardian creates the family account and a
              little profile — it only takes a minute, and it keeps your child&apos;s information
              safe and in your hands.
            </p>
            <Link href="/family"
              className="ks-stamp px-10">
              👨‍👩‍👧 Go to the Parent Zone
            </Link>
          </div>
        )}

        {loaded && child && (
          <div className="ks-panel p-7" style={{ boxShadow: '0 6px 0 var(--ks-lantern)' }}>

            {/* The profile the parent created — nothing for the child to type */}
            <div className="flex items-center gap-3 p-4 mb-5" style={{ background: '#FDEBC8', border: '1.5px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)' }}>
              <ChildAvatar avatar={child.avatar} size={60} />
              <div className="flex-1">
                <p className="text-xl font-extrabold text-[#1F2340]">{child.nickname}</p>
                <p className="text-xs text-[#4A4E69]">
                  Adventure path: {group === 'infant' ? 'Infant' : group === 'toddler' ? 'Toddler' : group === 'preschool' ? 'Preschool' : 'School Age'}
                </p>
              </div>
              <Link href="/family" className="ks-link text-sm font-bold">change</Link>
            </div>

            {/* Live path preview */}
            {/* Kelvin 2026-12-09: say up front that this is the skills check, not the game yet,
                and that the grown-up helps the child answer */}
            <div data-check-first className="mb-5 p-4 text-left"
              style={{ background: '#FDEBC8', border: '1.5px dashed var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)' }}>
              <p className="ks-display text-lg font-bold text-[#1F2340]">This part isn&apos;t the game yet</p>
              <p className="text-[15px] leading-snug text-[#1F2340] mt-1">
                It&apos;s a short check so Kailia can start {child.nickname} on the right level.
                {group === 'schoolAge' && !preferParent
                  ? ' Please sit with your child: read each question aloud and let them tap their own answer, without giving hints. Some questions are hard on purpose, to find where your child is today, so it\'s fine to miss a few.'
                  : ' You answer the questions about your child. Just pick what your child usually does today; it\'s fine if many answers are "not yet".'}
                {' '}Kailia&apos;s world and the games open right after.
              </p>
            </div>

            {path && (
              <div className="mb-5 rounded-2xl p-4 bounce-in"
                style={{ background: 'var(--ks-cream)', border: '1.5px solid var(--ks-ink)', borderLeft: `8px solid ${path.color}`, borderRadius: 'var(--ks-leaf-sm)' }}>
                <p className="font-bold text-sm" style={{ color: path.color }}>
                  {path.icon} {path.text}
                </p>
                <p className="text-xs mt-1 text-[#4A4E69]">{path.note}</p>
              </div>
            )}

            {/* Parent preference — only visible for school age */}
            {group === 'schoolAge' && (
              <div className="mb-5 rounded-2xl p-4 cursor-pointer transition-all"
                style={{
                  background: preferParent ? '#FDEBC8' : 'var(--ks-cream)',
                  border: preferParent ? '2.5px solid var(--ks-ink)' : '1.5px dashed var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)',
                }}
                onClick={() => setPreferParent(p => !p)}>
                <div className="flex items-start gap-3">
                  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden className="flex-shrink-0 mt-0.5">
                    <rect x="2" y="2" width="24" height="24" rx="7" fill={preferParent ? '#F4AE3F' : '#FFF7E6'} stroke="#1F2340" strokeWidth="2.5" />
                    {preferParent && <path d="M8 14.5l4 4 8-9" fill="none" stroke="#1F2340" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
                  </svg>
                  <div>
                    <p className="font-bold text-[#1F2340] text-sm">My child prefers parent help</p>
                    <p className="text-xs text-[#4A4E69] mt-1">
                      Use a parent questionnaire instead of the child games. Great for shy kids or kids who need extra support.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <button
              onClick={handleStart}
              className="ks-stamp w-full" style={{ fontSize: 20, whiteSpace: "nowrap" }}>
              Start the skills check
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
