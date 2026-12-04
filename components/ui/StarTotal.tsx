'use client';

import { useEffect, useRef, useState } from 'react';

// ─── The starlight total in the map header ───────────────────────────────────
// Round 13 (animation review) made the total count up after a game.
// Round 15 QA: a count-up shows numbers that are not the real total for a
// moment, so the header, the game's "+N starlight" badge and the page text
// disagreed whenever someone looked mid-count. Every starlight number now
// reads the one saved value (lib/rewards.ts) and shows it straight away.
// The joy stays: when the total grew since this tab last showed it (a
// number kept in sessionStorage, nothing about the child) it pops once.

const KEY = 'kailia_star_shown_v1';

export default function StarTotal({ value }: { value: number }) {
  const [pop, setPop] = useState(0);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (value <= 0) return;
    let before = seen.current;
    if (before == null) {
      try { const v = Number(sessionStorage.getItem(KEY)); if (Number.isFinite(v) && v > 0) before = v; } catch { /* fine */ }
    }
    seen.current = value;
    try { sessionStorage.setItem(KEY, String(value)); } catch { /* fine */ }
    const still = document.documentElement.dataset.reducedMotion === 'true';
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a one-off pop when the saved total grew
    if (before != null && before < value && !still) setPop(p => p + 1);
  }, [value]);
  return <span key={pop} data-star-total={value} data-star-final={value} className={`tabular-nums inline-block ${pop ? 'kp-count-pop' : ''}`}>{value}</span>;
}
