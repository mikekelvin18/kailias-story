'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useAssessment } from '@/context/AssessmentContext';
import KailiaSprite from '@/components/characters/KailiaSprite';
import PandaSprite from '@/components/characters/PandaSprite';
import { developmentalBand, libraryBand, BAND_INFO, bandAgeFits, type LibraryBand } from '@/lib/difficulty';
import { hasActiveConsent } from '@/lib/family';
import {
  ACTIVITIES, DOMAIN_META, ParentActivity, ActivityDomain, ReportScore,
  todaysQuests, dailyMinutes, getTodayReports, reportActivity, streakDays,
} from '@/lib/activities';
import BottomNav from '@/components/BottomNav';
import ThemeToggle from '@/components/ThemeToggle';
import { useHubTheme } from '@/hooks/useHubTheme';
import LivingSky from '@/components/scenery/LivingSky';
import { isPremium } from '@/lib/premium';
import { FREE } from '@/src/config/pricing';
import { loadCustomTasks, customTaskAsActivity } from '@/lib/customTasks';
import BackButton from '@/components/ui/BackButton';
import { ParentGateModal } from '@/components/ParentGate';

// Free preview size for the browsable library (the 3 daily quests above
// are always free — this only limits how much of the full 69-activity
// library you can browse before Premium).
// how many library quests a family without a plan can browse: lib/pricing.ts
const FREE_LIBRARY_PREVIEW = FREE.libraryPreview;

// ─── Parent & Baby Quest Library ──────────────────────────────────────────────
// Daily real-world quests for the youngest adventurers, coached by Noel,
// played entirely off-screen, reported by the grown-up with one tap.

const SCORE_LABELS: { score: ReportScore; label: string; color: string }[] = [
  { score: 2, label: 'Did it! 🌟', color: '#059669' },
  { score: 1, label: 'Tried with help 💪', color: '#D97706' },
  { score: 0, label: 'Not yet 🌱', color: '#A63D62' },
];

const DOMAINS = Object.keys(DOMAIN_META) as ActivityDomain[];

