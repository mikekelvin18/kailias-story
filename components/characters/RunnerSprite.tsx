// Running-scene sprite for the side-scroller "Kailia's Trail" — cycles
// through the real run-cycle art (public/characters/{kailia,noel}/
// run-{1..5}.png) so arms and legs actually swing while she runs, instead
// of a single static side-profile portrait (which only ever shows one
// arm — fine for a standing portrait, wrong for "running"). Idle uses the
// smooth front-facing portrait, matching the rest of the site.
//
// Where WebGL is available the cycle plays through the mesh rig instead
// (RigCanvas + RUN_RIGS in rigs.ts): the same drawn frames, but with hair,
// cape and scarf streaming behind, and the idle portrait blinking and
// breathing. The plain <img> below stays as the fallback.
//
// action="jump" plays the drawn jump (jump-1…jump-4: crouch, take off, in
// the air, land) once and holds the landing; the caller switches back to
// run or idle when the hop is over (about half a second at the default 8 fps).

'use client';

import { useEffect, useMemo, useState } from 'react';
import { characterArt } from './characters.config';
import RigCanvas from './RigCanvas';
import { JUMP_RIGS, RUN_RIGS, rigFor } from './rigs';
import { useHiddenUnderOverlay } from './overlayPictures';

type Cycle = 'run' | 'jump';
const FRAMES: Record<Cycle, number> = { run: 5, jump: 4 };

interface Props {
  character: 'kailia' | 'noel';
  action: 'run' | 'jump' | 'idle';
  width: number;
  height: number;
  fps?: number;
  className?: string;
  style?: React.CSSProperties;
}

