'use client';

// ── Kailia on the world map ──
// She stands on the land she is at, alive (the rigged portrait breathes and
// blinks). Tap another land and she WALKS there along the golden trail with
// Kelvin's four walk pictures, turning the way she goes and kicking up
// little dust puffs, then the land's card opens (the page decides when; it
// gives every copy of the map the same walk time, see walkMs()).
// Back from a won game she throws her arms up in Kelvin's cheer pose with a
// burst of stars on that land.
//
// The map is drawn twice (upright and sideways, CSS shows one), so this
// component only draws; the page owns the timing. Positions use the same
// calc() as the islands, so she lines up with them however the map is
// squeezed (--kp-map-s / --kp-map-sy / --kp-map-dy).
//
// Pictures never change their file while showing (round 12 rule): the rig,
// the walk frames and the cheer pose are all mounted, only one is visible;
// the walk and cheer are background pictures, so the page still holds just
// one Kailia <img> (round 12 checks count them).

import { useEffect, useRef, useState } from 'react';
import KailiaSprite from '@/components/characters/KailiaSprite';
import { characterArt } from '@/components/characters/characters.config';

export interface Pt { x: number; y: number }

/** how long a walk over `stops` trail sections takes (the same for both maps) */
export function walkMs(stops: number): number {
  return Math.round(Math.min(1800, Math.max(700, 400 * stops)));
}

/** points along the trail from land `from` to land `to` (indexes into `lands`),
 *  following the same curves the trail is drawn with */
export function trailRoute(lands: Pt[], from: number, to: number): Pt[] {
  const pts: Pt[] = [];
  const step = from < to ? 1 : -1;
  for (let i = from; i !== to; i += step) {
    const a = lands[i], b = lands[i + step];
    // the drawn curve always runs from the lower index to the higher one
    const [p0, p3] = step > 0 ? [a, b] : [b, a];
    const midY = (p0.y + p3.y) / 2;
    const c1 = { x: p0.x, y: midY }, c2 = { x: p3.x, y: midY };
    const seg: Pt[] = [];
    for (let k = 0; k <= 24; k++) {
      const t = k / 24, u = 1 - t;
      seg.push({
        x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x,
        y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y,
      });
    }
    if (step < 0) seg.reverse();
    if (pts.length) seg.shift();
    pts.push(...seg);
  }
  return pts.length ? pts : [lands[to]];
}

// Kelvin's walk: pictures 2,1,4,1 every 125 ms (his 3 and 4 are nearly the
// same). Stacked background pictures, no <img>: nothing that could report
// "loading failed", and no extra Kailia picture in the page.
const WALK_ORDER = [1, 0, 3, 0];
const WALK = [1, 2, 3, 4].map(i => characterArt('kailia', `walk-${i}` as `walk-${1 | 2 | 3 | 4}`));

