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
