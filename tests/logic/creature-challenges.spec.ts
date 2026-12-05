import { test, expect } from '@playwright/test';
import { makeChallenge, CREATURE_NAME } from '../../lib/creatureChallenges';

// The wild-friend riddles shared by Journey and Trail Walk. Thousands of
// random riddles, each checked for an honest answer key.

test('every wild-friend riddle has exactly one right answer, and it is really right', () => {
  for (const tier of ['tiny', 'small', 'big']) {
    for (let i = 0; i < 3000; i++) {
      const ch = makeChallenge(i, tier);
      const right = ch.options.filter(o => o.correct);
      const where = `${tier} ${ch.type}: ${ch.ask} ${JSON.stringify(ch.options)}`;
      expect(right.length, where).toBe(1);
      expect(new Set(ch.options.map(o => o.label)).size, `no duplicate choices — ${where}`).toBe(ch.options.length);
      const ans = right[0].label;
      if (ch.type === 'count') {
        const n = [...ch.display].filter(c => c === ch.creature).length;
        expect(Number(ans), where).toBe(n);
        for (const o of ch.options) expect(Number(o.label), where).toBeGreaterThan(0);
      }
      if (ch.type === 'memory') {
        expect(ch.memoryFull, where).toContain(ans);
        expect(ch.memoryCast, where).not.toContain(ans);
        for (const o of ch.options.filter(o => !o.correct)) expect(ch.memoryFull, `a decoy was in the lineup — ${where}`).not.toContain(o.label);
        // Muse round 7: the missing dragon (🐲) still showed "here" because 🐉 is
        // drawn the same. Judge by the PICTURE (animal name), not the emoji.
        const names = (l: string[]) => l.map(c => CREATURE_NAME[c]);
        expect(names(ch.memoryCast!), `the missing animal still looks "here" — ${where}`).not.toContain(CREATURE_NAME[ans]);
        expect(new Set(names(ch.memoryFull!)).size, `two look-alike animals in the lineup — ${where}`).toBe(ch.memoryFull!.length);
        for (const o of ch.options.filter(o => !o.correct)) expect(names(ch.memoryFull!), `a decoy looks like someone in the lineup — ${where}`).not.toContain(CREATURE_NAME[o.label]);
        // the empty spot shows where the missing one stood, and it is not the friend in front of Kailia
        expect(ch.memoryFull![ch.memoryGap!], where).toBe(ans);
        expect(ans, `the friend in front of Kailia went missing — ${where}`).not.toBe(ch.creature);
      }
      if (ch.type === 'color') expect(ans, where).toBe(ch.display);
      if (ch.type === 'word') {
        const name = CREATURE_NAME[ch.creature];
        expect(ch.ask, where).toContain(name);
        expect(CREATURE_NAME[ans], where).toBe(name);
        for (const o of ch.options.filter(o => !o.correct)) expect(CREATURE_NAME[o.label], `a wrong picture is also a ${name} — ${where}`).not.toBe(name);
      }
    }
  }
});

// Round 9 QA: Kailia's Trail once said "The raccoon joins the journey!" when
// a koala was drawn. The name in every message and the picture on screen
// come from two maps; they must agree for every animal.
test('every wild friend is named the same animal it is drawn as', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const src = readFileSync(join(process.cwd(), 'components/characters/CritterSprite.tsx'), 'utf8');
  const block = src.slice(src.indexOf('EMOJI_SPECIES'), src.indexOf('};', src.indexOf('EMOJI_SPECIES')));
  const drawn: Record<string, string> = {};
  for (const m of block.matchAll(/'([^']+)':\s*'([a-z]+)'/g)) drawn[m[1]] = m[2];
  for (const [emoji, name] of Object.entries(CREATURE_NAME)) {
    expect(drawn[emoji], `${emoji} is called "${name}" but drawn as "${drawn[emoji]}"`).toBe(name);
  }
});

// Round 11 QA (Muse): "How would that feel?" under a rain cloud and a ball
// left a 6-year-old guessing. Every feelings riddle tells the little story
// its picture shows, asks about the child, and every sentence of it is
// recorded in Noel's voice.
test('every feelings riddle tells what is happening, and Noel has it recorded', async () => {
  const fs = await import('node:fs');
  const manifest = JSON.parse(fs.readFileSync('public/voice/manifest.json', 'utf8'));
  const recorded = new Set(Object.keys(manifest));
  const seen = new Set<string>();
  for (let i = 0; i < 3000; i++) {
    const ch = makeChallenge(i, 'big');
    if (ch.type !== 'feeling') continue;
    seen.add(ch.display);
    expect(ch.ask, 'ends with the question about the child').toMatch(/ How would you feel\?$/);
    const story = ch.ask.replace(/ How would you feel\?$/, '');
    expect(story.length, `a real little story, not a bare question: "${ch.ask}"`).toBeGreaterThan(15);
    for (const sentence of ch.ask.match(/[^.!?]+[.!?]/g)!.map(x => x.trim())) {
      const key = sentence.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
      expect(recorded.has(key), `Noel recorded "${sentence}" (${key})`).toBe(true);
    }
  }
  expect(seen.size, 'all six feelings pictures come up').toBe(6);
});
