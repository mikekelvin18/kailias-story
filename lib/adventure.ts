// ── The adventure world ──
// One place that defines the six lands, which mini-games (quests) live in
// each land, and how the child's progress is saved on this device.

import { FREE } from '../src/config/pricing';
import { scopedKey } from './family';

export interface Quest {
  href: string;      // route of an existing mini-game
  emoji: string;     // kept for old text; the screen shows `icon`
  icon?: string;     // a drawn picture from components/art/things.tsx (never an emoji on screen)
  title: string;
  desc: string;
  /** a game added after families had finished the land (Noel's Roll,
   *  2026-12-08): it shows in the land's list, but the land's stars and
   *  "done" never wait on it, so a finished land (and the friends'
   *  adventures it opened) never closes again */
  extra?: boolean;
}

/** The quests a land's stars, "2/3" badge and "done" count. */
export const coreQuests = (land: Land) => land.quests.filter(q => !q.extra);

export interface Land {
  id: string;
  name: string;
  mapLabel?: string;       // shorter name for the map pin (falls back to
                           // `name`) — kept to one line so a long full name
                           // never wraps into and overlaps the land below it
  domain: string;          // developmental domain (internal)
  emoji: string;
  icon?: string;           // drawn picture for a land with no painted art yet
  art?: string;            // Kelvin's painted island picture (public/art/lands/),
                           // shown on the map instead of the emoji
  color: string;           // main theme color
  glow: string;            // glow / accent
  sky: string;             // chip background on the map
  x: number;               // mobile map position, portrait viewBox (0-400, 0-640)
  y: number;
  dx: number;              // tablet/desktop map position, landscape viewBox
  dy: number;              // (0-1000, 0-380) — spreads left-to-right instead
                           // of top-to-bottom, so the whole map fits without
                           // scrolling on a wide screen.
  tagline: string;
  noelIntro: string;       // what Noel says when the land is opened
  quests: Quest[];
}

