// ─── "Noel saved your spot" for games ────────────────────────────────────────
// Round 9 QA (2026-12-02): quitting Firefly Catch at Part 3 and coming back
// restarted the level at Part 1. A game saves where the child is (level,
// part, a few counters) and offers to carry on from there next time.
// Numbers only, per child (scopedKey), only with consent (else this tab
// only), forgotten after a day. Registered in CHILD_DATA_KEYS.
import { hasActiveConsent, scopedKey } from './family';

export const SPOT_KEY = 'kailia_game_spot_v1';
const DAY = 24 * 60 * 60 * 1000;

export interface GameSpot { level: number; part: number; at: number; [k: string]: number; }
type Spots = Record<string, GameSpot>;

function store(): Storage | null {
  if (typeof window === 'undefined') return null;
  try { return hasActiveConsent() ? localStorage : sessionStorage; } catch { return null; }
}
function readAll(): Spots {
  try {
    const v = JSON.parse(store()?.getItem(scopedKey(SPOT_KEY)) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch { return {}; }
}
function writeAll(s: Spots) {
  try { store()?.setItem(scopedKey(SPOT_KEY), JSON.stringify(s)); } catch { /* a bonus */ }
}

/** The saved spot for this game at this level, if it is from the last day. */
export function loadSpot(gameId: string, level: number): GameSpot | null {
  const s = readAll()[gameId];
  // a spot is worth keeping once the child is past the very start: a later
  // part, or some caught inside the first part (round 10 QA)
  if (!s || s.level !== level || !(s.part > 0 || (s.caught ?? 0) > 0) || Date.now() - s.at > DAY) return null;
  return s;
}
export function saveSpot(gameId: string, spot: Omit<GameSpot, 'at'>) {
  const all = readAll();
  all[gameId] = { ...spot, at: Date.now() } as GameSpot;
  writeAll(all);
}
export function clearSpot(gameId: string) {
  const all = readAll();
  if (!(gameId in all)) return;
  delete all[gameId];
  writeAll(all);
}