function ActivityCard({ activity, report, onReport, highlight }: {
  activity: ParentActivity;
  report: ReportScore | undefined;
  onReport: (a: ParentActivity, s: ReportScore) => void;
  highlight?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const meta = DOMAIN_META[activity.domain];
  const done = report !== undefined;

  return (
    <div className="rounded-2xl overflow-hidden transition-all"
      style={{ background: 'var(--ks-cream)', border: '2px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf)',
        boxShadow: highlight ? '0 5px 0 var(--ks-lantern), 0 5px 0 2px var(--ks-ink)' : '0 4px 0 var(--ks-ink)' }}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-3 p-3.5 text-left">
        <span className="text-4xl" style={{ flexShrink: 0 }}>{activity.emoji}</span>
        <span className="flex-1 min-w-0">
          <span className="block ks-display text-lg font-bold text-[#1F2340] leading-tight">{activity.title} {done && <span aria-label="done" style={{ color: 'var(--ks-moss)' }}>✓</span>}</span>
          <span className="block text-xs font-semibold text-[#4A4E69] mt-0.5">
            {meta.emoji} {meta.label} · ~{activity.minutes} min
          </span>
        </span>
        <span className="text-gray-400 text-lg" style={{ flexShrink: 0 }}>{open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div className="px-4 pb-4 slide-up">
          {/* Noel's framing */}
          <div className="flex items-start gap-2 rounded-xl p-2.5 mb-3" style={{ background: '#FDEBC8', borderRadius: 'var(--ks-leaf-sm)' }}>
            <PandaSprite size={38} expression="excited" style={{ flexShrink: 0 }} />
            <p className="text-sm font-semibold text-[#1F2340] pt-1.5">{activity.noel}</p>
          </div>

          <p className="text-xs font-bold text-[#4A4E69] mb-1">You&apos;ll need</p>
          <p className="text-sm text-[#1F2340] mb-3">{activity.materials}</p>

          <p className="text-xs font-bold text-[#4A4E69] mb-1">How to play</p>
          <ol className="mb-3 space-y-1.5">
            {activity.steps.map((s, i) => (
              <li key={i} className="text-sm text-[#1F2340] flex gap-2">
                <span className="font-extrabold" style={{ color: 'var(--ks-berry)', flexShrink: 0 }}>{i + 1}.</span> {s}
              </li>
            ))}
          </ol>

          <div className="rounded-xl p-2.5 mb-4" style={{ background: '#E4EEDF', border: '1.5px solid var(--ks-moss)', borderRadius: 'var(--ks-leaf-sm)' }}>
            <p className="text-xs font-bold text-[#2E5B45] mb-0.5">👀 What to watch for</p>
            <p className="text-sm text-[#1F2340]">{activity.watchFor}</p>
          </div>

          <p className="text-xs font-bold text-[#4A4E69] mb-1.5">How did it go?</p>
          <div className="flex gap-2 flex-wrap">
            {SCORE_LABELS.map(({ score, label, color }) => (
              <button key={score} onClick={() => onReport(activity, score)}
                className="px-4 py-2 rounded-full text-sm font-extrabold transition-transform hover:scale-105 active:scale-95"
                style={report === score
                  ? { background: color, color: 'white' }
                  : { background: 'white', color, border: `2px solid ${color}55` }}>
                {label}
              </button>
            ))}
          </div>
          {done && (
            <p className="text-xs text-[#4A4E69] mt-2">
              Saved! Every report helps Kailia understand your explorer better. 💜
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function ActivityLibraryPage() {
  const { state, totalScore, devMonths, chronoMonths, loaded } = useAssessment();
  // The library follows the placement: little ones get their band, a
  // school-age child gets the Big Adventurer shelf (never toddler quests).
  const hasCheck = devMonths != null || totalScore > 0;
  const detectedBand: LibraryBand = libraryBand(
    hasCheck ? developmentalBand(state.ageGroup, totalScore, devMonths) : null,
    hasCheck ? (devMonths ?? 60) : null,
    chronoMonths,
  );
  const [band, setBand] = useState<LibraryBand>(detectedBand);
  const [domainFilter, setDomainFilter] = useState<ActivityDomain | 'all'>('all');
  const [reports, setReports] = useState<{ [id: string]: ReportScore }>({});
  const [streak, setStreak] = useState(0);
  const [showLibrary, setShowLibrary] = useState(false);
  // Round 9 QA: another age's shelf opens only after the grown-up check,
  // so a younger sibling can't wander onto baby quests with one tap.
  // Round 11 QA: it asks EVERY time. It used to skip the check when one had
  // been passed in the last 10 minutes, or when the visit came in through a
  // review/jump link (which counts as a pass), so Muse's shelf switched on
  // one tap. A child can be handed the phone right after a grown-up passed
  // a check somewhere else, so a remembered pass never opens a shelf.
  const [gateFor, setGateFor] = useState<LibraryBand | null>(null);
  const pickShelf = (b: LibraryBand) => {
    if (b === detectedBand) { setBand(b); setDomainFilter('all'); return; }
    setGateFor(b);
  };
  const [consented, setConsented] = useState(true);
  const [premium, setPremiumState] = useState(false);
  const [customTasks, setCustomTasks] = useState<ReturnType<typeof loadCustomTasks>>([]);
  const { theme, name: themeName } = useHubTheme();
  const bright = themeName === 'bright';

  // follow the assessment once it loads from storage
  useEffect(() => { if (loaded) setBand(detectedBand); }, [detectedBand, loaded]);
  useEffect(() => {
    setReports(getTodayReports()); setStreak(streakDays()); setConsented(hasActiveConsent());
    setPremiumState(isPremium()); setCustomTasks(loadCustomTasks());
  }, []);

  // Today's Quests always follow the child's own band (Muse round 7: they
  // followed whichever band a grown-up was browsing, so a 6-year-old got baby
  // quests); browsing another band only changes the library list below.
  const daily = useMemo(() => todaysQuests(detectedBand), [detectedBand]);
  const dailyIds = new Set(daily.map(a => a.id));
  const library = ACTIVITIES.filter(a =>
    a.band === band && !dailyIds.has(a.id) && (domainFilter === 'all' || a.domain === domainFilter));
  const doneToday = daily.filter(a => reports[a.id] !== undefined).length;
  const allDone = doneToday === daily.length;
  const minutes = dailyMinutes(daily);
  const info = BAND_INFO[detectedBand];

  function handleReport(a: ParentActivity, s: ReportScore) {
    reportActivity(a, s);
    setReports(getTodayReports());
    setStreak(streakDays());
  }

  return (
    <main className="ks-hub min-h-screen kp-nav-pad" style={{ background: theme.background, isolation: 'isolate' }}>
      <LivingSky mood={bright ? 'day' : 'night'} />
      <div className="max-w-md sm:max-w-xl lg:max-w-3xl mx-auto px-3">

        {/* Header */}
        <div className="flex items-center justify-between pt-5 pb-1 px-1">
          <BackButton href="/play" label="Map" />
          <h1 className={`text-2xl font-extrabold ${theme.title}`}>🎒 Quest Library</h1>
          <div className="flex items-center gap-1.5 justify-end">
            {streak >= 2 && <span className="text-sm font-bold text-yellow-500">🔥{streak}</span>}
            <ThemeToggle />
          </div>
        </div>
        <p className={`text-xs text-center mb-4 ${theme.subtitle}`}>
          A pocket-sized adventure each day (~5 minutes), played <strong>together</strong> — new quests tomorrow!
        </p>

        {/* Band banner */}
        <div className="rounded-2xl p-4 mb-4 flex items-center gap-3" style={{ background: theme.surface }}>
          <span className="text-5xl">{info.emoji}</span>
          <div className="flex-1">
            <p className="font-extrabold text-[#1F2340] leading-tight">
              {state.childName ? `${state.childName} the ` : 'Your '}{info.name}
            </p>
            {bandAgeFits(detectedBand, chronoMonths) && <p data-band-ages className="text-xs font-extrabold text-[#1F2340] mt-0.5">Quests for children {info.ages}</p>}
            <p className="text-xs text-gray-600 mt-0.5">{info.blurb}</p>
          </div>
        </div>

        {/* Why these quests: always about the child's own shelf */}
          <div className="rounded-2xl p-3 mb-4 flex items-start gap-2"
            style={{ background: 'rgba(253,224,71,0.12)', border: '1.5px solid rgba(253,224,71,0.35)' }}>
            <span className="text-xl" style={{ flexShrink: 0 }}>💡</span>
            <p className={`text-xs leading-relaxed ${bright ? 'text-amber-900' : 'text-yellow-100'}`}>
              {detectedBand === 4 ? (
                <><strong>Why these quests?</strong> They match {state.childName ? `${state.childName}'s` : 'your child\'s'} adventure
                check. The map games do most of the practising at this stage; these short real-world missions
                carry the same skills off the screen, <strong>with you</strong>.</>
              ) : (
                <><strong>Why these quests?</strong> {state.childName ? `${state.childName}'s` : 'Your child\'s'} adventure
                level is still growing — and at the {info.name} stage, children learn most from playing
                <strong> with you</strong>, not from a screen. That&apos;s why these together-quests are the
                main adventure we recommend, with the map games as a fun extra.</>
              )}
            </p>
          </div>

        {/* No consent yet → reports can't be saved */}
        {!consented && (
          <Link href="/family" className="block rounded-2xl p-3 mb-4"
            style={{ background: 'rgba(253,224,71,0.14)', border: '1.5px solid rgba(253,224,71,0.4)' }}>
            <p className={`text-xs ${bright ? 'text-amber-900' : 'text-yellow-100'}`}>
              ⚠️ <strong>Heads up:</strong> quest reports aren&apos;t being saved yet. A parent needs to
              set up the free family account first — <span className="underline font-bold">tap here for the Parent Zone</span>.
            </p>
          </Link>
        )}

        {/* ── Today's quests ── */}
        <div className="flex items-center gap-2 mb-2 px-1 flex-wrap">
          <h2 className={`text-xl font-extrabold whitespace-nowrap ${theme.title}`}>☀️ Today&apos;s Quests</h2>
          <span className="px-2.5 py-0.5 text-sm font-extrabold whitespace-nowrap" 
            style={{ borderRadius: 'var(--ks-leaf-sm)', border: '1.5px solid var(--ks-ink)', background: allDone ? '#059669' : theme.badgeBg, color: allDone ? 'white' : (bright ? '#78350F' : 'white') }}>
            {doneToday} / {daily.length} done
          </span>
          <span className="px-2.5 py-0.5 text-sm font-extrabold whitespace-nowrap"
            style={{ borderRadius: 'var(--ks-leaf-sm)', border: '1.5px solid var(--ks-ink)', background: theme.badgeBg, color: bright ? '#B45309' : '#fde047' }}>
            ⏱️ ~{minutes} min total
          </span>
        </div>
        <div className="flex items-start gap-2 rounded-2xl p-2.5 mb-3"
          style={{ background: theme.panelBg, border: `1.5px solid ${theme.panelBorder}` }}>
          <PandaSprite size={44} expression={allDone ? 'celebrating' : 'happy'} style={{ flexShrink: 0 }} />
          <p className={`text-sm font-semibold pt-2 ${theme.subtitle}`}>
            {allDone
              ? 'ALL DONE?! You two are unstoppable! See you tomorrow! 🎉'
              : `Noel picked ${daily.length === 1 ? 'one tiny adventure' : `${daily.length} little adventures`} for today — about ${minutes} minutes all together!`}
          </p>
        </div>
        <div className="space-y-3 mb-5">
          {daily.map(a => (
            <ActivityCard key={a.id} activity={a} report={reports[a.id]} onReport={handleReport} highlight />
          ))}
        </div>

        {/* Custom quests — a parent's own goals, added in the Parent Zone,
            always shown alongside (not instead of) today's picks. */}
        {customTasks.length > 0 && (
          <div className="mb-5">
            <h2 className={`text-sm font-extrabold mb-2 px-1 ${theme.title}`}>📝 Special Quests from Home</h2>
            <div className="space-y-3">
              {customTasks.map(t => {
                const a = customTaskAsActivity(t);
                return <ActivityCard key={a.id} activity={a} report={reports[a.id]} onReport={handleReport} highlight />;
              })}
            </div>
          </div>
        )}

        {/* All done → the reason to come back tomorrow */}
        {allDone && (
          <div className="rounded-2xl p-4 mb-5 text-center bounce-in"
            style={{ background: 'var(--ks-lantern)', border: '2px solid var(--ks-ink)', boxShadow: '0 5px 0 var(--ks-ink)' }}>
            <p className="text-2xl font-extrabold text-amber-950">🌅 All done for today!</p>
            <p className="text-sm font-semibold text-amber-900 mt-1">
              Brand-new quests arrive tomorrow morning.
              {streak >= 2 ? ` That's a ${streak}-day streak — Noel is amazed! 🔥` : ' See you then!'}
            </p>
          </div>
        )}

        {/* ── The full library, tucked away so today stays special ── */}
        {!showLibrary ? (
          <button onClick={() => setShowLibrary(true)}
            className={`w-full py-3 rounded-2xl text-sm font-bold transition-all ${theme.subtitle}`}
            style={{ background: theme.cardBg, border: `1.5px dashed ${theme.cardBorder}` }}>
            🗂️ Need a different quest? Peek at the whole library ▾
          </button>
        ) : (
          <>
            <div className="flex items-center justify-between mb-2 px-1">
              <h2 className={`text-lg font-extrabold ${theme.title}`}>📚 The Whole Library</h2>
              <button onClick={() => setShowLibrary(false)} className={`text-xs font-bold ${theme.link}`}>Hide ▴</button>
            </div>
            {/* each shelf names its ages (Muse round 7: "Band 1–4" told a
                parent nothing); the child's own shelf is marked */}
            <div className="grid grid-cols-2 gap-2 mb-3">
              {([1, 2, 3, 4] as const).map(b => (
                <button key={b} data-band-button={b} onClick={() => pickShelf(b)}
                  className="px-3 py-2 rounded-2xl text-left transition-all"
                  style={band === b
                    ? { background: '#FBBF24', color: '#451a03' }
                    : { background: theme.badgeBg, color: bright ? '#1F2340' : '#e9d5ff', border: `1.5px solid ${theme.panelBorder}` }}>
                  <span className="block text-sm font-extrabold leading-tight">{BAND_INFO[b].emoji} {BAND_INFO[b].name}</span>
                  <span className="block text-xs font-bold leading-tight mt-0.5">{BAND_INFO[b].ages.replace(/^about /, 'About ')}</span>
                  {b === detectedBand && <span className="block text-[11px] font-extrabold mt-0.5">{state.childName ? `${state.childName}'s shelf` : 'Your child\'s shelf'}</span>}
                </button>
              ))}
            </div>
            {gateFor !== null && (
              <ParentGateModal onClose={() => setGateFor(null)}
                note={`Grown-ups pick which shelf to show. ${BAND_INFO[gateFor].name} is for children ${BAND_INFO[gateFor].ages}.`}
                onPass={() => { setBand(gateFor); setDomainFilter('all'); setGateFor(null); }} />
            )}
            {band !== detectedBand && (
              <div data-other-band className="rounded-2xl p-3 mb-3 text-xs font-bold flex items-center gap-2 flex-wrap"
                style={{ background: 'rgba(253,224,71,0.14)', border: '1.5px solid rgba(253,224,71,0.4)', color: bright ? '#78350F' : '#FEF3C7' }}>
                <span className="flex-1 min-w-[12rem]">
                  You are looking at quests for children {BAND_INFO[band].ages}.
                  {state.childName ? ` ${state.childName}'s` : ' Your child\'s'} own quests are on the {BAND_INFO[detectedBand].name} shelf.
                </span>
                <button onClick={() => { setBand(detectedBand); setDomainFilter('all'); }}
                  className="px-3 py-1.5 rounded-full font-extrabold" style={{ background: '#FBBF24', color: '#451a03' }}>
                  Back to {state.childName ? `${state.childName}'s` : 'my child\'s'} shelf
                </button>
              </div>
            )}
            <div className="flex gap-1.5 flex-wrap mb-3">
              <button onClick={() => setDomainFilter('all')}
                className="px-3 py-1 rounded-full text-xs font-extrabold"
                style={domainFilter === 'all'
                  ? { background: 'white', color: '#1F2340' }
                  : { background: theme.badgeBg, color: bright ? '#1F2340' : '#e9d5ff' }}>
                All
              </button>
              {DOMAINS.map(d => (
                <button key={d} onClick={() => setDomainFilter(d)}
                  className="px-3 py-1 rounded-full text-xs font-extrabold"
                  style={domainFilter === d
                    ? { background: 'white', color: '#1F2340' }
                    : { background: theme.badgeBg, color: bright ? '#1F2340' : '#e9d5ff' }}>
                  {DOMAIN_META[d].emoji} {DOMAIN_META[d].label}
                </button>
              ))}
            </div>
            <div className="space-y-3">
              {library.slice(0, premium ? library.length : FREE_LIBRARY_PREVIEW).map(a => (
                <ActivityCard key={a.id} activity={a} report={reports[a.id]} onReport={handleReport} />
              ))}
              {!premium && library.length > FREE_LIBRARY_PREVIEW && (
                <Link href="/upgrade"
                  className="block text-center rounded-2xl p-4 font-extrabold text-sm transition-transform hover:scale-[1.02]"
                  style={{ background: 'rgba(253,224,71,0.15)', border: '2px solid rgba(253,224,71,0.4)', color: bright ? '#92400E' : '#FDE047' }}>
                  {library.length - FREE_LIBRARY_PREVIEW} more together quests with Family Premium (grown-ups)
                </Link>
              )}
              {library.length === 0 && (
                <p className={`text-center text-sm py-6 ${theme.subtitle}`}>
                  Today&apos;s quests cover this one — check back tomorrow! 🌙
                </p>
              )}
            </div>
          </>
        )}

        {/* Kailia sign-off + disclaimer */}
        <div className="flex items-center justify-center gap-2 mt-8">
          <KailiaSprite size={60} expression="happy" className="float" />
          <p className={`text-sm font-semibold max-w-[240px] ${theme.subtitle}`}>
            &ldquo;Every little game you play together helps me know your explorer better!&rdquo;
          </p>
        </div>
        <p className={`text-center text-[11px] mt-5 px-4 leading-relaxed ${theme.subtitle}`} style={{ opacity: 0.75 }}>
          These activities are a screening and play-guidance tool inspired by developmental research —
          not a diagnosis. If you have concerns about your child&apos;s development, talk with your
          pediatrician or an occupational therapist.
        </p>
      </div>
      <BottomNav />
    </main>
  );
}
