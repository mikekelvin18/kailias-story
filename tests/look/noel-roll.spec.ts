import { test, expect, type Page } from '@playwright/test';
import { SIZES } from './helpers';
import { ROLL_DURATION, ROLL_TIMES, rollPose } from '../../lib/noelRoll';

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
    const size = ball.offsetWidth;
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
    const moments = [ROLL_TIMES.rock + 0.1, ROLL_TIMES.rock + 0.3, 1.6 * 0.8 / 3, 1.6 * 1.6 / 3, ROLL_TIMES.sit + 0.4, ROLL_DURATION + 0.1];
    for (const t of moments) {
      await page.goto(`/lab/noel-roll?${size.q}t=${t}`);
      await page.waitForSelector('[data-noel-roll]');
      const m = await measure(page);
      const pose = rollPose(t);
      expect(m.shown, `t=${t}`).toHaveLength(1);
      expect(m.frame).toBe(pose.frame);
      if (pose.frame === 'ball') {
        const bottom = m.ballMid + (m.size / 2) * pose.sy; // squash is anchored at the ground
        expect(Math.abs(bottom - m.ground), `ball bottom vs ground at t=${t}`).toBeLessThan(1.5 + pose.lift * m.size / 2);
      } else {
        expect(Math.abs(m.poseBottom - m.ground), `feet vs ground at t=${t}`).toBeLessThan(1.5);
      }
      if (t > ROLL_TIMES.sit) {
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
  await expect(page.locator('[data-noel-roll]')).toHaveAttribute('data-noel-roll', 'stand', { timeout: 8000 });
  // "Roll again" starts it over
  await page.getByRole('button', { name: 'Roll again' }).tap().catch(() => page.getByRole('button', { name: 'Roll again' }).click());
  await expect(page.locator('[data-noel-roll]')).toHaveAttribute('data-noel-roll', 'ball');
});
