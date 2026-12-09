import { test, expect, type Page } from '@playwright/test';
import { SIZES } from './helpers';
import { rollPose, rollTimes } from '../../lib/noelRoll';

// Noel's roll-in entrance (/lab/noel-roll, components/characters/RollingNoel.tsx).
// Floating characters once slipped past the checks and Kelvin was upset, so
// this looks at what is DRAWN: the ball's bottom must touch the meadow path
// whenever the motion says he is on the ground, only one Noel picture may
// show at a time, and he must end whole and inside the scene.

async function measure(page: Page) {
  return page.evaluate(() => {
    const ground = document.querySelector('[data-roll-ground]')!.getBoundingClientRect().top;
    const scene = document.querySelector('[data-roll-scene]')!.getBoundingClientRect();
    const root = document.querySelector('[data-noel-roll]') as HTMLElement;
    const shown = [...root.querySelectorAll<HTMLElement>('[data-roll-pose]')].filter(e => getComputedStyle(e).opacity !== '0');
    const ball = root.querySelector<HTMLElement>('[data-roll-pose="ball"]')!;
    const b = ball.getBoundingClientRect();
    const size = ball.offsetWidth * 0.8; // the ball fills 80 % of its square picture (BALL_FILL)
    const pose = shown[0];
    const p = pose.getBoundingClientRect();
    return {
      ground, sceneTop: scene.top, sceneBottom: scene.bottom, sceneLeft: scene.left, sceneRight: scene.right,
      frame: root.dataset.noelRoll, shown: shown.map(e => e.dataset.rollPose),
      // a turned square's box is centred on the ball's middle
      ballMid: b.top + b.height / 2, size, poseTop: p.top, poseBottom: p.bottom, poseLeft: p.left, poseRight: p.right,
    };
  });
}

// the phone upright and sideways, and a 16:9 video frame as the film export takes it
const VIEWS = [...SIZES.map(s => ({ ...s, q: '' })), { name: 'video frame', width: 960, height: 540, q: 'film=1&' }];
for (const size of VIEWS) {
  test(`Noel's roll: the ball touches the ground and only one Noel shows (${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    // moments he is on the ground: rocking, and right on each bounce's landing
    const T = rollTimes();
    const C = rollTimes({ curl: true });
    // moments he is on the ground: right on each bounce's landing, rocking, sitting,
    // getting up, standing; and curling up first
    const moments: [number, string][] = [
      [1.7 * 0.8 / 3, ''], [1.7 * 1.6 / 3, ''], [T.rock + 0.1, ''], [T.rock + 0.3, ''], [T.sit + 0.4, ''], [T.getup + 0.1, ''], [T.end + 0.1, ''],
      [0.1, 'curl=1&'], [0.38, 'curl=1&'], [0.52, 'curl=1&'], [C.roll, 'curl=1&'], [C.end + 0.1, 'curl=1&'],
    ];
    for (const [t, extra] of moments) {
      const o = extra ? { curl: true } : {};
      await page.goto(`/lab/noel-roll?${size.q}${extra}t=${t}`);
      await page.waitForSelector('[data-noel-roll]');
      const m = await measure(page);
      const pose = rollPose(t, o);
      expect(m.shown, `t=${t}`).toHaveLength(1);
      expect(m.frame, `t=${t} ${extra}`).toBe(pose.frame);
      if (pose.frame === 'ball') {
        const bottom = m.ballMid + (m.size / 2) * pose.sy; // squash is anchored at the ground
        expect(Math.abs(bottom - m.ground), `ball bottom vs ground at t=${t}`).toBeLessThan(1.5 + pose.lift * m.size / 2);
      } else {
        expect(Math.abs(m.poseBottom - m.ground), `feet vs ground at t=${t}`).toBeLessThan(1.5);
      }
      if (pose.frame !== 'ball') {
        // whole and inside the scene once he has arrived
        expect(m.poseTop).toBeGreaterThanOrEqual(m.sceneTop);
        expect(m.poseLeft).toBeGreaterThanOrEqual(m.sceneLeft);
        expect(m.poseRight).toBeLessThanOrEqual(m.sceneRight);
      }
    }
  });
}

test("Noel's roll plays by itself to the end and stands on his spot", async ({ page }) => {
  await page.goto('/lab/noel-roll');
  await expect(page.locator('[data-noel-roll]')).toHaveAttribute('data-noel-roll', 'ball');
  await expect(page.locator('[data-noel-roll]')).toHaveAttribute('data-noel-roll', 'tada', { timeout: 8000 });
  await expect(page.locator('[data-noel-roll]')).toHaveAttribute('data-noel-roll', 'ready', { timeout: 3000 });
  // "Roll again" starts it over
  await page.getByRole('button', { name: 'Roll again' }).tap().catch(() => page.getByRole('button', { name: 'Roll again' }).click());
  await expect(page.locator('[data-noel-roll]')).toHaveAttribute('data-noel-roll', 'ball');
});

// His scarf flies BEHIND the ball and touches it, rolling in from either side
// (the ads thread caught it floating ahead of him, apart, in the right-to-left clip).
for (const from of ['left', 'right'] as const) {
  test(`Noel's roll: the flying scarf trails behind him and stays attached (from the ${from})`, async ({ page }) => {
    for (const t of [0.4, 0.8, 1.1]) {
      await page.goto(`/lab/noel-roll?from=${from}&t=${t}`);
      await page.waitForSelector('[data-noel-roll="ball"]');
      const box = await page.evaluate(() => {
        const vis = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find(e => getComputedStyle(e).opacity !== '0');
        const ball = vis('[data-roll-pose="ball"]')!.getBoundingClientRect();
        const tail = vis('[data-roll-tail]')?.getBoundingClientRect();
        return { ball: ball.toJSON() as DOMRect, tail: tail?.toJSON() as DOMRect | undefined };
      });
      expect(box.tail, `scarf showing at t=${t}`).toBeTruthy();
      const ballMid = box.ball.left + box.ball.width / 2;
      const tailMid = box.tail!.left + box.tail!.width / 2;
      // rolling right (from the left) the scarf is on his left, and the other way round
      if (from === 'left') expect(tailMid, `t=${t}`).toBeLessThan(ballMid);
      else expect(tailMid, `t=${t}`).toBeGreaterThan(ballMid);
      // its root reaches into the ball's square
      const overlap = Math.min(box.tail!.right, box.ball.right) - Math.max(box.tail!.left, box.ball.left);
      expect(overlap, `scarf touches him at t=${t}`).toBeGreaterThan(0);
    }
  });
}
