import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Kelvin 2026-12-09: "Why is there 'there is no wrong answer' but some of the
// questions have hard answers?" and "I like those emojis on top. It makes it
// look fun to answer." The skills check must not promise "no wrong answers",
// and the grown-up questions keep their emoji answer buttons.
const read = (p: string) => readFileSync(p, 'utf8');

test('skills check never says there are no wrong answers', () => {
  for (const p of ['app/setup/page.tsx', 'app/assessment/games/page.tsx', 'app/assessment/checklist/page.tsx', 'app/assessment/sensory/page.tsx']) {
    expect(read(p), p).not.toMatch(/no wrong answers?/i);
  }
  expect(read('app/setup/page.tsx')).toMatch(/hard on purpose/);
});

test('grown-up questions keep their fun emojis', () => {
  const checklist = read('app/assessment/checklist/page.tsx');
  for (const l of ['✅ Yes', '🤔 Sometimes', '🌱 Not yet']) expect(checklist).toContain(l);
  const sensory = read('app/assessment/sensory/page.tsx');
  for (const l of ['🔴 Often', '🟡 Sometimes', '🟢 Rarely', '🧠']) expect(sensory).toContain(l);
  expect(read('app/assessment/games/page.tsx').match(/🐼/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
});
