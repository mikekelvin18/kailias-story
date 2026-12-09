'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAssessment } from '@/context/AssessmentContext';
import type { AgeGroup, SensoryScores } from '@/context/AssessmentContext';
import StepGuide from '@/components/ui/StepGuide';

// Internal framework: Dunn's Sensory Processing Model (published academic theory)
// Questions are original; patterns align with Dunn's 4-quadrant model
// We call this "Sensory Style Profile" — not "Sensory Profile" (licensed tool)

type SensoryAnswer = 'often' | 'sometimes' | 'rarely' | null;
const SCORE: Record<string, number> = { often: 2, sometimes: 1, rarely: 0 };

interface SensoryPattern {
  key: keyof SensoryScores;
  label: string;
  emoji: string;
  color: string;
  light: string;
  tagline: string;
}

const PATTERNS: SensoryPattern[] = [
  { key: 'lowRegistration', label: 'Noticing Things',    emoji: '😌', color: '#6B7280', light: '#F9FAFB', tagline: 'How easily does your child notice what\'s happening around them?' },
  { key: 'seeking',         label: 'Craving Input',      emoji: '🎢', color: '#3B82F6', light: '#EFF6FF', tagline: 'Does your child actively look for more sensory experiences?' },
  { key: 'sensitive',       label: 'Noticing Too Much',  emoji: '🌊', color: '#A63D62', light: '#F7E1E8', tagline: 'Does your child notice or get bothered by sensory things others miss?' },
  { key: 'avoiding',        label: 'Avoiding Input',     emoji: '🛡️', color: '#D97706', light: '#FFFBEB', tagline: 'Does your child actively move away from sensory experiences?' },
];

// Age-calibrated questions — 3 per pattern
// infant = 6-11mo, youngChild = 12mo-4yr, older = 5-12yr
const QUESTIONS: Record<keyof SensoryScores, Record<string, string[]>> = {
  lowRegistration: {
    infant: [
      'My baby doesn\'t seem to notice when touched lightly on their back or feet.',
      'My baby appears unaware of a wet or dirty diaper for long periods.',
      'My baby doesn\'t react to mild bumps or gentle falls.',
    ],
    youngChild: [
      'My child doesn\'t notice when their face or hands are messy after eating.',
      'My child seems unaware of cuts or scrapes until someone points them out.',
      'My child often misses what you say unless you\'re right in front of them.',
    ],
    older: [
      'My child doesn\'t notice when their name is called from a short distance.',
      'My child seems unaware of messy hands, face, or dishevelled clothing.',
      'My child often misses instructions and needs them repeated several times.',
    ],
  },
  seeking: {
    infant: [
      'My baby constantly mouths toys, clothing, or their own hands.',
      'My baby loves being bounced, spun, or moved vigorously and always wants more.',
      'My baby bangs toys repeatedly to create sounds or strong sensations.',
    ],
    youngChild: [
      'My child constantly moves, climbs, jumps, or spins even in calm situations.',
      'My child touches everything and everyone around them.',
      'My child seeks out very loud sounds, fast movement, or rough play.',
    ],
    older: [
      'My child constantly fidgets, moves, or touches things during quiet activities.',
      'My child seeks out intense activities — crashing, spinning, or very loud music.',
      'My child touches objects and people around them, often without realising.',
    ],
  },
  sensitive: {
    infant: [
      'My baby startles easily at sounds that don\'t bother other babies.',
      'My baby becomes fussy or distressed in bright lights or busy environments.',
      'My baby is very difficult to soothe once upset.',
    ],
    youngChild: [
      'My child gets upset by sudden noises (vacuum cleaner, hand dryer, sirens).',
      'My child is easily overwhelmed in busy, noisy places like malls or parties.',
      'My child notices smells, sounds, or textures that others don\'t seem to notice.',
    ],
    older: [
      'My child is easily distracted by background noises (fans, conversations, traffic).',
      'My child becomes overwhelmed in crowded or noisy environments.',
      'My child notices sensory details others miss — specific smells, light changes, textures.',
    ],
  },
  avoiding: {
    infant: [
      'My baby resists being touched or held by unfamiliar people.',
      'My baby cries or protests during routine care like hair washing or nail cutting.',
      'My baby rejects certain food textures or bottle types.',
    ],
    youngChild: [
      'My child avoids messy play like finger painting, sand, or play-doh.',
      'My child covers their ears for sounds that don\'t seem to bother others.',
      'My child refuses certain food textures or clothing (tags, seams, specific fabrics).',
    ],
    older: [
      'My child avoids messy activities like art projects, cooking, or outdoor play in mud.',
      'My child covers ears or leaves the room for sounds that don\'t bother others.',
      'My child is very particular about clothing textures, tags, or how things feel on skin.',
    ],
  },
};

function getAgeKey(group: AgeGroup): string {
  if (group === 'infant') return 'infant';
  if (group === 'toddler' || group === 'preschool') return 'youngChild';
  return 'older';
}

