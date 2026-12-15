// The front page's painted scene (Kelvin 2026-12-08): the painting fills the
// whole page behind everything, night forest 6 pm to 6 am, the same forest in
// morning light by day (Kelvin's own pictures). Kailia and Noel must STAND on
// the painted ground: `ground` is where the grass path is in the picture
// (0 = top, 1 = bottom), measured on the art. tests/look/grounded.spec.ts
// fails if their feet are not on that ground on a phone, sideways or a computer.

export type SkyPhase = 'day' | 'night';

export const FRONT_SCENES = {
  night: { painting: '/art/backdrops/forest-path.webp', width: 941, height: 1672, posY: 0.7, ground: 0.72,
    veil: 'linear-gradient(180deg, rgba(21,26,51,0.8) 0%, rgba(21,26,51,0.45) 30%, rgba(21,26,51,0) 52%)' },
  day: { painting: '/art/backdrops/forest-path-morning.webp', width: 941, height: 1672, posY: 0.7, ground: 0.72,
    veil: 'linear-gradient(180deg, rgba(21,26,51,0.42) 0%, rgba(21,26,51,0.14) 28%, rgba(21,26,51,0) 46%)' },
} as const;

/** The painted grass band in the picture: feet anywhere in it look grounded. */
export const GROUND_BAND = { top: 0.66, bottom: 0.86 };

/** Where a picture row (0..1 of the picture) lands on a screen of vw x vh,
 *  for a full-screen picture drawn with object-fit: cover. */
export function sceneY(frac: number, vw: number, vh: number, s: { width: number; height: number; posY: number }): number {
  const scale = Math.max(vw / s.width, vh / s.height);
  const drawn = s.height * scale;
  return (vh - drawn) * s.posY + frac * drawn;
}

/** The painted lanterns, measured on both paintings (same spots by day and
 *  by night): centre x/y and radius, as fractions of the picture's width
 *  (x, r) and height (y). The Lantern Gate lays a warm glow on each one. */
export const LANTERNS: ReadonlyArray<{ x: number; y: number; r: number }> = [
  { x: 130 / 941, y: 290 / 1672, r: 56 / 941 },
  { x: 255 / 941, y: 510 / 1672, r: 30 / 941 },
  { x: 788 / 941, y: 262 / 1672, r: 30 / 941 },
  { x: 873 / 941, y: 412 / 1672, r: 38 / 941 },
  { x: 863 / 941, y: 735 / 1672, r: 32 / 941 },
];

/** Where Kailia and Noel stand on this screen and how big they are (front
 *  page and Lantern Gate use the same numbers, so the hand-over is seamless). */
export function castLayout(vw: number, vh: number, phase: SkyPhase = 'night'): { feet: number; compact: boolean; scale: number } {
  const s = FRONT_SCENES[phase];
  // characters grow with the painting (same size against the trees on a
  // phone or a big screen), but never taller than a quarter of the screen
  const drawn = s.height * Math.max(vw / s.width, vh / s.height);
  const kailia = Math.min(drawn * 0.123, vh * 0.26);
  // a short sideways phone: they stand a little further back on the path
  // (still on the grass) so the big start button fits under their feet
  const compact = vh < 600;
  return { feet: Math.round(sceneY(compact ? 0.69 : s.ground, vw, vh, s)), compact, scale: compact ? 0.75 : Math.max(0.7, kailia / 104) };
}

/** Runs in <head> before the first paint: picks day or night (device clock,
 *  `?sky=day|night` forces one), preloads that painting, and marks a visit
 *  that already tapped "Tap to start" this session, so the first frame is
 *  already the bright painted scene and never a dark page. It also sets
 *  --cast-feet and --cast-scale (the same numbers as castLayout) so the Lantern
 *  Gate's Kailia and Noel stand in place and fade in before the app is live. */
export const SCENE_BOOT_SCRIPT = `(function(){try{var d=document.documentElement,q=new URLSearchParams(location.search).get('sky'),h=new Date().getHours(),p=q==='day'||q==='night'?q:(h>=6&&h<18?'day':'night');d.setAttribute('data-sky',p);if(location.pathname==='/'){var l=document.createElement('link');l.rel='preload';l.as='image';l.href=p==='day'?'${FRONT_SCENES.day.painting}':'${FRONT_SCENES.night.painting}';document.head.appendChild(l);}try{if(sessionStorage.getItem('kailia_tap_started_v1')==='1')d.setAttribute('data-tap-seen','');}catch(e){}var c=function(){var w=innerWidth,v=innerHeight,r=1672*Math.max(w/941,v/1672),k=v<600,f=Math.round((v-r)*0.7+(k?0.69:0.72)*r),s=k?0.75:Math.max(0.7,Math.min(r*0.123,v*0.26)/104);d.style.setProperty('--cast-feet',f+'px');d.style.setProperty('--cast-scale',String(s));};c();addEventListener('resize',c);}catch(e){}})();`;
