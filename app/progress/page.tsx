'use client';

import ResultsDisclaimer from '@/components/ui/ResultsDisclaimer';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAssessment } from '@/context/AssessmentContext';
import { activeChild } from '@/lib/family';
import { DOMAIN_META, domainSummaries, allReportEntries, DomainSummary, ReportEntry } from '@/lib/activities';
import { loadCustomTasks, CustomTask } from '@/lib/customTasks';
import BottomNav from '@/components/BottomNav';
import BackButton from '@/components/ui/BackButton';
import { COMPARISON_TEXT, type MilestoneDomain } from '@/lib/milestones';
import PlayLog from '@/components/ui/PlayLog';
import StrengthsView, { ParentNotes } from '@/components/ui/StrengthsView';
import AgeCard from '@/components/ui/AgeCard';
import { gameSummaries, type GameSummary } from '@/lib/gameSummary';

// ─── Progress Report ───────────────────────────────────────────────────────
// A parent-facing, printable rollup for handing to a child's care team
// (OT/PT/SLP, teacher, pediatrician) — built entirely from data the
// family already has (the initial assessment + the daily one-tap
// reports), never anything new collected just for this page.

export default function ProgressReportPage() {
  const { state, loaded, domainRange, domainComparison, primarySensoryPattern, sensoryPatternDescription } = useAssessment();
  const [child, setChild] = useState<ReturnType<typeof activeChild>>(null);
  const [summaries, setSummaries] = useState<DomainSummary[]>([]);
  const [entries, setEntries] = useState<ReportEntry[]>([]);
  const [customTasks, setCustomTasks] = useState<CustomTask[]>([]);
  const [games, setGames] = useState<GameSummary[]>([]);
  // the printed report shows the Details section opened
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const on = () => setPrinting(true), off = () => setPrinting(false);
    window.addEventListener('beforeprint', on); window.addEventListener('afterprint', off);
    return () => { window.removeEventListener('beforeprint', on); window.removeEventListener('afterprint', off); };
  }, []);

  useEffect(() => {
    setChild(activeChild());
    setSummaries(domainSummaries());
    setEntries(allReportEntries());
    setCustomTasks(loadCustomTasks());
    setGames(gameSummaries());
  }, []);

  const recent = [...entries].reverse().slice(0, 20);
  const scoreLabel = (s: 0 | 1 | 2) => s === 2 ? 'Did it' : s === 1 ? 'Tried with help' : 'Not yet';
  const scoreColor = (s: 0 | 1 | 2) => s === 2 ? '#059669' : s === 1 ? '#D97706' : '#7C3AED';

  if (!loaded) return <main className="ks-hub min-h-screen" style={{ background: 'var(--ks-paper)' }} />;

  return (
    <main className="ks-hub min-h-screen kp-nav-pad print:pb-4" style={{ background: 'var(--ks-paper)' }}>
      <style>{`@media print { .no-print { display: none !important; } }`}</style>
      <div className="max-w-md sm:max-w-2xl mx-auto px-4 pt-6 print:pt-0">
        <div className="flex items-center justify-between mb-3 no-print">
          <BackButton href="/family" label="Family" />
          <button onClick={() => window.print()}
            className="ks-stamp ks-stamp-paper" style={{ fontSize: 15, minHeight: 44, padding: '8px 14px' }}>
            🖨️ Print / Save as PDF
          </button>
        </div>

        <div className="text-center mb-6">
          <h1 className="text-2xl font-extrabold text-[#1F2340]">📋 Progress Report</h1>
          <p className="text-sm text-slate-500">
            {child ? `${child.nickname}` : 'Your child'} · generated {new Date().toLocaleDateString()}
          </p>
        </div>

        <p className="text-center text-xs text-slate-500 -mt-4 mb-5">Made to share with a therapist, teacher or pediatrician.</p>

        {/* Strengths first (Kelvin, 2026-11-25), then the rough age range,
            always showing (Kelvin, 2026-11-27); only the skill-by-skill
            breakdown is folded (it opens by itself when printed). */}
        <StrengthsView tone="light" name={child?.nickname} />

        {/* Developmental snapshot from the initial assessment: a rough
            estimate, closed under Details (opens by itself when printed) */}
        {state.childName && (
          <AgeCard tone="light" open={printing}>
          <section>
            <p className="text-[11px] text-slate-500 mb-2">
              Each range is the likeliest 8 in 10 developmental ages, worked out from age-tagged milestones
              (CDC 2022 checklists under 5, OT norms for hand skills and pencil grasp, end-of-grade standards for
              school age), asked with a basal and ceiling. Like any screener, it checks skills up to a little past the
              child&apos;s age; &ldquo;or older&rdquo; means every skill up to that point was there.
            </p>
            <div className="rounded-2xl overflow-hidden border border-[#1F2340]/40">
              {([
                ['📖 Early Books & Sounds · Signposts', 'reading'],
                ['✍️ Hand Skills · Firefly Forest', 'writing'],
                ['🗣️ Talking & Listening · Story Keepers', 'communication'],
                ['🔢 Counting & Sorting · Dragon\'s Cave', 'math'],
                ['🦉 Thinking & Remembering · Owl\'s Tower', 'processing'],
              ] as [string, MilestoneDomain][]).filter(([, key]) => key !== 'processing' || domainRange(key) !== 'not checked yet').map(([label, key]) => {
                const cmp = domainComparison(key);
                return (
                  <div key={label} className="flex items-center justify-between gap-2 px-3 py-2 bg-[#FFF7E6] border-b border-[#1F2340]/15 last:border-0">
                    <span className="text-sm font-semibold text-[#1F2340]">{label}</span>
                    <span className="text-right">
                      <span className="block text-sm font-bold text-slate-500">{domainRange(key)}</span>
                      {cmp && <span className="block text-[11px] font-semibold" style={{ color: COMPARISON_TEXT[cmp].color }}>{COMPARISON_TEXT[cmp].label}</span>}
                    </span>
                  </div>
                );
              })}
              {/* Senses: a style from the grown-up's answers (like standard
                  sensory questionnaires), never an age. */}
              <div className="px-3 py-2 bg-[#FFF7E6]">
                <span className="text-sm font-semibold text-[#1F2340]">👀 Senses · Echo Caves: </span>
                {state.sensoryCompleted && primarySensoryPattern ? (
                  <>
                    <span className="text-sm font-bold text-slate-500">{primarySensoryPattern}</span>
                    <p className="text-xs text-[#6B6F86] mt-0.5">{sensoryPatternDescription} A sensory style from your answers, not an age.</p>
                  </>
                ) : (
                  <a href="/assessment/sensory" className="text-sm font-bold text-[#1F2340] decoration-[#F4AE3F] decoration-2 underline underline-offset-2">take the 3-minute grown-up survey</a>
                )}
              </div>
            </div>
          </section>
          </AgeCard>
        )}

        <ParentNotes tone="light" />

        {/* What the child actually played in the app's games */}
        <section className="mb-6">
          <h2 className="text-sm font-extrabold text-[#1F2340] mb-2">Games Played</h2>
          <PlayLog tone="light" />
          {games.length === 0 ? (
            <p className="text-sm text-[#6B6F86]">Finished games show up here.</p>
          ) : (
            <div className="rounded-2xl overflow-hidden border border-[#1F2340]/40">
              {games.map(g => (
                <div key={g.id} className="flex items-center justify-between gap-2 px-3 py-2 bg-[#FFF7E6] border-b border-[#1F2340]/15 last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1F2340] truncate">{g.title}</p>
                    <p className="text-[11px] text-[#6B6F86]"><span className="capitalize">{DOMAIN_META[g.domain as keyof typeof DOMAIN_META]?.label ?? g.domain}</span> · last played {new Date(g.lastPlayed).toLocaleDateString()}</p>
                  </div>
                  <span className="text-right flex-shrink-0">
                    <span className="block text-xs font-bold text-slate-600">finished {g.finished}×</span>
                    {g.highestLevel > 0 && <span className="block text-[11px] text-[#6B6F86]">up to level {g.highestLevel}</span>}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Daily quest activity, tallied per skill */}
        <section className="mb-6">
          <h2 className="text-sm font-extrabold text-[#1F2340] mb-2">At-Home Practice Summary</h2>
          {summaries.length === 0 ? (
            <p className="text-sm text-[#6B6F86]">
              Quests you mark &ldquo;Did it&rdquo; in the <a href="/activities" className="underline font-semibold text-[#1F2340] decoration-[#F4AE3F] decoration-2">Quest Library</a> show up here.
            </p>
          ) : (
            <div className="space-y-2">
              {summaries.map(s => (
                <div key={s.domain} className="rounded-2xl p-3 bg-[#FFF7E6] border border-[#1F2340]/40">
                  <p className="text-sm font-bold text-[#1F2340] mb-1.5">
                    {DOMAIN_META[s.domain].emoji} {DOMAIN_META[s.domain].label} <span className="text-[#6B6F86] font-semibold">({s.total} logged)</span>
                  </p>
                  <div className="flex h-2 rounded-full overflow-hidden bg-[#EBDFC8]">
                    <div style={{ width: `${(s.did / s.total) * 100}%`, background: '#059669' }} />
                    <div style={{ width: `${(s.withHelp / s.total) * 100}%`, background: '#D97706' }} />
                    <div style={{ width: `${(s.notYet / s.total) * 100}%`, background: '#7C3AED' }} />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {s.did} did it · {s.withHelp} with help · {s.notYet} not yet
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Custom goals a professional/parent set */}
        {customTasks.length > 0 && (
          <section className="mb-6">
            <h2 className="text-sm font-extrabold text-[#1F2340] mb-2">Custom Goals In Progress</h2>
            <div className="space-y-2">
              {customTasks.map(t => (
                <div key={t.id} className="rounded-2xl p-3 bg-[#FFF7E6] border border-[#1F2340]/40 flex items-center gap-2">
                  <span className="text-lg">{DOMAIN_META[t.domain].emoji}</span>
                  <p className="text-sm font-semibold text-[#1F2340]">{t.text}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent log (hidden until there is one) */}
        {recent.length > 0 && <section className="mb-6">
          <h2 className="text-sm font-extrabold text-[#1F2340] mb-2">Recent At-Home Quests</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-[#6B6F86]">None yet.</p>
          ) : (
            <div className="rounded-2xl overflow-hidden border border-[#1F2340]/40">
              {recent.map((e, i) => (
                <div key={`${e.date}-${e.activityId}-${i}`}
                  className="flex items-center justify-between px-3 py-2 bg-[#FFF7E6] border-b border-[#1F2340]/15 last:border-0">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1F2340] truncate">{DOMAIN_META[e.domain].emoji} {e.title}</p>
                    <p className="text-[11px] text-[#6B6F86]">{e.date}</p>
                  </div>
                  <span className="text-[11px] font-bold flex-shrink-0" style={{ color: scoreColor(e.score) }}>
                    {scoreLabel(e.score)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>}

        <ResultsDisclaimer tone="light" />
        <p className="text-center text-[11px] text-[#6B6F86] mb-4">
          Kailia's Story · a screening and play-guidance tool, not a diagnosis.
        </p>
      </div>
      <div className="no-print"><BottomNav /></div>
    </main>
  );
}
