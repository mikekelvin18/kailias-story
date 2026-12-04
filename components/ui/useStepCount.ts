'use client';

import { useEffect, useState } from 'react';

// Round 13 (animation review: "counters jump 0 → 2 → 13"): a number shown
// to a child steps one at a time toward its real value, so a child can watch
// it count (and count along). The real value is still what the game uses;
// this is only what is drawn. Reduce motion shows the real value at once.
export function useStepCount(value: number, stepMs = 110) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (shown === value) return;
    const still = typeof document !== 'undefined' && document.documentElement.dataset.reducedMotion === 'true';
    // big jumps go quicker, so the count never lags far behind
    const gap = Math.abs(value - shown);
    const t = setTimeout(() => setShown(s => still ? value : s + Math.sign(value - s)), still ? 0 : gap > 8 ? stepMs / 3 : stepMs);
    return () => clearTimeout(t);
  }, [value, shown, stepMs]);
  return shown;
}
