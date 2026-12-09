import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { BANK, spokenQuestion } from '../../lib/placementBank';
import { voiceKey, splitSentences } from '../../lib/voice';

// Kelvin 2026-12-09: "Make sure all questions are age appropriate." Most
// 5-year-olds can't read yet, so Noel reads every placement question aloud,
// in his own recorded voice. A reading question must never read out what it
// is testing: the passage the child should read, or the list of word answers.

const manifest: Record<string, string> = JSON.parse(readFileSync('public/voice/manifest.json', 'utf8'));
const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

for (const [key, bank] of Object.entries(BANK)) {
  test(`every ${key} question is read aloud by Noel from recordings`, () => {
    for (const q of bank) {
      const spoken = spokenQuestion(key, q);
      expect(spoken, `Noel reads: ${q.text}`).not.toBe('');
      const missing = splitSentences(spoken).filter(s => !manifest[voiceKey(s)]);
      expect(missing, `sentences with no recording (run voice-lines.mjs + record-voice.py) in: ${q.text}`).toEqual([]);
    }
  });
}

test('a reading question never reads out the passage or the word answers it is testing', () => {
  for (const q of BANK.reading.filter(q => q.months >= 72)) {
    const spoken = plain(spokenQuestion('reading', q));
    for (const passage of q.text.match(/"([^"]+)"/g) ?? []) {
      const p = plain(passage);
      if (p.split(' ').length > 1) expect(spoken, `"${q.text}" reads its passage aloud`).not.toContain(p);
    }
    const heard = (q.options ?? []).filter(o => new RegExp(`\\b${plain(o.label)}\\b`).test(spoken));
    expect(heard.length, `"${q.text}" reads its answers aloud: ${heard.map(o => o.label)}`).toBeLessThanOrEqual(1);
  }
});