export const LANDS: Land[] = [
  {
    id: 'firefly-forest',
    art: '/art/lands/firefly-forest.webp',
    name: 'Firefly Forest',
    domain: 'fine motor',
    emoji: '🌲',
    color: '#059669', glow: '#4ade80', sky: '#ECFDF5',
    x: 72, y: 556,
    dx: 70, dy: 290,
    tagline: 'Glowing paths and busy little hands',
    noelIntro: "Ooh, the fireflies lost their way! Can you help Kailia trace the glowing trails? Steady hands, here we go!",
    quests: [
      { href: '/play/fine-motor', icon: 'tree', emoji: '✨', title: 'Maze Runner', desc: 'Guide Kailia through 5 magical mazes without touching the walls!' },
      { href: '/play/firefly-catch', icon: 'bulb', emoji: '🏮', title: 'Firefly Catch', desc: "Catch the glowing fireflies and light Kailia's lantern!" },
      { href: '/play/firefly-trails', icon: 'sparkle', emoji: '🪰', title: 'Firefly Trails', desc: 'Trace the firefly\'s glowing sky pictures — on tricky nights the trail fades and you draw from memory!' },
      { href: '/play/noel-roll', icon: 'sparkle', emoji: '🐼', title: "Noel's Roll", desc: 'Noel curls into a panda ball! Tap to bounce him over logs and catch fireflies all the way down the hill.', extra: true },
      { href: '/play/gentle-garden', icon: 'tree', emoji: '🌳', title: 'Gentle Garden', desc: 'Trim the little garden tree to match its glowing shape. Snip the wild leaves right on the line and watch it bloom!', extra: true },
    ],
  },
  {
    id: 'dragons-cave',
    art: '/art/lands/dragons-cave.webp',
    name: "Dragon's Treasure Cave",
    mapLabel: "Dragon's Cave",
    domain: 'math',
    emoji: '🐉',
    color: '#D97706', glow: '#FDE68A', sky: '#FFFBEB',
    x: 312, y: 474,
    dx: 250, dy: 110,
    tagline: 'Count the gems, feed the dragons',
    noelIntro: "A dragon guards this cave! Don't worry — she's friendly. She just LOVES counting cookies. Can you help Kailia count?",
    quests: [
      { href: '/play/snack-quest', icon: 'dragon', emoji: '🐲', title: 'Snack Quest', desc: 'Play as Kailia or Noel — gather snacks and feed the baby dragon exactly what she asks for!' },
      { href: '/play/dragon-bridge', icon: 'gem-blue', emoji: '💎', title: 'Dragon Bridge', desc: 'Share berries fairly with the baby dragons and finish the stepping-stone patterns to reach the treasure!' },
    ],
  },
  {
    id: 'whispering-signposts',
    art: '/art/lands/whispering-signposts.webp',
    name: 'Whispering Signposts',
    mapLabel: 'Signposts',
    domain: 'reading',
    emoji: '🪧',
    color: '#2563EB', glow: '#93C5FD', sky: '#EFF6FF',
    x: 170, y: 386,
    dx: 430, dy: 290,
    tagline: 'Words that light the way',
    noelIntro: "These old signposts whisper words! Match the right word and the path lights up. Kailia can't read them alone — help her!",
    quests: [
      { href: '/play/reading', icon: 'book', emoji: '📖', title: 'Word Wizard', desc: 'The signpost words floated away as balloons! Pop the right word to bring it home.' },
      { href: '/play/journey', icon: 'backpack', emoji: '🗺️', title: "Kailia's Journey", desc: 'A whole RPG-style world to explore! Walk through tall grass, meet wild creatures, and catch them by solving their riddle!' },
      { href: '/play/trail-walk', icon: 'kite', emoji: '🥾', title: "Kailia's Trail", desc: 'A relaxed walk with Kailia — meet creatures along the way, solve their riddles, and collect a party of friends all the way to the flag!' },
    ],
  },
  {
    id: 'story-keepers',
    art: '/art/lands/story-keepers.webp',
    name: 'Village of the Story Keepers',
    mapLabel: 'Story Keepers',
    domain: 'communication',
    emoji: '🏘️',
    color: '#EC4899', glow: '#FBCFE8', sky: '#FDF2F8',
    x: 316, y: 296,
    dx: 610, dy: 110,
    tagline: 'Every door opens with a story',
    noelIntro: "The Story Keepers mixed up all their tales! Put Kailia's adventure back in order and the village doors will open!",
    quests: [
      { href: '/play/story-sparks', icon: 'teddy', emoji: '✨', title: 'Story Sparks', desc: 'The storybooks lost their pages! Choose what really happens next and bring each tale back to life!' },
      { href: '/play/picture-talk', icon: 'speech', emoji: '🖼️', title: 'Picture Talk', desc: 'The Story Keepers painted a busy picture! Find the friends, then talk about what everyone is doing. A grown-up taps how it went.' },
      { href: '/play/tea-party', icon: 'cake', emoji: '🫖', title: "Kailia's Tea Party", desc: 'Forest friends are coming to the party! Help Kailia choose kind words, and every friend joins the table.' },
    ],
  },
  {
    id: 'echo-caves',
    art: '/art/lands/echo-caves.webp',
    name: 'Echo Caves',
    domain: 'sensory',
    emoji: '🔮',
    color: '#0891B2', glow: '#A5F3FC', sky: '#ECFEFF',
    x: 88, y: 204,
    dx: 790, dy: 290,
    tagline: 'Crystals, colors and curious sounds',
    noelIntro: "Shhh… hear that? The caves echo with colors and sounds! Find the ones that match and the crystals will glow!",
    quests: [
      { href: '/play/sensory', icon: 'butterfly', emoji: '🌈', title: 'Sense Explorer', desc: "Catch the wandering things Noel asks for, and spot the crystal that's a tiny bit different!" },
      { href: '/play/echo-song', icon: 'note', emoji: '🎶', title: 'Echo Song', desc: 'The crystals sing a little melody — listen closely and echo it back!' },
      { href: '/play/drum-parade', icon: 'note', emoji: '🥁', title: 'Drum Parade', desc: 'The lantern parade needs a drummer! Listen to the little drum, play the same beat, and friends join the parade.' },
    ],
  },
  {
    id: 'owls-tower',
    art: '/art/lands/owls-tower.webp',
    name: "Owl's Tower",
    domain: 'processing',
    emoji: '🦉',
    color: '#7C3AED', glow: '#DDD6FE', sky: '#F5F3FF',
    x: 290, y: 92,
    dx: 930, dy: 110,
    tagline: 'Riddles at the top of the world',
    noelIntro: "The wise old owl only opens her tower for sharp eyes! Find every hidden star before her hourglass runs out!",
    quests: [
      { href: '/play/hidden-friends', icon: 'flashlight', emoji: '🔍', title: "Where's Noel?", desc: 'Busy storybook scenes hide a napping panda and lost treasures — search every corner!' },
      { href: '/play/sky-mail', icon: 'cloud', emoji: '📬', title: 'Sky Mail', desc: "The wind stole Noel's letters! Swipe each one into the right mailbox — math, silly sentences, and wind rides!" },
      { href: '/play/moonlight-match', icon: 'moon', emoji: '🪶', title: 'Moonlight Match', desc: 'The owl hid her friends under moonlit feathers — flip, remember, and match the pairs!' },
      { href: '/play/tidy-up', icon: 'teddy', emoji: '🧸', title: 'Tidy-Up Helper', desc: 'A friend is coming to visit! Listen to the steps and help Kailia put every toy and cup where it lives, in the right order.' },
      { href: '/play/potion-sort', icon: 'cup-blue', emoji: '🧪', title: 'Potion Sort', desc: 'The owl\'s shelf is full of falling potions! Drag each one into the cauldron with the matching color before it hits the floor!' },
    ],
  },
];

