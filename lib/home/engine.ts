// ── Kailia's Home: the rules of the forever garden ──
// Kailia's house and garden (reached from her little house on the map) is a
// calm, endless home-and-garden game: plant seeds, water them, watch them
// grow in real time, pick what's ripe, cook it in the kitchen, feed your
// friend, pull the odd weed, and grant the wishes on Noel's wish board.
// Every action earns home stars; home levels unlock new plants, more garden
// beds and new recipes, forever (levels never run out).
//
// No imports and no clock of its own: every function takes `now` (ms), so
// the rules are easy to check (tests/logic/home.spec.ts) and the same code
// could later run anywhere. Nothing here ever nags: plants wait happily
// for as long as it takes, and nothing wilts or dies.
//
// Saved per child inside the adventure-world save (lib/world/save.ts),
// which is consent-gated and listed in CHILD_DATA_KEYS. Numbers and fixed
// ids only, never free text.

export type CropId = 'carrot' | 'strawberry' | 'tomato' | 'sunflower' | 'pumpkin' | 'corn' | 'blueberry' | 'apple';

export interface CropDef {
  id: CropId;
  name: string;
  /** minutes from watering to ripe (real time) */
  growMin: number;
  /** home level that unlocks it */
  level: number;
}

/** Quick crops first, slower (more special) ones later. */
export const CROPS: Record<CropId, CropDef> = {
  carrot: { id: 'carrot', name: 'carrot', growMin: 1, level: 1 },
  strawberry: { id: 'strawberry', name: 'strawberry', growMin: 2, level: 1 },
  tomato: { id: 'tomato', name: 'tomato', growMin: 4, level: 2 },
  sunflower: { id: 'sunflower', name: 'sunflower', growMin: 6, level: 3 },
  corn: { id: 'corn', name: 'corn', growMin: 8, level: 4 },
  blueberry: { id: 'blueberry', name: 'blueberry', growMin: 10, level: 5 },
  pumpkin: { id: 'pumpkin', name: 'pumpkin', growMin: 15, level: 6 },
  apple: { id: 'apple', name: 'apple', growMin: 20, level: 8 },
};
export const CROP_ORDER = Object.keys(CROPS) as CropId[];

export type DishId = 'carrot-sticks' | 'berry-bowl' | 'veggie-soup' | 'berry-pie' | 'corn-cakes' | 'pumpkin-pie' | 'sunny-salad' | 'apple-crumble' | 'rainbow-smoothie';

export interface Recipe {
  id: DishId;
  name: string;
  needs: Partial<Record<CropId, number>>;
  level: number;
}

export const RECIPES: Recipe[] = [
  { id: 'carrot-sticks', name: 'Carrot Crunch', needs: { carrot: 2 }, level: 1 },
  { id: 'berry-bowl', name: 'Berry Bowl', needs: { strawberry: 2 }, level: 1 },
  { id: 'veggie-soup', name: 'Veggie Soup', needs: { carrot: 1, tomato: 2 }, level: 2 },
  { id: 'berry-pie', name: 'Berry Pie', needs: { strawberry: 2, sunflower: 1 }, level: 3 },
  { id: 'sunny-salad', name: 'Sunny Salad', needs: { tomato: 1, carrot: 1, sunflower: 1 }, level: 4 },
  { id: 'corn-cakes', name: 'Corn Cakes', needs: { corn: 2 }, level: 4 },
  { id: 'rainbow-smoothie', name: 'Rainbow Smoothie', needs: { strawberry: 1, blueberry: 2 }, level: 5 },
  { id: 'pumpkin-pie', name: 'Pumpkin Pie', needs: { pumpkin: 1, corn: 1 }, level: 6 },
  { id: 'apple-crumble', name: 'Apple Crumble', needs: { apple: 2, corn: 1 }, level: 8 },
];

/** a garden bed: empty, or something growing in it */
export interface Plot {
  crop: CropId | null;
  /** planted but not watered yet: it waits, smiling, until it gets a drink */
  plantedAt: number;
  /** when it was watered (growing starts then), 0 = still waiting */
  wateredAt: number;
  /** a weed popped up here */
  weed: boolean;
}

export type Wish =
  | { kind: 'crop'; crop: CropId; n: number }
  | { kind: 'dish'; dish: DishId };

