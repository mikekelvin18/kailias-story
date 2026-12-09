// ── Reef Explorer: how the sea friends swim ──
// Kept apart from the page so a check can play thousands of rounds of it
// (tests/logic/reef-swim.spec.ts). Positions are in % of the reef; a fish is
// drawn `size` px wide and about 0.7 × size px tall around its spot.

export interface Swimmer { id: number; x: number; y: number; vx: number }

/** Where friend `i` of `n` starts: four lanes, spread out along each lane. */
export function startSpot(i: number, n: number, speed: number, rnd: () => number = Math.random) {
  const row = i % 4;
  return {
    // friends in one lane start spread out along it, never on top of
    // each other (Kelvin 2026-11-26: two green fish began stacked)
    x: 10 + ((80 * (Math.floor(i / 4) + 0.5)) / Math.ceil((n - row) / 4) + row * 19) % 80 + (rnd() - 0.5) * 6,
    y: 16 + row * 14 + rnd() * 5,
    vx: (rnd() < 0.5 ? -1 : 1) * speed * (0.7 + rnd() * 0.6),
  };
}

/** How much two friends' drawings cover each other (0 = apart, 1 = one exactly on the other). */
export function cover(a: Swimmer, b: Swimmer, fw: number, fh: number) {
  return Math.max(0, 1 - Math.abs(a.x - b.x) / fw) * Math.max(0, 1 - Math.abs(a.y - b.y) / fh);
}

// friends start turning apart once their drawings cover this much of each
// other, well before they'd look stacked
const TOUCH = 0.15;

/**
 * One step of swimming, `dt` seconds. `w`/`h`: the reef's size on screen,
 * px. `still(id)`: a fish that holds still (the found one, the one with the
 * hint ring); `firm(id)`: one that is never turned or moved by a bump.
 */
export function swimStep<F extends Swimmer>(prev: F[], dt: number, w: number, h: number, size: number,
  still: (id: number) => boolean = () => false, firm: (id: number) => boolean = () => false): F[] {
  // a fish's drawing, in % of the reef. On a phone held sideways the reef is
  // small and a fish is about as tall as the space between two lanes, so
  // friends in neighbouring lanes can cover each other too: only bumping
  // within a lane let two swim along stacked (a check caught it, 2026-12-09)
  const fw = (size / w) * 100, fh = ((size * 0.7) / h) * 100;
  const next = prev.map(f => {
    if (still(f.id)) return f;
    let { x, vx } = f;
    x += vx * dt;
    if (x > 90) { x = 90; vx = -Math.abs(vx); }
    if (x < 10) { x = 10; vx = Math.abs(vx); }
    return { ...f, x, vx };
  });
  // friends that touch bump gently: they turn apart and ease apart a little
  // each step, so one fish never hides behind another for long (the one you
  // need stays findable), even on a crowded reef where one is at a wall
  for (let i = 0; i < next.length; i++) for (let j = i + 1; j < next.length; j++) {
    const a = next[i], b = next[j];
    const c = cover(a, b, fw, fh);
    if (c <= TOUCH) continue;
    const [l, r] = a.x <= b.x ? [i, j] : [j, i];
    const L = next[l], R = next[r];
    // how far apart they must be to only just touch
    const vert = Math.max(0, 1 - Math.abs(L.y - R.y) / fh);
    const need = fw * (1 - TOUCH / vert) - Math.abs(L.x - R.x);
    const moveL = !firm(L.id) && !still(L.id) && L.x > 10, moveR = !firm(R.id) && !still(R.id) && R.x < 90;
    const push = Math.min(Math.max(0, need), 120 * dt) / ((moveL ? 1 : 0) + (moveR ? 1 : 0) || 1);
    if (!firm(L.id)) next[l] = { ...L, x: moveL ? Math.max(10, L.x - push) : L.x, vx: -Math.abs(L.vx) };
    if (!firm(R.id)) next[r] = { ...R, x: moveR ? Math.min(90, R.x + push) : R.x, vx: Math.abs(R.vx) };
  }
  return next;
}
