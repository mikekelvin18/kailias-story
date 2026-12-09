import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Kailia's Story has its own look, "Lantern & Paper" (app/identity.css,
// docs/visual-identity.md). Kelvin (2026-12-08) does not want the app to
// look like every other AI-built site. These patterns were removed on
// purpose; this check stops them creeping back in new code.
const BANNED: { what: string; re: RegExp }[] = [
  { what: 'all-caps label (uppercase)', re: /\buppercase\b|textTransform:\s*'uppercase'/ },
  { what: 'wide letter-spaced eyebrow (tracking-wide*)', re: /\btracking-wid(e|er|est)\b/ },
  { what: 'stock purple gradient (#667EEA / #764BA2)', re: /#667EEA|#764BA2/i },
  // Kelvin 2026-12-08: kid-friendly print only, nothing cursive-looking
  { what: 'serif / italic ("cursive-looking") letters', re: /\bitalic\b|font-serif|Fraunces|fontStyle:\s*'italic'/ },
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'node_modules' ? [] : files(p);
    return /\.(tsx|ts)$/.test(n) ? [p] : [];
  });
}

test('no generic "AI site" patterns in app or components', () => {
  const hits: string[] = [];
  for (const f of [...files('app'), ...files('components')]) {
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const b of BANNED) if (b.re.test(line)) hits.push(`${f}:${i + 1} ${b.what}`);
    });
  }
  expect(hits, hits.join('\n')).toEqual([]);
});

// The grown-up pages, sign-up, story and map pop-ups were carried over to
// the Lantern & Paper look (2026-12-09). The old violet/indigo night, the
// pink-purple and rainbow gradients, the shiny yellow gradient button and
// plain white cards must not come back on them.
const REDONE = [
  'app/results/page.tsx', 'app/progress/page.tsx', 'app/upgrade/page.tsx', 'app/setup/page.tsx',
  'app/story/page.tsx', 'app/activities/page.tsx', 'app/family/page.tsx', 'app/play/page.tsx',
  'components/ParentGate.tsx', 'components/TalkMoment.tsx', 'components/FeelingsCheck.tsx',
  'components/PlayTimer.tsx', 'components/ui/StrengthsView.tsx', 'components/ui/AgeCard.tsx',
  'components/ui/ResultsDisclaimer.tsx', 'app/try/page.tsx', 'components/carepet/CarePet.tsx',
  'components/carepet/PetGames.tsx', 'app/assessment/games/page.tsx', 'app/assessment/checklist/page.tsx',
  'app/assessment/sensory/page.tsx', 'components/ui/StepGuide.tsx',
];
const OLD_LOOK = /#1e1b4b|#312e81|#4c1d95|#7C3AED, #EC4899|#059669, #2563EB|#FDE047, #FBBF24|#F093FB|#4ECDC4|#4338CA|#4F46E5|#7C3AED'|#EDE9FE|\bbg-white\b(?!\/)|text-violet-|text-indigo-|bg-violet-/i;

test('redone screens keep the Lantern & Paper look', () => {
  const hits: string[] = [];
  for (const f of REDONE) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => { if (OLD_LOOK.test(line)) hits.push(`${f}:${i + 1} ${line.trim().slice(0, 90)}`); });
  }
  expect(hits, hits.join('\n')).toEqual([]);
});
