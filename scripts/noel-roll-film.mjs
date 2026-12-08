// Films Noel's roll-in entrance as see-through PNG frames for the ads and the
// cartoon (Kelvin 2026-12-08), plus a .mov with transparency and an .mp4 on the
// painted trail. Needs a running build with jump links on:
//   KAILIA_JUMP_LINKS=on npx next start -p 3100
//   node scripts/noel-roll-film.mjs [outDir] [--from=right] [--curl] [--fps=30] [--height=1080]
// Every frame is a held moment (?t=), so the film runs at true speed however
// slow the machine is.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const out = args.find(a => !a.startsWith('--')) || 'noel-roll-film';
const opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) || `=${d}`).split('=')[1];
const from = opt('from', 'left');
const fps = Number(opt('fps', 30));
const H = Number(opt('height', 1080));
const W = Math.round(H * 16 / 9);
const base = process.env.BASE_URL || 'http://localhost:3100';
const curl = args.includes('--curl');
// the entrance (lib/noelRoll.ts rollTimes().end: 3.75 s, 0.6 s more curling up first) plus a short hold
const DURATION = (curl ? 4.35 : 3.75) + 0.65;
const name = `noel-roll-${curl ? 'curl-' : ''}${from}`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W / 2, height: H / 2 }, deviceScaleFactor: 2 });
for (const look of ['clear', 'trail']) {
  const dir = `${out}/${name}-${look}`;
  mkdirSync(dir, { recursive: true });
  const n = Math.round(DURATION * fps);
  for (let i = 0; i < n; i++) {
    const t = (i / fps).toFixed(4);
    await page.goto(`${base}/lab/noel-roll?film=1&from=${from}${curl ? '&curl=1' : ''}&t=${t}${look === 'clear' ? '&bg=none' : ''}`);
    await page.waitForSelector('[data-noel-roll]');
    if (i === 0) await page.waitForTimeout(1500); // first frame: let every painting load once (then cached)
    else await page.waitForTimeout(120);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${dir}/f${String(i).padStart(4, '0')}.png`, omitBackground: look === 'clear' });
  }
  if (look === 'clear') {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/f%04d.png`,
      '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', `${out}/${name}-clear.mov`]);
  } else {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/f%04d.png`,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', `${out}/${name}-trail.mp4`]);
  }
}
await browser.close();
console.log(`frames and films in ${out}/`);