// ── Bonus realms ──
// Unlocked only after all six main lands are complete. Each realm has
// its own game (Muse round 5): Cargo Count (making an exact amount from
// boxes of 1, 2, 5 and 10) and Reef Explorer (spotting the matching sea
// friend in the dark with a flashlight). They add depth to an existing
// skill (math, senses), not a new developmental domain.
// Positioned in a strip BELOW the main path's canvas (not woven into the
// winding trail) so they read as standalone portals that appeared after
// finishing the adventure, rather than two more stops that need a long
// connecting line crossing back over the whole map. See PORTRAIT/LANDSCAPE
// _BONUS_VBH in app/play/page.tsx for the extra canvas room this needs.
export const BONUS_LANDS: Land[] = [
  {
    id: 'space-outpost',
    art: '/art/lands/space-outpost.webp', // Kelvin's painted island (2026-12-05)
    name: 'Space Outpost',
    domain: 'math',
    emoji: '🚀',
    icon: 'rocket',
    color: '#4338CA', glow: '#A5B4FC', sky: '#EEF2FF',
    x: 186, y: 700,
    dx: 1108, dy: 118,
    tagline: 'Counting cargo among the stars',
    noelIntro: "A new portal made of starlight! The space crew needs help counting cargo before the next launch — ready, astronaut?",
    quests: [
      { href: '/play/cargo-count', icon: 'rocket', emoji: '🛰️', title: 'Cargo Count', desc: 'Beam floating cargo boxes into the rocket until the hold matches the crew\'s order, then launch!' },
    ],
  },
  {
    id: 'coral-reef',
    art: '/art/lands/coral-reef.webp', // Kelvin's painted island (2026-12-05)
    name: 'Coral Reef',
    domain: 'sensory',
    emoji: '🐠',
    icon: 'fish',
    color: '#0E7490', glow: '#67E8F9', sky: '#ECFEFF',
    x: 306, y: 700,
    dx: 1108, dy: 340,
    tagline: 'Colors, textures, and curious creatures',
    noelIntro: "Bubbles everywhere! A whole reef of colors and textures is waiting to be explored — can you help Kailia match what she finds?",
    quests: [
      { href: '/play/reef-explorer', icon: 'fish', emoji: '🐚', title: 'Reef Explorer', desc: 'Shine your light through the dark reef and find the sea friend that looks exactly like the one on the card!' },
    ],
  },
];

// A bonus land is unlocked once every main land is complete — it isn't
// mid-journey content, it's what's waiting after the main adventure.
export function isBonusLandUnlocked(p: AdventureProgress): boolean {
  return LANDS.every(land => isLandComplete(p, land));
}

// The bonus realms (Space Outpost, Coral Reef) open once a quest has been
// finished in every one of the six lands. Muse finished games in all six
// and found them still locked with no idea why (2026-11-18); needing every
// quest of every land was a long, invisible wall. Friends' adventures still
// wait for all six lands to be complete.
export function areRealmsOpen(p: AdventureProgress): boolean {
  return LANDS.every(land => landStars(p, land) >= 1);
}

// ── Progress (saved on this device) ──

const KEY = 'kailia_adventure_v1';

export interface AdventureProgress {
  // landId -> list of quest hrefs the child has played
  played: Record<string, string[]>;
  // land ids already celebrated with the big “land complete” screen
  celebrated: string[];
}

const empty: AdventureProgress = { played: {}, celebrated: [] };

export function loadProgress(): AdventureProgress {
  if (typeof window === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(scopedKey(KEY));
    return raw ? { ...empty, ...JSON.parse(raw) } : empty;
  } catch {
    return empty;
  }
}