export interface HomeState {
  v: 1;
  /** home stars (experience): every action adds some; levels come from it */
  stars: number;
  plots: Plot[];
  seeds: Partial<Record<CropId, number>>;
  basket: Partial<Record<CropId, number>>;
  dishes: Partial<Record<DishId, number>>;
  /** Noel's wish board: always three wishes; a granted wish is replaced */
  wishes: Wish[];
  wishesGranted: number;
  /** game levels already turned into seeds (finishing games earns seeds) */
  gameSeedsClaimed: number;
  /** when the friend last ate (its bowl is full until then + a while) */
  fedAt: number;
  /** last time weeds were rolled (they appear slowly while you're away) */
  weedCheckAt: number;
  /** a counter for picking wishes and weed spots without Math.random */
  turn: number;
}

// ── Levels: forever ──
/** stars needed to reach `level` (level 1 needs 0). Grows gently, never ends. */
export function starsFor(level: number): number {
  return Math.round(20 * (level - 1) * (level + 2) / 2);
}
export function homeLevel(stars: number): number {
  let l = 1;
  while (starsFor(l + 1) <= stars) l++;
  return l;
}
/** 0..1 progress toward the next home level */
export function levelProgress(stars: number): number {
  const l = homeLevel(stars);
  return (stars - starsFor(l)) / (starsFor(l + 1) - starsFor(l));
}

/** garden beds open with levels: 4 to start, one more every level, up to 12 */
export function plotCount(level: number): number {
  return Math.min(12, 3 + level);
}
/** beds open for free (the rest are part of Plus once the paywall is on) */
export const FREE_PLOTS = 4;

export function cropsAt(level: number): CropId[] {
  return CROP_ORDER.filter(c => CROPS[c].level <= level);
}
export function recipesAt(level: number): Recipe[] {
  return RECIPES.filter(r => r.level <= level);
}

export const STARS = { plant: 1, water: 1, harvest: 3, weed: 2, cook: 5, feed: 3, wish: 10 } as const;

const emptyPlot = (): Plot => ({ crop: null, plantedAt: 0, wateredAt: 0, weed: false });

export function freshHome(now: number): HomeState {
  const s: HomeState = {
    v: 1, stars: 0, plots: Array.from({ length: plotCount(1) }, emptyPlot),
    seeds: { carrot: 3, strawberry: 2 }, basket: {}, dishes: {},
    wishes: [], wishesGranted: 0, gameSeedsClaimed: 0, fedAt: 0, weedCheckAt: now, turn: 0,
  };
  s.plots[3].weed = true; // one weed to show how tidying works
  s.wishes = [nextWish(s, 0), nextWish(s, 1), nextWish(s, 2)];
  return s;
}

// ── Growing ──
export type Stage = 'empty' | 'thirsty' | 'sprout' | 'leafy' | 'ripe';
export function growth(p: Plot, now: number): number {
  if (!p.crop || !p.wateredAt) return 0;
  return Math.max(0, Math.min(1, (now - p.wateredAt) / (CROPS[p.crop].growMin * 60_000)));
}
export function stageOf(p: Plot, now: number): Stage {
  if (!p.crop) return 'empty';
  if (!p.wateredAt) return 'thirsty';
  const g = growth(p, now);
  return g >= 1 ? 'ripe' : g >= 0.5 ? 'leafy' : 'sprout';
}

const add = <K extends string>(m: Partial<Record<K, number>>, k: K, n: number) => ({ ...m, [k]: Math.max(0, (m[k] ?? 0) + n) });
const gain = (s: HomeState, n: number): HomeState => ({ ...s, stars: s.stars + n });

/** keeps the beds in step with the level, and gives two seeds of every
    plant the moment it opens (so a new plant can always be grown) */
export function settle(s: HomeState): HomeState {
  const level = homeLevel(s.stars);
  const want = plotCount(level);
  let out = s;
  if (s.plots.length < want) out = { ...out, plots: [...s.plots, ...Array.from({ length: want - s.plots.length }, emptyPlot)] };
  const gifts = cropsAt(level).filter(c => out.seeds[c] === undefined);
  if (gifts.length) { let seeds = out.seeds; for (const c of gifts) seeds = add(seeds, c, 2); out = { ...out, seeds }; }
  return out;
}

