import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import path from 'node:path';
import { POSE_PX } from '../../lib/noelRoll';

// Kelvin 2026-12-09: "Rolling is good except it has white round thing under
// him", then "It still has it while rolling": the ball pictures too). The sheet paints a pale ground oval under his feet; scripts/noel-roll-art.py
// takes it off. A pale pixel in the bottom rows that touches the outside of
// the picture (not inside his dark outline) means the oval came back.

const ROOT = path.resolve(__dirname, '../..');

for (const dir of ['noel/roll', 'painted/noel/roll']) {
  for (const pose of [...Object.keys(POSE_PX), 'ball', 'ball-front']) {
    test(`no pale oval under Noel's ${pose} (${dir})`, async () => {
      const { data, info } = await sharp(path.join(ROOT, 'public/characters', dir, `${pose}.png`))
        .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const { width: w, height: h } = info;
      if (pose in POSE_PX) expect([w, h]).toEqual(POSE_PX[pose as keyof typeof POSE_PX]);
      const at = (x: number, y: number) => (y * w + x) * 4;
      // the drawn part's top and bottom (the ball pictures are padded squares)
      let top = h, bottom = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[at(x, y) + 3] > 40) { top = Math.min(top, y); bottom = y; }
      const pale = (x: number, y: number) => {
        const i = at(x, y);
        return data[i + 3] > 40 && Math.min(data[i], data[i + 1], data[i + 2]) > 150;
      };
      // walk in from both sides of each bottom row: the first drawn pixel
      // must be his dark outline, never something pale
      let bad = 0;
      for (let y = Math.floor(bottom - (bottom - top) * 0.15); y <= bottom; y++) {
        for (const dirX of [1, -1]) {
          let x = dirX === 1 ? 0 : w - 1;
          while (x >= 0 && x < w && data[at(x, y) + 3] <= 40) x += dirX;
          if (x >= 0 && x < w && pale(x, y)) bad++;
        }
      }
      expect(bad, 'pale pixels at the edge of his feet rows').toBeLessThan(3);
    });
  }
}