function save(p: AdventureProgress) {
  // COPPA: without parental consent, progress lives only for this visit —
  // the map still plays, but nothing about the child is stored.
  try {
    const fam = JSON.parse(localStorage.getItem('kailia_family_v1') ?? 'null');
    if (!fam?.consent) return;
  } catch { return; }
  localStorage.setItem(scopedKey(KEY), JSON.stringify(p));
}

export function recordQuestPlay(landId: string, href: string): AdventureProgress {
  const p = loadProgress();
  const list = p.played[landId] ?? [];
  if (!list.includes(href)) p.played[landId] = [...list, href];
  save(p);
  return p;
}

// ── A quest counts once it is finished, not when it is opened ──
// The map remembers which land a quest was started from (for this visit
// only), so a game shared by two lands (e.g. Snack Quest in Dragon's Cave
// and the Space Outpost) lights up the land the child actually came from.
const LAUNCH_KEY = 'kailia_launch_land';

export function rememberLaunchLand(landId: string) {
  try { sessionStorage.setItem(LAUNCH_KEY, landId); } catch { /* fine without */ }
}

/** the land the last quest was started from (this visit only), or null */
export function launchLand(): string | null {
  try { return sessionStorage.getItem(LAUNCH_KEY); } catch { return null; }
}

// After a won quest Kailia cheers on that land when the map opens again
// (components/world/MapKailia.tsx). One cheer per win, this visit only.
export const MAP_CHEER_KEY = 'kailia_map_cheer';
/** the land to cheer on (kept until the cheer has really played: the map
 *  can mount more than once while it settles) */
export function mapCheerLand(): string | null {
  try { return sessionStorage.getItem(MAP_CHEER_KEY); } catch { return null; }
}
/** the cheer has played: forget it */
export function clearMapCheer() {
  try { sessionStorage.removeItem(MAP_CHEER_KEY); } catch { /* fine without */ }
}

/** Call when a quest's level (or round) is finished. Effort counts, not score. */
export function recordQuestWin(href: string): AdventureProgress | null {
  if (typeof window === 'undefined') return null;
  let landId: string | null = null;
  try { landId = sessionStorage.getItem(LAUNCH_KEY); } catch { /* ignore */ }
  const all = [...LANDS, ...BONUS_LANDS];
  const launched = all.find(l => l.id === landId && l.quests.some(q => q.href === href));
  const land = launched ?? LANDS.find(l => l.quests.some(q => q.href === href));
  if (land && LANDS.includes(land)) { try { sessionStorage.setItem(MAP_CHEER_KEY, land.id); } catch { /* fine without */ } }
  return land ? recordQuestPlay(land.id, href) : null;
}

export function markCelebrated(landId: string): AdventureProgress {
  const p = loadProgress();
  if (!p.celebrated.includes(landId)) p.celebrated = [...p.celebrated, landId];
  save(p);
  return p;
}

// One star per quest of this land that has been played. Counts only the
// land's current quests, so an old or renamed quest saved in progress can
// never make the stars and the "2/3" badge disagree.
export function landStars(p: AdventureProgress, land: Land): number {
  const played = p.played[land.id] ?? [];
  return coreQuests(land).filter(q => played.includes(q.href)).length;
}

export function isLandComplete(p: AdventureProgress, land: Land): boolean {
  return landStars(p, land) >= coreQuests(land).length;
}

// Land 0 is always open; each next land opens once the previous land
// has at least one quest played. Gentle gating — never a hard wall.
export function isLandUnlocked(p: AdventureProgress, index: number): boolean {
  if (index === 0) return true;
  return landStars(p, LANDS[index - 1]) >= 1;
}

// The land Kailia is standing on: first unlocked land that isn't complete
// (or the last land once everything is done).
export function currentLandIndex(p: AdventureProgress): number {
  for (let i = 0; i < LANDS.length; i++) {
    if (isLandUnlocked(p, i) && !isLandComplete(p, LANDS[i])) return i;
  }
  return LANDS.length - 1;
}

export function totalStars(p: AdventureProgress): number {
  return LANDS.reduce((sum, land) => sum + landStars(p, land), 0);
}

export function maxStars(): number {
  return LANDS.reduce((sum, land) => sum + coreQuests(land).length, 0);
}

// ── Free part ──
// Which world-map quests are open without a plan comes from lib/pricing.ts
// (FREE.questsPerLand). Kelvin's rule (2026-11-11): every quest is open and
// the game LEVELS do the gating (first 5 from the child's start, see
// isLevelFree in lib/premium.ts). Set questsPerLand to a number to go back
// to "first quest of every land".
export function isQuestFree(questIndex: number): boolean {
  return FREE.questsPerLand === 'all' || questIndex < FREE.questsPerLand;
}