export function plant(s: HomeState, i: number, crop: CropId, now: number): HomeState {
  const p = s.plots[i];
  if (!p || p.crop || p.weed || !(s.seeds[crop] ?? 0)) return s;
  const plots = s.plots.map((q, j) => (j === i ? { ...q, crop, plantedAt: now, wateredAt: 0 } : q));
  return gain({ ...s, plots, seeds: add(s.seeds, crop, -1) }, STARS.plant);
}

export function water(s: HomeState, i: number, now: number): HomeState {
  const p = s.plots[i];
  if (!p?.crop || p.wateredAt) return s;
  return gain({ ...s, plots: s.plots.map((q, j) => (j === i ? { ...q, wateredAt: now } : q)) }, STARS.water);
}

/** pick a ripe crop: it goes in the basket, and gives its seeds back (sometimes two) */
export function harvest(s: HomeState, i: number, now: number): HomeState {
  const p = s.plots[i];
  if (!p?.crop || stageOf(p, now) !== 'ripe') return s;
  const crop = p.crop;
  const extra = (s.turn % 3 === 0) ? 2 : 1;
  const plots = s.plots.map((q, j) => (j === i ? emptyPlot() : q));
  return settle(gain({ ...s, plots, basket: add(s.basket, crop, 1), seeds: add(s.seeds, crop, extra), turn: s.turn + 1 }, STARS.harvest));
}

export function pullWeed(s: HomeState, i: number): HomeState {
  if (!s.plots[i]?.weed) return s;
  return settle(gain({ ...s, plots: s.plots.map((q, j) => (j === i ? { ...q, weed: false } : q)) }, STARS.weed));
}

/** weeds grow slowly while you're away: one per 30 minutes, at most 2, only on empty beds */
export function growWeeds(s: HomeState, now: number): HomeState {
  const due = Math.floor((now - s.weedCheckAt) / (30 * 60_000));
  if (due <= 0) return s;
  let plots = s.plots;
  let have = plots.filter(p => p.weed).length;
  let turn = s.turn;
  for (let k = 0; k < due && have < 2; k++) {
    const free = plots.map((p, i) => ({ p, i })).filter(({ p }) => !p.crop && !p.weed);
    if (!free.length) break;
    const pick = free[(turn * 7 + k * 3) % free.length].i;
    plots = plots.map((p, i) => (i === pick ? { ...p, weed: true } : p));
    have++; turn++;
  }
  return { ...s, plots, turn, weedCheckAt: s.weedCheckAt + due * 30 * 60_000 };
}

export function canCook(s: HomeState, r: Recipe): boolean {
  return Object.entries(r.needs).every(([c, n]) => (s.basket[c as CropId] ?? 0) >= (n ?? 0));
}
export function cook(s: HomeState, id: DishId): HomeState {
  const r = RECIPES.find(x => x.id === id);
  if (!r || !canCook(s, r)) return s;
  let basket = s.basket;
  for (const [c, n] of Object.entries(r.needs)) basket = add(basket, c as CropId, -(n ?? 0));
  return settle(gain({ ...s, basket, dishes: add(s.dishes, id, 1) }, STARS.cook));
}

/** the friend's bowl: full for an hour after a meal, then it's happy to eat again */
export const FED_FOR_MS = 60 * 60_000;
export function isHungry(s: HomeState, now: number) { return now - s.fedAt >= FED_FOR_MS; }
/** feed the friend a dish (or a crop from the basket) */
export function feed(s: HomeState, food: { dish?: DishId; crop?: CropId }, now: number): HomeState {
  if (food.dish && (s.dishes[food.dish] ?? 0) > 0) return settle(gain({ ...s, dishes: add(s.dishes, food.dish, -1), fedAt: now }, STARS.feed + 2));
  if (food.crop && (s.basket[food.crop] ?? 0) > 0) return settle(gain({ ...s, basket: add(s.basket, food.crop, -1), fedAt: now }, STARS.feed));
  return s;
}

