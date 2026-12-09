'use client';
// Notes (for this browser visit only) that a game was opened, so the map
// knows the child is coming BACK from a game: the daily pet then waits on
// the map until it is tapped instead of popping up by itself (round 16).
// Mounted in app/play/layout.tsx. Nothing about the child is stored: it is
// one flag in sessionStorage, gone when the tab closes.
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export const PLAYED_GAME_KEY = 'kailia_played_game_v1';

export default function GameVisit() {
  const path = usePathname();
  useEffect(() => {
    if (path && path.startsWith('/play/')) {
      try { sessionStorage.setItem(PLAYED_GAME_KEY, '1'); } catch { /* fine */ }
    }
  }, [path]);
  return null;
}
