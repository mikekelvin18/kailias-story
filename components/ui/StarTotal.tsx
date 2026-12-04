'use client';

import { useEffect, useRef, useState } from 'react';

// ─── The starlight total that counts up ──────────────────────────────────────
// Round 13 (animation review): coming back to the map after a game, the
// header total jumped straight to the new number. It now counts up from the
// total last shown (kept only for this browser tab, in sessionStorage: a
// number, nothing about the child) with a little pop when it lands.

const KEY = 'kailia_star_shown_v1';

export default function StarTotal({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [pop, setPop] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    let from = value;
    try { const v = Number(sessionStorage.getItem(KEY)); if (first.current && Number.isFinite(v) && v > 0 && v < value) from = v; } catch { /* fine */ }
    if (!first.current) from = shown;
    first.current = false;
    try { sessionStorage.setItem(KEY, String(value)); } catch { /* fine */ }
    const still = document.documentElement.dataset.reducedMotion === 'true';
    if (from >= value || still) { setShown(value); return; }
    let raf = 0;
    const t0 = performance.now() + 500; // after the screen has faded in
    const ms = Math.min(1600, 500 + (value - from) * 8);
    setShown(from);
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms));
      setShown(Math.round(from + (value - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step); else setPop(p => p + 1);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the total changes
  }, [value]);
  return <span key={pop} data-star-total={shown} className={`tabular-nums inline-block ${pop ? 'kp-count-pop' : ''}`}>{shown}</span>;
}
