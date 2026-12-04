'use client';

import { useEffect, useRef, useState } from 'react';

// ─── The starlight total that counts up ──────────────────────────────────────
// Round 13 (animation review): coming back to the map after a game, the
// header total jumped straight to the new number. It now counts up from the
// total last shown (kept only for this browser tab, in sessionStorage: a
// number, nothing about the child) with a little pop when it lands.
// Round 14: never from 0 on a fresh map load; only the newly earned part
// counts up, in under a second.

const KEY = 'kailia_star_shown_v1';

export default function StarTotal({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [pop, setPop] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    // Round 14 QA: the map first draws with 0 (before the saved rewards are
    // read). Counting from that 0 made the header count up from zero on
    // every map visit, so a quick look read 1306, 1641, 1170… Only a real
    // total counts, and only the starlight just earned counts up.
    if (value <= 0) { setShown(value); return; }
    let from = value;
    if (first.current) {
      try { const v = Number(sessionStorage.getItem(KEY)); if (Number.isFinite(v) && v > 0 && v < value) from = v; } catch { /* fine */ }
    } else from = shown;
    first.current = false;
    try { sessionStorage.setItem(KEY, String(value)); } catch { /* fine */ }
    const still = document.documentElement.dataset.reducedMotion === 'true';
    if (from >= value || still) { setShown(value); return; }
    let raf = 0;
    const t0 = performance.now() + 300; // after the screen has faded in
    const ms = Math.min(900, 400 + (value - from) * 6);
    setShown(from);
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms));
      setShown(Math.round(from + (value - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step); else setPop(p => p + 1);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); setShown(value); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the total changes
  }, [value]);
  return <span key={pop} data-star-total={shown} data-star-final={value} className={`tabular-nums inline-block ${pop ? 'kp-count-pop' : ''}`}>{shown}</span>;
}