// ── Noel's wish board: three wishes, always ──
export function nextWish(s: HomeState, slot: number): Wish {
  const level = homeLevel(s.stars);
  const crops = cropsAt(level);
  const dishes = recipesAt(level);
  const t = s.wishesGranted * 3 + slot;
  // every third wish is a dish, once cooking is open; the rest ask for crops
  if (t % 3 === 2 && dishes.length) return { kind: 'dish', dish: dishes[(t * 5 + level) % dishes.length].id };
  // ask for a crop the child can grow right now (seeds, growing or picked)
  const can = crops.filter(c => (s.seeds[c] ?? 0) > 0 || (s.basket[c] ?? 0) > 0 || s.plots.some(p => p.crop === c));
  const pool = can.length ? can : crops;
  const crop = pool[(t * 7 + level) % pool.length];
  return { kind: 'crop', crop, n: 1 + ((t + level) % Math.min(3, 1 + Math.floor(level / 2) + 1)) };
}
export function canGrant(s: HomeState, w: Wish): boolean {
  return w.kind === 'crop' ? (s.basket[w.crop] ?? 0) >= w.n : (s.dishes[w.dish] ?? 0) >= 1;
}
export function grantWish(s: HomeState, slot: number): HomeState {
  const w = s.wishes[slot];
  if (!w || !canGrant(s, w)) return s;
  const paid = w.kind === 'crop'
    ? { ...s, basket: add(s.basket, w.crop, -w.n) }
    : { ...s, dishes: add(s.dishes, w.dish, -1) };
  const next = settle(gain({ ...paid, wishesGranted: s.wishesGranted + 1 }, STARS.wish));
  const wishes = next.wishes.map((x, j) => (j === slot ? nextWish(next, slot) : x));
  return { ...next, wishes };
}

// ── Seeds from adventures ──
/** every game level reached anywhere in the app earns one seed packet */
export function claimGameSeeds(s: HomeState, levelsReached: number): { s: HomeState; got: number } {
  // a long-time player gets a generous first handful, not hundreds at once
  const got = Math.min(12, Math.max(0, levelsReached - s.gameSeedsClaimed));
  if (!got) return { s, got: 0 };
  const level = homeLevel(s.stars);
  const crops = cropsAt(level);
  let seeds = s.seeds;
  for (let k = 0; k < got; k++) seeds = add(seeds, crops[(s.gameSeedsClaimed + k) % crops.length], 1);
  return { s: { ...s, seeds, gameSeedsClaimed: Math.max(s.gameSeedsClaimed, levelsReached) }, got };
}

/** what a new level brings, for the level-up card */
export function unlocksAt(level: number): { crops: CropId[]; recipes: Recipe[]; plot: boolean } {
  return {
    crops: CROP_ORDER.filter(c => CROPS[c].level === level),
    recipes: RECIPES.filter(r => r.level === level),
    plot: plotCount(level) > plotCount(level - 1),
  };
}

/** a safe copy of a saved home (missing fields filled, bad values dropped) */
export function readHome(raw: unknown, now: number): HomeState {
  const base = freshHome(now);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<HomeState>;
  const s: HomeState = {
    ...base, ...r, v: 1,
    plots: Array.isArray(r.plots) ? r.plots.map(p => ({ ...emptyPlot(), ...p, crop: p?.crop && CROPS[p.crop] ? p.crop : null })) : base.plots,
    wishes: Array.isArray(r.wishes) && r.wishes.length === 3 ? r.wishes : base.wishes,
  };
  return settle(s);
}

/** a garden mid-way, for the preview links and the robot checks: something
    ripe, something thirsty, something growing, a weed, and a full basket */
export function demoHome(now: number): HomeState {
  const s = freshHome(now);
  const min = 60_000;
  s.stars = starsFor(2) + 6;
  s.plots = Array.from({ length: plotCount(homeLevel(s.stars)) }, emptyPlot);
  s.plots[0] = { crop: 'carrot', plantedAt: now - 10 * min, wateredAt: now - 10 * min, weed: false };
  s.plots[1] = { crop: 'strawberry', plantedAt: now - 10 * min, wateredAt: now - 10 * min, weed: false };
  s.plots[2] = { crop: 'tomato', plantedAt: now - min, wateredAt: 0, weed: false };
  s.plots[3] = { crop: 'tomato', plantedAt: now - 3 * min, wateredAt: now - 2.5 * min, weed: false };
  s.plots[4] = { ...emptyPlot(), weed: true };
  s.seeds = { carrot: 3, strawberry: 2, tomato: 2 };
  s.basket = { carrot: 2, strawberry: 1, tomato: 1 };
  s.wishes = [{ kind: 'crop', crop: 'carrot', n: 2 }, { kind: 'dish', dish: 'berry-bowl' }, { kind: 'crop', crop: 'tomato', n: 2 }];
  return s;
}
