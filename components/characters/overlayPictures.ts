'use client';

// ── One Kailia picture on the page, even under a pop-up (round 12 QA) ──
// A full-screen pop-up that draws its own Kailia ("Your turn to talk", the
// break reminder, "Done for today") left the page underneath with its own
// Kailia pictures: Muse's checker counted two "kailia" images in the page.
// While such a pop-up is up, character pictures OUTSIDE it leave the page
// (their moving drawings stay; under the dark backdrop nothing changes for
// the child). The pop-up marks its inside with <CoveringOverlay>.

import { createContext, createElement, useContext, useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react';

const InsideOverlay = createContext(false);
let open = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Wrap a full-screen pop-up's content: pictures inside it stay, others step away. */
export function CoveringOverlay({ children }: { children: ReactNode }) {
  // layout effect: the pictures underneath leave in the same frame the pop-up arrives
  useLayoutEffect(() => { open += 1; emit(); return () => { open -= 1; emit(); }; }, []);
  return createElement(InsideOverlay.Provider, { value: true }, children);
}

/** True when this character's picture should leave the page (a pop-up covers it). */
export function useHiddenUnderOverlay(): boolean {
  const inside = useContext(InsideOverlay);
  const n = useSyncExternalStore(subscribe, () => open, () => 0);
  return !inside && n > 0;
}