export default function SensoryPage() {
  const { state, setSensoryScore, completeSensory } = useAssessment();
  const router = useRouter();
  const ageKey = getAgeKey(state.ageGroup);

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<keyof SensoryScores, (SensoryAnswer)[]>>(
    { lowRegistration: [null,null,null], seeking: [null,null,null], sensitive: [null,null,null], avoiding: [null,null,null] }
  );

  const pattern  = PATTERNS[step];
  const qs       = QUESTIONS[pattern.key][ageKey];
  const pAnswers = answers[pattern.key];
  const allDone  = pAnswers.every(a => a !== null);
  const isLast   = step === PATTERNS.length - 1;

  const setAnswer = (qi: number, val: SensoryAnswer) =>
    setAnswers(prev => ({ ...prev, [pattern.key]: prev[pattern.key].map((a,i) => i === qi ? val : a) }));

  const handleNext = () => {
    const score = pAnswers.reduce((s, a) => s + (a ? SCORE[a] : 0), 0);
    setSensoryScore(pattern.key, score);
    if (isLast) {
      completeSensory();
      router.push('/results');
    } else {
      setStep(s => s + 1);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-start px-4 py-10" style={{ background: 'var(--ks-paper)' }}>
      <div className="max-w-2xl w-full">
        <StepGuide step={3} className="mb-6" />

        {/* Header */}
        <div className="text-center mb-6">
          <div className="float inline-block mb-2">
            <span style={{ fontSize: 56 }} aria-hidden="true">🧠</span>
          </div>
          <br />
          <p className="inline-block text-sm font-bold text-[#1F2340] px-3 py-1 mb-3" style={{ background: '#FDEBC8', border: '1.5px dashed #1F2340', borderRadius: '14px 4px 14px 4px' }}>
            👪 For a grown-up · last part · about 3 minutes
          </p>
          <h1 className="ks-display text-3xl font-bold text-[#1F2340]">How {state.childName || 'your child'} senses the world</h1>
          <p className="text-[#1F2340] text-base mt-2 max-w-md mx-auto">
            How a child handles sounds, touch, movement and busy places shapes how they play,
            learn and stay calm, so this part matters a lot. Answer from what you usually see.
          </p>
        </div>

        {/* Pattern progress */}
        <div className="flex gap-2 mb-6">
          {PATTERNS.map((p, i) => (
            <div key={p.key} className="flex-1 h-3 rounded-full transition-all"
              style={{ background: i <= step ? '#F4AE3F' : '#EBDFC8' }} />
          ))}
        </div>

        {/* Pattern card */}
        <div className="ks-panel p-6 sm:p-7 mb-6" style={{ borderLeft: `10px solid ${pattern.color}` }}>

          <div className="flex items-center gap-3 mb-1">
            <span style={{ fontSize: 40 }}>{pattern.emoji}</span>
            <div>
              <h2 className="ks-display text-2xl font-bold text-[#1F2340]">
                {pattern.label}
              </h2>
              <p className="text-[#4A4E69] text-sm">{pattern.tagline}</p>
            </div>
          </div>

          <div className="mt-5 p-3 mb-5 text-sm font-semibold text-[#1F2340]"
            style={{ background: '#FDEBC8', borderRadius: '14px 4px 14px 4px' }}>
            For each statement, choose how often this describes your child:
          </div>

          <div className="space-y-5">
            {qs.map((q, qi) => (
              <div key={qi} className="p-4"
                style={{ background: '#FFFDF7', border: `2px solid ${pAnswers[qi] ? '#1F2340' : 'rgba(31,35,64,0.3)'}`, borderRadius: '16px 5px 16px 5px' }}>
                <p className="text-[#1F2340] font-semibold text-base mb-3">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold mr-2"
                    style={{ background: '#1F2340' }}>
                    {qi + 1}
                  </span>
                  {q}
                </p>
                <div className="flex gap-2">
                  {[
                    { val: 'often' as SensoryAnswer,     label: '🔴 Often',     bg: '#F4AE3F', border: '#1F2340', text: '#1F2340' },
                    { val: 'sometimes' as SensoryAnswer, label: '🟡 Sometimes', bg: '#F4AE3F', border: '#1F2340', text: '#1F2340' },
                    { val: 'rarely' as SensoryAnswer,    label: '🟢 Rarely',    bg: '#F4AE3F', border: '#1F2340', text: '#1F2340' },
                  ].map(opt => (
                    <button key={opt.val}
                      onClick={() => setAnswer(qi, opt.val)}
                      className="flex-1 min-h-[48px] py-2.5 px-1 font-bold text-[15px] transition-transform active:translate-y-0.5"
                      style={{
                        background: pAnswers[qi] === opt.val ? opt.bg : '#FFF7E6', borderRadius: '14px 4px 14px 4px',
                        border: `2px solid ${pAnswers[qi] === opt.val ? opt.border : 'rgba(31,35,64,0.3)'}`,
                        color: pAnswers[qi] === opt.val ? opt.text : '#1F2340',
                      }}>
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Disclaimer */}
        <p className="text-center text-[#4A4E69] text-xs mb-5">
          Based on sensory processing theory and developmental science research.
          This is a profile tool, not a clinical diagnosis.
        </p>

        {/* Next button */}
        <div className="text-center">
          <button onClick={handleNext} disabled={!allDone}
            className="ks-stamp px-10 disabled:opacity-40 disabled:cursor-not-allowed"
            style={allDone ? undefined : { background: '#EBDFC8', boxShadow: 'none' }}>
            {isLast ? 'See My Sensory Profile! 🎉' : 'Next part →'}
          </button>
          {!allDone && <p className="text-[#4A4E69] text-sm mt-3">Answer all 3 questions to continue</p>}
        </div>

        <p className="text-center text-[#4A4E69] text-sm font-semibold mt-4">
          Part {step + 1} of {PATTERNS.length} • {pattern.label}
        </p>
      </div>
    </main>
  );
}
