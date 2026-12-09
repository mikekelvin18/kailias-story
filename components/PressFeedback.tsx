'use client';

import { useEffect } from 'react';

// ─── Every tap gets a little squish ──────────────────────────────────────────
// Round 13 (animation review): land cards, game buttons, D-pad arrows and
// pop-up buttons gave no sign they were pressed. Any button, link or
// role="button" now squashes and springs back when a finger or mouse goes
// down on it. It animates the CSS `scale` property, which adds on top of
// whatever `transform` or animation the control already has, so nothing
// placed with transform jumps. Off with Reduce motion; a control can opt
// out with data-no-press.

const PRESSABLE = 'button, a[href], [role="button"], [data-pressable]';

export default function PressFeedback() {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (document.documentElement.dataset.reducedMotion === 'true') return;
      const el = (e.target as Element | null)?.closest?.(PRESSABLE) as HTMLElement | null;
      if (!el || el.closest('[data-no-press]') || (el as HTMLButtonElement).disabled) return;
      if (typeof el.animate !== 'function') return;
      // big things (a whole land card, a scene) squish less than small buttons
      const r = el.getBoundingClientRect();
      const k = r.width * r.height > 90_000 ? 0.97 : 0.9;
      el.animate(
        [{ scale: '1' }, { scale: `${k}`, offset: 0.35 }, { scale: `${1 + (1 - k) * 0.4}`, offset: 0.7 }, { scale: '1' }],
        { duration: 300, easing: 'ease-out' },
      );
    };
    document.addEventListener('pointerdown', onDown, { capture: true, passive: true });
    return () => document.removeEventListener('pointerdown', onDown, { capture: true });
  }, []);
  return null;
}
