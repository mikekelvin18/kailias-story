import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { TALK_MOUTHS } from '../../components/characters/talkMouths';

// Every recorded Noel and Kailia line has its mouth timing in
// public/voice/mouth.json, so their mouths follow every sentence they say.
// After recording new lines: python3 scripts/mouth-levels.py

test('every recorded line has mouth timing', () => {
  const mouth: Record<string, string> = JSON.parse(readFileSync('public/voice/mouth.json', 'utf8'));
  const noel: Record<string, string> = JSON.parse(readFileSync('public/voice/manifest.json', 'utf8'));
  const kailia: Record<string, string> = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8')).kailia ?? {};
  const want = [
    ...Object.values(noel).map(f => `/voice/${f}`),
    ...Object.values(kailia).map(f => `/audio/${f}`),
  ].filter(p => existsSync(`public${p}`));
  const missing = want.filter(p => !(p in mouth));
  expect(missing, 'run: python3 scripts/mouth-levels.py').toEqual([]);
  for (const p of want) expect(mouth[p], p).toMatch(/^[0-4]*$/);
});

test('the talk mouth sheets exist', () => {
  for (const m of Object.values(TALK_MOUTHS)) {
    expect(existsSync(`public${m.sheet}`), m.sheet).toBe(true);
    expect(existsSync(`public${m.portrait}`), m.portrait).toBe(true);
  }
});
