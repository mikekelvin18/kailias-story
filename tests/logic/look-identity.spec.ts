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