export default function RunnerSprite({ character, action, width, height, fps, className, style }: Props) {
  const imgFps = fps ?? 8;
  const [frame, setFrame] = useState(0);
  const [ready, setReady] = useState(false);
  // Round 11 QA (Potion Sort tab crash): each cycle (stand, run, jump) gets
  // ONE moving canvas the first time it is used and keeps it, paused and
  // hidden while another cycle plays. Before, every switch built a new WebGL
  // drawing context: 500+ in four Potion Sort levels, enough to crash a tab.
  type Act = 'run' | 'jump' | 'idle';
  const [used, setUsed] = useState<Act[]>([action]);
  if (!used.includes(action)) setUsed([...used, action]);
  const [rigOk, setRigOk] = useState<Partial<Record<Act, boolean>>>({});
  const onRigReady = useMemo(() => ({
    idle: (r: boolean) => setRigOk(o => ({ ...o, idle: r })),
    run: (r: boolean) => setRigOk(o => ({ ...o, run: r })),
    jump: (r: boolean) => setRigOk(o => ({ ...o, jump: r })),
  }), []);
  const rigReady = !!rigOk[action];
  const underOverlay = useHiddenUnderOverlay();
  // picture sizes (px of the art) of each cycle's shared box and of the portrait
  const [dims, setDims] = useState<Record<Cycle | 'idle', [number, number]> | null>(null);

  // Preload every run frame before the animation ever swaps `src` between
  // them — without this, cycling src 8x/sec on a cold cache leaves the
  // <img> showing a blank/loading frame most of the time, which (combined
  // with the drop-shadow filter) reads as a dark silhouette instead of Noel.
  useEffect(() => {
    let cancelled = false;
    let loaded = 0;
    const urls = [...frameUrls(character, 'run'), ...frameUrls(character, 'jump')];
    const imgs = urls.map(url => {
      const img = new window.Image();
      img.onload = img.onerror = () => {
        loaded += 1;
        if (!cancelled && loaded === urls.length) setReady(true);
      };
      img.src = url;
      return img;
    });
    const portrait = new window.Image();
    portrait.onload = () => {
      if (cancelled || !imgs.every(i => i.naturalWidth)) return;
      const box = (some: HTMLImageElement[]): [number, number] =>
        [Math.max(...some.map(i => i.naturalWidth)), Math.max(...some.map(i => i.naturalHeight))];
      setDims({ run: box(imgs.slice(0, FRAMES.run)), jump: box(imgs.slice(FRAMES.run)), idle: [portrait.naturalWidth, portrait.naturalHeight] });
    };
    // loaded after the run frames, so they have their sizes by then
    Promise.all(imgs.map(i => i.decode().catch(() => {}))).then(() => { portrait.src = characterArt(character, 'portrait-front'); });
    return () => { cancelled = true; };
  }, [character]);

  useEffect(() => {
    if (action === 'idle') { setFrame(0); return; }
    const n = FRAMES[action];
    setFrame(0);
    const id = setInterval(() => setFrame(f => action === 'jump' ? Math.min(f + 1, n - 1) : (f + 1) % n), 1000 / imgFps);
    return () => clearInterval(id);
  }, [action, imgFps]);

  // While the run frames are still preloading, hold on a STATIC run frame
  // (run-1) rather than the idle portrait — the portrait is a tall
  // full-body image, and squeezing it into this box's short/wide aspect
  // via objectFit:contain leaves most of the box empty, which reads as a
  // faded/translucent character rather than just "not animated yet".
  // Round 12 QA: the fallback picture no longer flips through the frames
  // (changing a picture's file 8–10 times a second is a picture that is
  // forever mid-decode: Muse's checker reads that as "decoding failed").
  // It holds one still frame per action, and a new action gets a new picture.
  void ready; void frame;
  const src = action === 'idle'
    ? characterArt(character, 'portrait-front')
    : frameUrls(character, action)[0];

  // a new rig object would restart the canvas, so build them only when these change
  const cycleRigs = useMemo(() => {
    const make = (c: Cycle) => { const rig = (c === 'run' ? RUN_RIGS : JUMP_RIGS)[character]; return fps ? { ...rig, fps } : rig; };
    return { run: make('run'), jump: make('jump') };
  }, [character, fps]);

  const idleSrc = characterArt(character, 'portrait-front');
  const idleRig = rigFor(idleSrc);
  // Fit like objectFit: contain. The run box sets the scale for both drawn
  // cycles, and the jump box stands on the run box's floor, so she stays the
  // same size when she jumps and the drawn take-off really lifts her.
  const boxOf = (a: Act) => {
    if (!dims) return null;
    const [rw, rh] = a === 'idle' ? dims.idle : dims.run;
    const k = Math.min(width / rw, height / rh);
    const [cw, ch] = dims[a];
    const floor = (height + rh * k) / 2;
    return { left: (width - cw * k) / 2, top: floor - ch * k, w: cw * k, h: ch * k };
  };

  return (
    <span className={className} style={{ display: 'inline-block', position: 'relative', width, height, verticalAlign: 'bottom', ...style }}>
      {/* Round 12 QA: the plain picture is only the fallback. Once the
          moving drawing is up it leaves the page (it was an invisible second
          Kailia picture swapping its file 8–10 times a second), and it steps
          away while a full-screen pop-up shows its own (overlayPictures.ts). */}
      {!rigReady && !underOverlay && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt={character}
          width={width}
          height={height}
          className="character-art-shadow"
          style={{ display: 'block', objectFit: 'contain', width, height }}
        />
      )}
      {used.map(a => {
        const box = boxOf(a);
        if (!box || (a === 'idle' && !idleRig)) return null;
        return (
          <span key={a} style={{ position: 'absolute', left: box.left, top: box.top, width: box.w, height: box.h, pointerEvents: 'none' }}>
            {a === 'idle'
              ? <RigCanvas src={idleSrc} rig={idleRig!} poke={0} onReady={onRigReady.idle} active={action === 'idle'} />
              : <RigCanvas src={`${a}:${character}`} frames={frameUrls(character, a)}
                  rig={cycleRigs[a]} poke={0} onReady={onRigReady[a]} active={action === a} />}
          </span>
        );
      })}
    </span>
  );
}

// one array per character and cycle, so RigCanvas sees the same frames prop every render
const URLS: Partial<Record<string, string[]>> = {};
function frameUrls(character: 'kailia' | 'noel', cycle: Cycle) {
  return URLS[`${character}-${cycle}`] ??= Array.from({ length: FRAMES[cycle] }, (_, i) =>
    characterArt(character, `${cycle}-${i + 1}` as `run-${1 | 2 | 3 | 4 | 5}` | `jump-${1 | 2 | 3 | 4}`));
}
