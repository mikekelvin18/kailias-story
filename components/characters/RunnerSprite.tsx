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
  /** 'walk': Kelvin's 4-pose walk (Kailia only; Noel runs instead) */
  action: 'run' | 'jump' | 'idle' | 'walk';
  width: number;
  height: number;
  fps?: number;
  className?: string;
  style?: React.CSSProperties;
}

export default function RunnerSprite({ character, action: asked, width, height, fps, className, style }: Props) {
  // only Kailia has walk pictures; Noel trots with his run
  const action = asked === 'walk' && character !== 'kailia' ? 'run' : asked;
  const imgFps = fps ?? 8;
  const [frame, setFrame] = useState(0);
  const [ready, setReady] = useState(false);
  // Round 11 QA (Potion Sort tab crash): each cycle (stand, run, jump) gets
  // ONE moving canvas the first time it is used and keeps it, paused and
  // hidden while another cycle plays. Before, every switch built a new WebGL
  // drawing context: 500+ in four Potion Sort levels, enough to crash a tab.
  type Act = 'run' | 'jump' | 'idle' | 'walk';
  const [used, setUsed] = useState<Act[]>([action]);
  if (!used.includes(action)) setUsed([...used, action]);
  const [rigOk, setRigOk] = useState<Partial<Record<Act, boolean>>>({});
  const onRigReady = useMemo(() => ({
    idle: (r: boolean) => setRigOk(o => ({ ...o, idle: r })),
    run: (r: boolean) => setRigOk(o => ({ ...o, run: r })),
    jump: (r: boolean) => setRigOk(o => ({ ...o, jump: r })),
  }), []);
  // the walk has no moving-parts rig: its four drawn poses are the motion
  const rigReady = action !== 'walk' && !!rigOk[action];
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
    // Kailia's walk pictures are fetched early too, so her first step never blinks
    if (character === 'kailia') for (const u of WALK_URLS()) { const w = new window.Image(); w.src = u; }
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
    const n = action === 'walk' ? WALK_ORDER.length : FRAMES[action];
    setFrame(0);
    // the moving drawing plays its own frames; this count is for the plain fallback
    if (rigReady) return;
    // a walk step every ~120 ms (Kelvin's sheet notes)
    const ms = action === 'walk' ? 125 : 1000 / imgFps;
    const id = setInterval(() => setFrame(f => action === 'jump' ? Math.min(f + 1, n - 1) : (f + 1) % n), ms);
    return () => clearInterval(id);
  }, [action, imgFps, rigReady]);

  // While the run frames are still preloading, hold on a STATIC run frame
  // (run-1) rather than the idle portrait — the portrait is a tall
  // full-body image, and squeezing it into this box's short/wide aspect
  // via objectFit:contain leaves most of the box empty, which reads as a
  // faded/translucent character rather than just "not animated yet".
  // The plain standing picture (used without WebGL); moving cycles are drawn
  // as stacked backgrounds below, so no picture ever swaps its file (round 12)
  void ready;
  const src = characterArt(character, 'portrait-front');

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
  const boxOf = (a: Exclude<Act, 'walk'>) => {
    if (!dims) return null;
    const [rw, rh] = a === 'idle' ? dims.idle : dims.run;
    const k = Math.min(width / rw, height / rh);
    const [cw, ch] = dims[a];
    const floor = (height + rh * k) / 2;
    return { left: (width - cw * k) / 2, top: floor - ch * k, w: cw * k, h: ch * k };
  };

  return (
    <span className={className} style={{ display: 'inline-block', position: 'relative', width, height, verticalAlign: 'bottom', ...style }}>
     {/* each stride lifts her a little and lands with a squash (round 13) */}
     <span className={action === 'run' ? 'kp-run-bob' : action === 'walk' ? 'kp-walk-bob' : undefined} style={{ display: 'block', position: 'absolute', inset: 0, transformOrigin: '50% 100%' }}>
      {/* Round 12 QA: the plain picture is only the fallback. Once the
          moving drawing is up it leaves the page (it was an invisible second
          Kailia picture swapping its file 8–10 times a second), and it steps
          away while a full-screen pop-up shows its own (overlayPictures.ts). */}
      {!rigReady && !underOverlay && action !== 'walk' && action !== 'idle' && (
          <span data-fallback-frames={action} role="img" aria-label={character} className="character-art-shadow" style={{ display: 'block', position: 'relative', width, height }}>
            {frameUrls(character, action).map((u, i) => (
              <span key={u} data-frame-on={i === frame ? '' : undefined}
                style={{ position: 'absolute', inset: 0, backgroundImage: `url(${u})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%',
                  visibility: i === frame ? 'visible' : 'hidden' }} />
            ))}
          </span>
      )}
      {!rigReady && !underOverlay && (action === 'walk' || action === 'idle') && (
        // Round 13 (animation review): with no WebGL (many computers without
        // a graphics chip, and Muse's browser) this plain version is all a
        // child sees, so it must move too. Every frame of the cycle is its
        // own picture that never changes its file; only which one shows
        // changes (no "decoding failed", round 12), and standing breathes.
        action === 'idle' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={character} width={width} height={height} data-fallback-frames="idle"
            className="character-art-shadow art-breathe"
            style={{ display: 'block', objectFit: 'contain', width, height, transformOrigin: '50% 100%' }} />
        ) : (
          // Kelvin's walk: left step, pass, right step, pass (sheet frames
          // 2, 1, 4, 1; his frames 3 and 4 are nearly the same pose)
          <span data-walk-frames role="img" aria-label={character} className="character-art-shadow" style={{ display: 'block', position: 'relative', width, height }}>
            {WALK_URLS().map((u, i) => (
              // painted as backgrounds, not <img>: one Kailia picture in the
              // page, and nothing ever swaps a picture's file (round 12)
              <span key={u} data-frame-on={WALK_ORDER[frame % WALK_ORDER.length] === i ? '' : undefined}
                style={{ position: 'absolute', inset: 0, backgroundImage: `url(${u})`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: '50% 100%',
                  visibility: WALK_ORDER[frame % WALK_ORDER.length] === i ? 'visible' : 'hidden' }} />
            ))}
          </span>
        )
      )}
      {used.map(a => {
        if (a === 'walk') return null;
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
    </span>
  );
}

// Kelvin's four walk pictures (index 0 = standing) and the order they play in
const WALK_ORDER = [1, 0, 3, 0];
let walkUrls: string[] | null = null;
function WALK_URLS() {
  return walkUrls ??= [1, 2, 3, 4].map(i => characterArt('kailia', `walk-${i}` as `walk-${1 | 2 | 3 | 4}`));
}

// one array per character and cycle, so RigCanvas sees the same frames prop every render
const URLS: Partial<Record<string, string[]>> = {};
function frameUrls(character: 'kailia' | 'noel', cycle: Cycle) {
  return URLS[`${character}-${cycle}`] ??= Array.from({ length: FRAMES[cycle] }, (_, i) =>
    characterArt(character, `${cycle}-${i + 1}` as `run-${1 | 2 | 3 | 4 | 5}` | `jump-${1 | 2 | 3 | 4}`));
}
