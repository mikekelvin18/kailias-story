import { test, expect, type Page } from '@playwright/test';
import { seedFamily, CHILD_ID } from './helpers';
import { BANK, placementGamesFit } from '../../lib/placementBank';

// Kelvin 2026-12-09: "I don't want 2 y/o trying to answer math questions."
// The first check-up (setup Step 3, "Adventure check") must fit each age:
//  - 4 and under: the grown-up answers a checklist; the child is never
//    shown a reading / math / talking question, not even by opening the
//    games or the challenge round straight from a link.
//  - 5 and up: the child plays the placement games, starting at or below
//    their own age.
// Played on a phone held upright, with real taps.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const AGES = [
  { months: 24, label: '2-year-old' },
  { months: 36, label: '3-year-old' },
  { months: 48, label: '4-year-old' },
  { months: 59, label: '4-year-old (11 months to 5)' },
  { months: 72, label: '6-year-old' },
  { months: 96, label: '8-year-old' },
];

const ALL_QUESTIONS = Object.values(BANK).flat();

/** The question the child sees right now, matched to the bank (with its age). */
async function questionOnScreen(page: Page) {
  const shown = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  return ALL_QUESTIONS.find(q => shown.includes(q.text.replace(/\s+/g, ' ')));
}

for (const { months, label } of AGES) {
  const young = !placementGamesFit(months);

  test(`Adventure check fits a ${label}`, async ({ page }) => {
    await seedFamily(page, { ageMonths: months, noAssessment: true });
    await page.goto('/setup');
    await expect(page.getByText(young ? /Parent Questionnaire/ : /Fun Placement Games/)).toBeVisible();
    await page.getByRole('button', { name: /Start the skills check/ }).tap();

    if (young) {
      await expect(page).toHaveURL(/\/assessment\/checklist/);
      await expect(page.getByText(/Does your child/).first()).toBeVisible();
      expect(await page.locator('button[data-correct]').count(), 'no child questions on the checklist').toBe(0);
    } else {
      await expect(page).toHaveURL(/\/assessment\/games/);
      await expect(page.locator('button[data-correct]').first()).toBeVisible();
      const q = await questionOnScreen(page);
      expect(q, 'the first question is one from the bank').toBeTruthy();
      expect(q!.months, `the first question is at or below a ${label}'s age`).toBeLessThanOrEqual(months);
    }
  });

  if (young) {
    test(`A ${label} opening the games or the challenge round by link sees no questions`, async ({ page }) => {
      await seedFamily(page, { ageMonths: months, noAssessment: true });
      await page.goto('/assessment/games');
      await expect(page).toHaveURL(/\/assessment\/checklist/);
      await expect(page.getByText(/Does your child/).first()).toBeVisible();
      expect(await page.locator('button[data-correct]').count()).toBe(0);

      await page.goto('/assessment/games?challenge=1');
      await expect(page).toHaveURL(/\/results/);
      expect(await page.locator('button[data-correct]').count()).toBe(0);
    });
  }

  test(`The challenge round link on results ${young ? 'never shows' : 'shows'} for a ${label} who reads ahead`, async ({ page }) => {
    await seedFamily(page, { ageMonths: months });
    // A grown-up who ticked "yes" to everything well above the child's age
    await page.addInitScript(({ id, months }) => {
      if (sessionStorage.getItem('ahead-seeded')) return;
      sessionStorage.setItem('ahead-seeded', '1');
      const key = `kailia_assessment_v1::${id}`;
      const s = JSON.parse(localStorage.getItem(key) || '{}');
      const ev = (d: string) => [0.7, 0.9, 1.0, 1.1, 1.2].map((f, i) => ({ id: `${d}-${i}`, months: Math.round(months * f), r: 1, kind: 'parent' }));
      s.evidence = { reading: ev('reading'), communication: ev('communication'), math: ev('math') };
      s.scores = { reading: 10, writing: 10, communication: 10, math: 10 };
      localStorage.setItem(key, JSON.stringify(s));
    }, { id: CHILD_ID, months });
    await page.goto('/results');
    await expect(page.getByText(/Shining at|Growing in|Try next/).first()).toBeVisible();
    // the link sits in the folded skill-by-skill list: unfold it like a parent
    await page.locator('[data-testid="age-details"] summary').tap();
    await expect(page.locator('[data-testid="age-details"]')).toHaveAttribute('open', '');
    const link = page.getByRole('button', { name: /Try the challenge round/ });
    if (young) await expect(link).toHaveCount(0);
    else await expect(link).toBeVisible();
  });
}

// Most 5-year-olds can't read yet: Noel reads each question aloud in his
// recorded voice (never the phone's robot voice), and "Hear it again" replays it.
test('A 5-year-old hears Noel read the question, and can hear it again', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __clips: string[]; __robot: string[] };
    w.__clips = []; w.__robot = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) { w.__clips.push(this.src || this.currentSrc); return play.call(this); };
    const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { if (u.text.trim()) w.__robot.push(u.text); speak(u); };
  });
  await seedFamily(page, { ageMonths: 62, noAssessment: true });
  await page.goto('/setup');
  await page.getByRole('button', { name: /Start the skills check/ }).tap();
  await expect(page).toHaveURL(/\/assessment\/games/);
  await expect(page.locator('button[data-correct]').first()).toBeVisible();
  const voiceClips = () => page.evaluate(() => (window as unknown as { __clips: string[] }).__clips.filter(s => /\/voice\//.test(s)).length);
  await expect.poll(voiceClips, { message: "Noel's recorded voice never read the question", timeout: 10_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(4000);
  const before = await voiceClips();
  await page.getByRole('button', { name: 'Hear it again' }).tap();
  await expect.poll(voiceClips, { message: 'Hear it again played nothing', timeout: 5_000 }).toBeGreaterThan(before);
  const robot = await page.evaluate(() => (window as unknown as { __robot: string[] }).__robot);
  expect(robot, "lines read by the phone's robot voice instead of Noel's recording").toEqual([]);
});
