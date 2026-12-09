'use client';

import { useEffect, useState } from 'react';
import RollingNoel from '@/components/characters/RollingNoel';
import { rollDistance, POSE_PX, SHEET_BALL } from '@/lib/noelRoll';

// the Trail's three painted strips (app/play/trail-walk), in a 300-high scene
const BANDS = [
  { src: '/art/trail/far.webp', top: 0, h: 122, fade: 0 },
  { src: '/art/trail/mid.webp', top: 88, h: 132, fade: 26 },
  { src: '/art/trail/near.webp', top: 190, h: 110, fade: 24 },
];
const SCENE_H = 300;
/** where feet touch the meadow path, px above the scene bottom (Trail's FEET) */
export const ROLL_FEET = 28;

export default function NoelRollStage() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const [run, setRun] = useState(0);
  const [from, setFrom] = useState<'left' | 'right'>('left');
  const [curl, setCurl] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const p = new URLSearchParams(window.location.search);
      setQ(p);
      if (p.get('from') === 'right') setFrom('right');
      if (p.get('curl') === '1') setCurl(true);
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  const [k, setK] = useState(1);
  const [vw, setVw] = useState(390);
  useEffect(() => {
    // filming: the scene fills the whole frame
    const film = new URLSearchParams(window.location.search).get('film') === '1';
    const fit = () => { setVw(window.innerWidth); setK(film ? window.innerHeight / SCENE_H : Math.min(window.innerHeight * 0.62, window.innerWidth * 0.75, 560) / SCENE_H); };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  // see-through filming: nothing behind the page either
  useEffect(() => {
    if (q?.get('bg') !== 'none') return;
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
  }, [q]);
  if (!q) return null;
  const held = q.get('t') !== null ? Number(q.get('t')) : undefined;
  const film = q.get('film') === '1';
  const bare = q.get('bg') === 'none';
  // Noel standing (about 1.5 balls tall) always fits the width
  const ball = Math.min(84 * k, vw * 0.22);
  // curling up where he stands: the whole short roll is centred in the scene
  const shift = curl ? (rollDistance({ curl }) * ball / 4) * (from === 'left' ? 1 : -1) : 0;
  const box = ball * POSE_PX.ready[1] / SHEET_BALL;

  return (
    <main className={`${film ? 'h-screen overflow-hidden' : 'min-h-screen'} flex flex-col items-center justify-center gap-4`}
      style={{ background: bare ? 'transparent' : '#151A33' }}>
      <div data-roll-scene className="relative w-full overflow-hidden"
        style={{ height: SCENE_H * k, background: bare ? 'transparent' : 'linear-gradient(180deg, #6cc8f5 0%, #bfe7fb 52%, #e3f6ff 66%)' }}>
        {!bare && BANDS.map(b => (
          <div key={b.src} className="absolute left-0 right-0" style={{
            top: b.top * k, height: b.h * k,
            ...(b.fade ? { maskImage: `linear-gradient(to bottom, transparent 0, #000 ${b.fade * k}px)`, WebkitMaskImage: `linear-gradient(to bottom, transparent 0, #000 ${b.fade * k}px)` } : {}),
            backgroundImage: `url(${b.src})`, backgroundRepeat: 'repeat-x', backgroundSize: 'auto 100%', backgroundPosition: 'center',
          }} />
        ))}
        <div data-roll-ground className="absolute left-0 right-0" style={{ bottom: ROLL_FEET * k, height: 0 }} />
        <RollingNoel key={`${run}-${from}-${curl}`} size={ball} from={from} curl={curl} t={held} delay={held === undefined ? 0.4 : 0}
          style={{ position: 'absolute', bottom: ROLL_FEET * k, left: '50%', marginLeft: -box / 2 + shift }} />
      </div>
      {!film && (
        <div className="flex flex-wrap justify-center gap-3 px-3">
          <button type="button" onClick={() => setRun(r => r + 1)}
            className="px-6 py-3 font-extrabold text-lg" style={{ background: '#F4AE3F', color: '#1F2340', borderRadius: '22px 6px 22px 6px', border: '3px solid #1F2340' }}>
            Roll again
          </button>
          <button type="button" onClick={() => { setFrom(f => (f === 'left' ? 'right' : 'left')); setRun(r => r + 1); }}
            className="px-6 py-3 font-extrabold text-lg" style={{ background: '#FFF7E6', color: '#1F2340', borderRadius: '22px 6px 22px 6px', border: '3px solid #1F2340' }}>
            From the {from === 'left' ? 'right' : 'left'}
          </button>
          <button type="button" onClick={() => { setCurl(c => !c); setRun(r => r + 1); }}
            className="px-6 py-3 font-extrabold text-lg" style={{ background: '#FFF7E6', color: '#1F2340', borderRadius: '22px 6px 22px 6px', border: '3px solid #1F2340' }}>
            {curl ? 'Roll in' : 'Curl up first'}
          </button>
        </div>
      )}
    </main>
  );
}