function WalkFrames({ walking, left }: { walking: boolean; left: boolean }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!walking) return;
    const id = setInterval(() => setStep(n => n + 1), 125);
    return () => clearInterval(id);
  }, [walking]);
  const showing = WALK_ORDER[step % WALK_ORDER.length];
  return (
    <div data-walk-frames className="absolute inset-0 character-art-shadow" style={{ transform: left ? 'scaleX(-1)' : undefined }}>
      {WALK.map((u, i) => (
        <span key={u} className="absolute inset-0" style={{ backgroundImage: `url(${u})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%',
          visibility: showing === i ? 'visible' : 'hidden' }} />
      ))}
    </div>
  );
}

interface Props {
  /** every main land's centre, in the map's viewBox */
  lands: Pt[];
  vbw: number;
  vbh: number;
  /** the land she stands on */
  at: number;
  /** a walk in progress: from → to, numbered so a new walk restarts */
  walk: { from: number; to: number; n: number } | null;
  /** bump to make her cheer where she stands */
  cheer: number;
  /** where she stands on an island, relative to its centre (front-left grass) */
  offset: Pt;
  size: number;
}

function place(el: HTMLElement, p: Pt, vbw: number, vbh: number) {
  el.style.left = `calc(50% + (${(p.x / vbw) * 100}% - 50%) * var(--kp-map-s, 1))`;
  el.style.top = `calc(50% + (${(p.y / vbh) * 100}% - 50%) * var(--kp-map-sy, 1) + var(--kp-map-dy, 0px))`;
}

export default function MapKailia({ lands, vbw, vbh, at, walk, cheer, offset, size }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const [cheering, setCheering] = useState(false);
  // the page hands over fresh arrays every render: read them through a ref,
  // so a re-render never restarts a walk
  const geo = useRef({ lands, offset, vbw, vbh });
  useEffect(() => { geo.current = { lands, offset, vbw, vbh }; });
  const geoKey = `${vbw}x${vbh}:${offset.x},${offset.y}:${lands.map(p => `${p.x},${p.y}`).join(';')}`;

  // standing: on her land's front-left grass
  useEffect(() => {
    if (walk || !box.current) return;
    const { lands, offset, vbw, vbh } = geo.current;
    const l = lands[at];
    if (l) place(box.current, { x: l.x + offset.x, y: l.y + offset.y }, vbw, vbh);
  }, [walk, at, geoKey]);

  // walking: along the trail, stepping off the grass onto the path at the
  // start and back onto the next island's grass at the end
  useEffect(() => {
    if (!walk || !box.current) return;
    const el = box.current;
    const { lands, offset, vbw, vbh } = geo.current;
    const route = trailRoute(lands, walk.from, walk.to);
    const lens = [0];
    for (let i = 1; i < route.length; i++) lens.push(lens[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y));
    const total = lens[lens.length - 1] || 1;
    const ms = walkMs(Math.abs(walk.to - walk.from));
    let t0 = 0, raf = 0, face: 'left' | 'right' | null = null, k = 0;
    setWalking(true);
    const frame = (now: number) => {
      if (!t0) t0 = now;
      const f = Math.min(1, (now - t0) / ms);
      const e = f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f); // gentle start and stop
      const d = e * total;
      while (k < lens.length - 2 && lens[k + 1] < d) k++;
      const a = route[k], b = route[k + 1] ?? a, span = (lens[k + 1] ?? lens[k]) - lens[k] || 1;
      const s = Math.min(1, Math.max(0, (d - lens[k]) / span));
      // on the grass at both ends, on the path in between
      const off = Math.min(1, Math.min(f, 1 - f) / 0.18);
      const ow = 1 - off;
      place(el, { x: a.x + (b.x - a.x) * s + offset.x * ow, y: a.y + (b.y - a.y) * s + offset.y * ow }, vbw, vbh);
      const dx = b.x - a.x;
      if (Math.abs(dx) > 0.4) {
        const nf = dx < 0 ? 'left' : 'right';
        if (nf !== face) { face = nf; setFacing(nf); }
      }
      if (f < 1) raf = requestAnimationFrame(frame);
      else setWalking(false);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); setWalking(false); };
  }, [walk]);

  // cheering: arms up for a moment, with a burst of stars
  useEffect(() => {
    if (!cheer) return;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- a cheer plays when the page asks for one */
    setCheering(true);
    const t = setTimeout(() => setCheering(false), 2200);
    return () => clearTimeout(t);
  }, [cheer]);

  const h = Math.round(size * 1.3);
  const show = walking ? 'walk' : cheering ? 'cheer' : 'stand';
  return (
    <div ref={box} data-actor="Kailia" data-map-kailia={show} className="absolute"
      style={{ width: size, height: h, transform: 'translate(-50%, -50%)', pointerEvents: 'none', zIndex: 3 }}>
      {/* a soft shadow on the ground under her feet */}
      <span aria-hidden="true" className="absolute rounded-[50%]" style={{ left: '18%', right: '18%', bottom: '-3%', height: '9%', background: 'rgba(30,20,50,0.28)', filter: 'blur(1.5px)' }} />
      {/* standing: the rigged portrait (breathes, blinks, sways her hair) */}
      <div className="absolute inset-0 flex items-end justify-center" style={{ visibility: show === 'stand' ? 'visible' : 'hidden' }}>
        <KailiaSprite size={size} expression="happy" />
      </div>
      {/* walking: Kelvin's walk pictures, facing the way she goes */}
      <div className="absolute inset-0" style={{ visibility: show === 'walk' ? 'visible' : 'hidden' }}>
        <WalkFrames walking={walking} left={facing === 'left'} />
        {walking && [0, 1, 2].map(i => (
          <span key={i} aria-hidden="true" className="map-dust absolute rounded-full"
            style={{ left: facing === 'right' ? '18%' : '62%', bottom: 0, width: size * 0.22, height: size * 0.22, animationDelay: `${i * 0.18}s` }} />
        ))}
      </div>
      {/* cheering: Kelvin's arms-up pose, hopping, with stars bursting out */}
      <div className={`absolute inset-0 ${cheering ? 'map-cheer-hop' : ''}`} style={{ visibility: show === 'cheer' ? 'visible' : 'hidden', transformOrigin: '50% 100%' }}>
        <span className="absolute inset-0 character-art-shadow" style={{ backgroundImage: `url(${characterArt('kailia', 'cheer')})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%' }} />
      </div>
      {cheering && (
        <span aria-hidden="true" className="absolute left-1/2 top-[35%]" style={{ width: 0, height: 0 }}>
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className="map-cheer-star absolute" style={{
              ['--a' as string]: `${i * 36}deg`, ['--r' as string]: `${size * (0.75 + (i % 2) * 0.3)}px`, animationDelay: `${(i % 3) * 0.08}s`,
            } as React.CSSProperties}>
              {/* gold with a dark amber edge, so they show on the pale day sky and the night one */}
              <svg viewBox="0 0 24 24" width={i % 2 ? 16 : 22} height={i % 2 ? 16 : 22} style={{ filter: 'drop-shadow(0 1px 1.5px rgba(120,53,15,0.45))' }}>
                <path d="M12 1.8l2.9 6.6 7.2.7-5.4 4.8 1.6 7.1L12 17.3 5.7 21l1.6-7.1L1.9 9.1l7.2-.7z" fill={i % 3 ? '#FACC15' : '#FB923C'} stroke="#92400E" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
