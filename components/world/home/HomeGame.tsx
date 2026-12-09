'use client';

// ── Kailia's Home: the forever garden ──
// Kailia's house and garden, reached from her little house on the map. A calm,
// endless home-and-garden game: tap a bed to plant, tap a thirsty sprout to
// water it, watch it grow in real time, tap what's ripe to pick it, cook in
// the kitchen, fill your friend's bowl, pull the odd weed and grant the
// wishes on Noel's wish board. Home levels unlock new plants, more beds and
// new recipes, forever. Nothing nags: no pop-ups come to the child, plants
// wait happily, nothing wilts.
//
// One tap does the obvious thing on every bed. Kailia runs to whatever was
// tapped (a real character in the scene), the friend sits by its bowl and
// cheers, Noel talks in his recorded voice and the friend in its own.
// The rules live in lib/home/engine.ts; this file only draws and plays.

import { useCallback, useEffect, useRef, useState } from 'react';
import KailiaActor from '@/components/games/KailiaActor';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import LiveCharacter from '@/components/characters/LiveCharacter';
import { characterArt } from '@/components/characters/characters.config';
import PopupClose, { OnTop } from '@/components/PopupClose';
import HomeHouse from '@/components/scenery/HomeHouse';
import { chime, tones } from '@/components/friends/voice';
import { say as sayAloud, warmVoice } from '@/lib/voice';
import { kailiaCheer } from '@/lib/kailiaVoice';
import { petCall, preloadPetCall } from '@/lib/petSounds';
import { isPremium } from '@/lib/premium';
import type { PetInfo } from '@/lib/world/events';
import {
  CROPS, FREE_PLOTS, canCook, canGrant, cook, cropsAt, feed, grantWish, growWeeds, harvest, homeLevel, isHungry,
  levelProgress, plant, pullWeed, RECIPES, stageOf, unlocksAt, water,
  type CropId, type DishId, type HomeState, type Recipe, type Wish,
} from '@/lib/home/engine';
import { GardenSky } from '@/components/world/garden/GardenScene';
import { CookPot, CropIcon, DishIcon, GardenBed, PetBowl, SeedPacket, ThirstyDrop } from './HomeArt';

const INK = '#3B2416';
const PAPER = '#FFF6E5';

const sfx = {
  plant: () => tones([{ f: 392, t: 0, d: 0.08 }, { f: 523, t: 0.08, d: 0.1 }]),
  water: () => tones([{ f: 880, t: 0, d: 0.06 }, { f: 990, t: 0.07, d: 0.06 }, { f: 1175, t: 0.14, d: 0.08 }]),
  pick: () => tones([{ f: 523, t: 0, d: 0.07 }, { f: 659, t: 0.07, d: 0.07 }, { f: 784, t: 0.14, d: 0.12 }]),
  pull: () => tones([{ f: 300, t: 0, d: 0.06 }, { f: 520, t: 0.05, d: 0.08 }], 'triangle'),
  stir: () => tones([{ f: 440 + Math.random() * 80, t: 0, d: 0.06 }], 'triangle'),
};

type Sheet = null | { kind: 'seeds'; plot: number } | { kind: 'kitchen' } | { kind: 'cooking'; recipe: Recipe; stirs: number } | { kind: 'cooked'; dish: DishId }
  | { kind: 'feed' } | { kind: 'wishes' } | { kind: 'level'; level: number } | { kind: 'basket' };

export interface HomeGameProps {
  pet: PetInfo;
  home: HomeState;
  /** seeds just earned from games since the last visit (shown once) */
  newSeeds: number;
  soundOn: boolean;
  onChange: (h: HomeState) => void;
  onStarlight: (n: number) => void;
  onExplore: () => void;
  onExit: () => void;
}

const STIRS = 5;
/** the wall clock (kept out of render: plants grow by real time) */
const clock = () => Date.now();
let popN = 0;

export default function HomeGame({ pet, home, newSeeds, soundOn, onChange, onStarlight, onExplore, onExit }: HomeGameProps) {
  const [now, setNow] = useState(clock);
  // plants grow in real time: look again every few seconds
  useEffect(() => { const id = setInterval(() => setNow(clock()), 3000); return () => clearInterval(id); }, []);

  const level = homeLevel(home.stars);
  const lastLevel = useRef(level);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [line, setLine] = useState<{ who: 'noel' | 'pet'; text: string; n: number } | null>(null);
  const [kailia, setKailia] = useState({ x: 24, y: 44, hop: 0 });
  const backHome = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const [pop, setPop] = useState<{ plot: number; what: 'water' | 'pick' | 'pull' | 'plant'; n: number } | null>(null);
  const bedRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const sceneRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  const [field, setField] = useState({ w: 390, h: 600 });
  useEffect(() => {
    const read = () => {
      setWide(window.innerWidth > window.innerHeight * 1.15);
      const r = sceneRef.current?.getBoundingClientRect();
      if (r && r.width && r.height) setField({ w: r.width, h: r.height });
    };
    read();
    window.addEventListener('resize', read);
    const ro = typeof ResizeObserver !== 'undefined' && sceneRef.current ? new ResizeObserver(read) : null;
    if (ro && sceneRef.current) ro.observe(sceneRef.current);
    return () => { window.removeEventListener('resize', read); ro?.disconnect(); };
  }, []);

  // ── voices: Noel in his recorded voice, the friend in its own ──
  useEffect(() => { warmVoice(pet.name); preloadPetCall(pet.name); }, [pet.name]);
  const voiceOf = useCallback((who: 'noel' | 'pet') => (who === 'pet' ? { voice: pet.name } : {}), [pet.name]);
  const say = useCallback((who: 'noel' | 'pet', text: string) => {
    const t = text.replaceAll('{pet}', pet.name);
    setLine(l => ({ who, text: t, n: (l?.n ?? 0) + 1 }));
    if (!soundOn) return;
    if (who === 'pet') petCall(pet.name, { volume: 0.4 });
    sayAloud(t, voiceOf(who));
  }, [pet.name, soundOn, voiceOf]);

  // hello, once
  const greeted = useRef(false);
  useEffect(() => {
    if (greeted.current) return;
    greeted.current = true;
    const t = setTimeout(() => {
      if (newSeeds > 0) say('noel', 'You earned new seeds on your adventures!');
      else if (home.plots.every(p => !p.crop)) say('noel', 'Welcome home! Tap a garden bed to plant a seed.');
      else say('noel', 'Welcome home! Let\'s see how the garden is growing.');
    }, 700);
    return () => clearTimeout(t);
  }, [newSeeds, home.plots, say]);

  // weeds pop up slowly while you're away (one per half hour, at most two)
  useEffect(() => {
    const next = growWeeds(home, now);
    if (next !== home) onChange(next);
  }, [now, home, onChange]);

  // home level ups: a card with what's new, and a big thank-you in starlight
  const update = useCallback((next: HomeState, starlight = 0) => {
    onChange(next);
    if (starlight) onStarlight(starlight);
    const nl = homeLevel(next.stars);
    if (nl > lastLevel.current) {
      lastLevel.current = nl;
      onStarlight(10);
      setTimeout(() => { setSheet({ kind: 'level', level: nl }); chime.fanfare(); say('noel', 'Our home grew a level! Look what\'s new!'); }, 900);
    }
  }, [onChange, onStarlight, say]);

  // Kailia runs to a bed (or a spot) before she does something there
  const homeSpotRef = useRef({ x: 24, y: 44 });
  const goTo = useCallback((el: Element | null, dy = 0) => {
    const scene = sceneRef.current;
    if (!el || !scene) return;
    const s = scene.getBoundingClientRect(), r = el.getBoundingClientRect();
    const x = ((r.left + r.width / 2 - s.left) / s.width) * 100;
    // she stands just below the bed's front edge (the beds stay visible)
    const y = ((r.bottom - s.top) / s.height) * 100 + dy;
    setKailia(k => ({ ...k, x: Math.max(8, Math.min(92, x)), y: Math.min(98, y) }));
    // after a moment she steps back onto the path, so no bed stays covered
    if (backHome.current) clearTimeout(backHome.current);
    backHome.current = setTimeout(() => setKailia(k => ({ ...k, ...homeSpotRef.current })), 1800);
  }, []);
  useEffect(() => {
    homeSpotRef.current = wide ? { x: 25, y: 47 } : { x: 24, y: 44 };
    setKailia(k => ({ ...k, ...homeSpotRef.current }));
  }, [wide]);
  useEffect(() => () => { if (backHome.current) clearTimeout(backHome.current); }, []);
  const cheer = useCallback(() => {
    setKailia(k => ({ ...k, hop: k.hop + 1 }));
    if (soundOn) kailiaCheer();
  }, [soundOn]);

  const plotOpen = (i: number) => i < FREE_PLOTS || isPremium();

  const tapBed = (i: number) => {
    const p = home.plots[i];
    if (!p) return;
    goTo(bedRefs.current[i]);
    if (!plotOpen(i)) { say('noel', 'This garden bed opens with Plus. Ask a grown-up!'); return; }
    if (p.weed) {
      sfx.pull(); setPop({ plot: i, what: 'pull', n: ++popN });
      update(pullWeed(home, i)); cheer();
      say('noel', 'A weed! Pulled out. The garden looks so tidy!');
      return;
    }
    const st = stageOf(p, now);
    if (st === 'empty') {
      const have = cropsAt(level).filter(c => (home.seeds[c] ?? 0) > 0);
      if (!have.length) { say('noel', 'We need more seeds. Pick a ripe plant, or play a game to earn some!'); return; }
      if (have.length === 1) { doPlant(i, have[0]); return; }
      setSheet({ kind: 'seeds', plot: i });
      say('noel', 'Which seed shall we plant?');
      return;
    }
    if (st === 'thirsty') {
      sfx.water(); setPop({ plot: i, what: 'water', n: ++popN });
      update(water(home, i, now));
      say('noel', 'Splish splash! Now it can grow.');
      return;
    }
    if (st === 'ripe') {
      sfx.pick(); setPop({ plot: i, what: 'pick', n: ++popN });
      update(harvest(home, i, now), 1); cheer();
      setPetMood('cheer');
      say('noel', 'Yay! Into the basket!');
      return;
    }
    say('noel', 'It\'s growing! Come back soon to see it.');
  };

  const doPlant = (i: number, crop: CropId) => {
    setSheet(null);
    sfx.plant(); setPop({ plot: i, what: 'plant', n: ++popN });
    update(plant(home, i, crop, clock()));
    say('noel', 'Planted! Now tap it to give it some water.');
  };

  // ── the kitchen ──
  const openKitchen = () => { setSheet({ kind: 'kitchen' }); say('noel', 'Let\'s cook something yummy!'); };
  const stir = () => {
    if (sheet?.kind !== 'cooking') return;
    sfx.stir();
    const stirs = sheet.stirs + 1;
    if (stirs < STIRS) { setSheet({ ...sheet, stirs }); if (stirs === 1) say('noel', 'Stir, stir, stir!'); return; }
    chime.good();
    update(cook(home, sheet.recipe.id), 3);
    cheer();
    setSheet({ kind: 'cooked', dish: sheet.recipe.id });
    say('noel', 'All done! It smells so good.');
  };

  // ── the friend's bowl ──
  const hungry = isHungry(home, now);
  const feedWith = (food: { dish?: DishId; crop?: CropId }) => {
    const next = feed(home, food, clock());
    if (next === home) return;
    update(next, 1);
    setSheet(null);
    setPetMood('dance');
    chime.good();
    setTimeout(() => say('pet', 'Mmm, thank you!'), 400);
  };
  const tapBowl = () => {
    if (!hungry) { setPetMood('cheer'); say('pet', 'I\'m full! Thank you!'); return; }
    setSheet({ kind: 'feed' });
    say('noel', '{pet} is hungry. Let\'s fill the bowl!');
  };

  // ── Noel's wish board ──
  const grant = (slot: number) => {
    const next = grantWish(home, slot);
    if (next === home) return;
    update(next, 5);
    chime.fanfare(); cheer(); setPetMood('dance');
    say('noel', 'Thank you! A wish came true!');
  };

  const plotsShown = home.plots.length;
  // beds as big as the yard allows, every one whole on the screen
  const cols = wide ? (plotsShown <= 6 ? plotsShown : Math.ceil(plotsShown / 2)) : 3;
  const rows = Math.ceil(plotsShown / cols);
  const BED_GAP = wide ? 8 : 10;
  const bedBox = { left: wide ? 0.18 : 0.03, right: wide ? 0.09 : 0.03, top: wide ? 0.47 : 0.46, bottom: wide ? 0.02 : 0.02 };
  const bedW = Math.max(56, Math.floor(Math.min(
    (field.w * (1 - bedBox.left - bedBox.right) - BED_GAP * (cols - 1)) / cols,
    ((field.h * (1 - bedBox.top - bedBox.bottom) - BED_GAP * (rows - 1)) / rows) * 1.15,
    wide ? 150 : 140,
  )));
  const anyRipe = home.plots.some(p => stageOf(p, now) === 'ripe');
  const wishReady = home.wishes.some(w => canGrant(home, w));
  const basketCount = Object.values(home.basket).reduce((a, b) => a + (b ?? 0), 0);
  const seedCount = cropsAt(level).reduce((a, c) => a + (home.seeds[c] ?? 0), 0);

  return (
    <main className="fixed inset-0 overflow-hidden select-none flex flex-col" data-home-game=""
      style={{ background: '#A6DA96', touchAction: 'manipulation' }}>
      {/* a soft painted sky with slow clouds above the yard (calm: nothing flashes) */}
      <div className="absolute inset-x-0 top-0 pointer-events-none" style={{ height: wide ? '42%' : '30%' }} aria-hidden="true"><GardenSky /></div>
      {/* ── top bar: back, home level, basket ── */}
      <div className="relative z-20 flex items-center gap-2 px-3 pt-3 sm:px-5">
        <RoundButton label="Back to the map" onClick={onExit}>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
        </RoundButton>
        <div className="flex items-center gap-2 rounded-full pl-1.5 pr-3 py-1 min-w-0" style={{ background: PAPER, border: `2.5px solid ${INK}`, boxShadow: '0 4px 0 rgba(59,36,22,0.25)' }}
          aria-label={`Home level ${level}`} data-home-level={level}>
          <span className="flex-shrink-0" style={{ width: 40 }}><HomeHouse size={40} /></span>
          <span className="flex flex-col min-w-0">
            <span className="font-extrabold leading-none" style={{ color: INK }}>Home {level}</span>
            <span className="mt-1 block rounded-full overflow-hidden" style={{ width: 72, height: 8, background: '#EAD9BC' }}>
              <span className="block h-full rounded-full" style={{ width: `${Math.round(levelProgress(home.stars) * 100)}%`, background: '#F6C445' }} />
            </span>
          </span>
        </div>
        <div className="flex-1" />
        <button type="button" onClick={() => setSheet({ kind: 'basket' })} aria-label={`Basket: ${basketCount} picked, ${seedCount} seeds`}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-extrabold" style={{ background: PAPER, border: `2.5px solid ${INK}`, boxShadow: '0 4px 0 rgba(59,36,22,0.25)', color: INK, minHeight: 48 }}>
          <Basket size={30} /> <span>{basketCount}</span>
          <span className="ml-1 flex items-center" style={{ width: 22 }}><SeedPacket crop="carrot" size={20} /></span> <span>{seedCount}</span>
        </button>
      </div>

      {/* ── Noel talks from the sky ── */}
      <div className="relative z-20 px-3 sm:px-5 mt-2 min-h-[64px]">
        {line && (
          <div key={line.n} className="flex items-center gap-2 gw-say" style={{ maxWidth: 560 }}>
            <span className="flex-shrink-0 rounded-full overflow-hidden" style={{ width: 52, height: 52, background: PAPER, border: `2.5px solid ${INK}` }} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={line.who === 'noel' ? characterArt('noel', 'portrait-front') : pet.art} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 18%', transform: 'scale(1.5)', transformOrigin: '50% 10%' }} />
            </span>
            <div className="flex items-center gap-2 rounded-3xl px-3 py-2 font-bold text-base sm:text-lg leading-snug" role="status"
              style={{ background: PAPER, border: `2.5px solid ${INK}`, color: INK, boxShadow: '0 4px 0 rgba(59,36,22,0.25)' }}>
              <span>{line.text}</span>
              <button type="button" aria-label="Say it again" onClick={() => sayAloud(line.text, voiceOf(line.who))}
                className="flex-shrink-0 rounded-full flex items-center justify-center" style={{ width: 40, height: 40, background: '#FFE7B8', border: `2px solid ${INK}` }}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill={INK} /><path d="M16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11" /></svg>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── the yard ── */}
      <div ref={sceneRef} className="relative flex-1 min-h-0" data-play-field="">
        {/* soft hills and a fence, calm and still */}
        <svg className="absolute inset-x-0 top-0 w-full pointer-events-none" viewBox="0 0 400 60" preserveAspectRatio="none" style={{ height: wide ? '22%' : '14%' }} aria-hidden="true">
          <path d="M0 40 Q60 10 130 30 Q200 50 260 22 Q330 0 400 30 V60 H0Z" fill="#A9DDB4" />
          <path d="M0 52 Q90 34 180 46 Q280 58 400 44 V60 H0Z" fill="#86CC94" />
        </svg>

        {/* the house: tap it to cook */}
        <button type="button" onClick={openKitchen} aria-label="Kailia's house: the kitchen" data-home-kitchen=""
          className="absolute gw-touch" style={{ left: wide ? '2%' : '3%', top: wide ? '0%' : '1%', width: wide ? '15%' : '40%', maxWidth: wide ? 130 : 220, background: 'none', border: 0, padding: 0 }}>
          <HomeHouse size={200} />
          <span className="absolute left-1/2 -translate-x-1/2 -bottom-1 rounded-full px-3 py-0.5 font-extrabold text-sm whitespace-nowrap" style={{ background: PAPER, border: `2px solid ${INK}`, color: INK }}>Kitchen</span>
        </button>

        {/* Noel's wish board */}
        <button type="button" onClick={() => { setSheet({ kind: 'wishes' }); say('noel', 'My wish board! Bring what each wish needs.'); }}
          aria-label="Noel's wish board" data-home-wishes=""
          className={`absolute gw-touch ${wishReady ? 'gw-lookme' : ''}`} style={{ right: wide ? '17%' : '4%', top: wide ? '2%' : '3%', width: wide ? 130 : 120, background: 'none', border: 0, padding: 0 }}>
          <span className="block"><WishBoard wishes={home.wishes} ready={home.wishes.map(w => canGrant(home, w))} /></span>
        </button>

        {/* Noel beside his board */}
        <div className="absolute pointer-events-none" style={{ right: wide ? '5%' : '6%', top: wide ? '0%' : '22%', width: wide ? 88 : 84 }} aria-hidden="true">
          <LiveCharacter character="noel" src={characterArt('noel', 'portrait-front')} size={wide ? 88 : 84} mood={wishReady || anyRipe ? 'excited' : 'calm'} />
        </div>

        {/* the friend's bowl and the friend */}
        <button type="button" onClick={tapBowl} aria-label={hungry ? `${pet.name}'s bowl: ${pet.name} is hungry` : `${pet.name}'s bowl: full`} data-home-bowl=""
          className={`absolute gw-touch ${hungry ? 'gw-lookme' : ''}`} style={{ left: wide ? '34%' : '34%', top: wide ? '22%' : '27%', width: 84, height: 60, background: 'none', border: 0, padding: 0, zIndex: 4 }}>
          <span className="block"><PetBowl full={!hungry} size={80} /></span>
        </button>
        <Actor art={pet.art} name={pet.name} x={wide ? 50 : 64} y={wide ? 46 : 40} h={wide ? 92 : 92} mood={petMood} moodKey={petMoodKey}
          onTap={tapBowl} tapLabel={`${pet.name}: feed or say hi`} z={5} />

        {/* the garden beds */}
        <div className="absolute grid" data-home-beds=""
          style={{
            left: `${bedBox.left * 100}%`, right: `${bedBox.right * 100}%`, top: `${bedBox.top * 100}%`, bottom: `${bedBox.bottom * 100}%`,
            gridTemplateColumns: `repeat(${cols}, ${bedW}px)`, justifyContent: 'center', alignContent: 'center', gap: BED_GAP, zIndex: 3,
          }}>
          {home.plots.map((p, i) => {
            const st = stageOf(p, now);
            const open = plotOpen(i);
            const label = !open ? 'Garden bed with a gold key: Plus' : p.weed ? 'Weed: tap to pull it' : st === 'empty' ? 'Empty garden bed: tap to plant'
              : st === 'thirsty' ? `${CROPS[p.crop!].name}: thirsty, tap to water` : st === 'ripe' ? `${CROPS[p.crop!].name}: ripe, tap to pick` : `${CROPS[p.crop!].name}: growing`;
            return (
              <button key={i} type="button" ref={el => { bedRefs.current[i] = el; }} onClick={() => tapBed(i)} aria-label={label}
                data-bed={i} data-stage={open ? (p.weed ? 'weed' : st) : 'locked'}
                className={`relative gw-touch ${st === 'ripe' || st === 'thirsty' || p.weed ? 'gw-lookme' : ''}`}
                style={{ background: 'none', border: 0, padding: 0, aspectRatio: '1.15', width: bedW, opacity: open ? 1 : 0.55 }}>
                <span key={pop?.plot === i ? pop.n : 0} className={`block w-full h-full ${pop?.plot === i ? 'kp-jelly' : ''}`}>
                  <GardenBed crop={p.crop} stage={st} weed={p.weed} />
                </span>
                {open && st === 'thirsty' && !p.weed && (
                  <span className="absolute left-1/2 -translate-x-1/2 -top-3 gw-arrow" aria-hidden="true"><ThirstyDrop size={26} /></span>
                )}
                {!open && <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true"><GoldKey /></span>}
                {pop?.plot === i && pop.what === 'water' && <span key={pop.n} className="absolute left-1/2 top-0 -translate-x-1/2 home-rain" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {/* Kailia herself, running to whatever was tapped */}
        <KailiaActor x={kailia.x} y={kailia.y} h={wide ? 100 : 132} hop={kailia.hop} z={6} moveMs={900} />

        {/* the big garden (the Star Ball quest place: fetch and ladybugs) */}
        <button type="button" onClick={onExplore} aria-label="Walk to the big garden"
          className="absolute rounded-full px-3 py-2 font-extrabold text-sm flex items-center gap-1.5" data-home-explore=""
          style={{ left: wide ? 10 : undefined, right: wide ? undefined : 10, top: wide ? '72%' : '41%', transform: 'translateY(-50%)', background: PAPER, border: `2.5px solid ${INK}`, color: INK, boxShadow: '0 4px 0 rgba(59,36,22,0.25)', zIndex: 7, minHeight: 44 }}>
          Big garden
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>

      {/* ── pop-ups (floating boxes, big X) ── */}
      {sheet && (
        <OnTop>
          <div className="fixed inset-0 flex items-center justify-center p-4" style={{ zIndex: 60, background: 'rgba(59,36,22,0.45)' }}
            onClick={e => { if (e.target === e.currentTarget && sheet.kind !== 'cooking') setSheet(null); }}
            onKeyDown={e => { if (e.key === 'Escape') setSheet(null); }}>
            <div className="relative bounce-in rounded-[28px] p-5 pt-6 w-full" role="dialog" aria-label={SHEET_NAME[sheet.kind]}
              style={{ maxWidth: 460, maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', background: PAPER, border: `3px solid ${INK}`, boxShadow: `0 8px 0 ${INK}`, color: INK }}>
              {sheet.kind !== 'cooking' && <PopupClose onClose={() => setSheet(null)} color={INK} />}
              <h2 className="text-2xl font-extrabold pr-14">{SHEET_NAME[sheet.kind]}</h2>

              {sheet.kind === 'seeds' && (
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {cropsAt(level).map(c => {
                    const n = home.seeds[c] ?? 0;
                    return (
                      <button key={c} type="button" disabled={!n} onClick={() => doPlant(sheet.plot, c)} aria-label={`Plant ${CROPS[c].name}: ${n} seeds`} data-seed={c}
                        className="flex flex-col items-center rounded-2xl py-2 font-extrabold active:scale-95 transition-transform"
                        style={{ background: n ? '#FFFFFF' : '#F1E6D2', border: `2.5px solid ${INK}`, opacity: n ? 1 : 0.45 }}>
                        <SeedPacket crop={c} size={56} />
                        <span className="capitalize text-sm">{CROPS[c].name}</span>
                        <span className="text-sm">× {n}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {sheet.kind === 'kitchen' && (
                <div className="mt-4 flex flex-col gap-3">
                  {RECIPES.map(r => {
                    const open = r.level <= level;
                    const ready = open && canCook(home, r);
                    return (
                      <div key={r.id} className="flex items-center gap-3 rounded-2xl p-2.5" data-recipe={r.id}
                        style={{ background: open ? '#FFFFFF' : '#F1E6D2', border: `2.5px solid ${INK}`, opacity: open ? 1 : 0.55 }}>
                        <DishIcon dish={r.id} size={56} />
                        <div className="flex-1 min-w-0">
                          <p className="font-extrabold leading-tight">{r.name}</p>
                          <p className="flex flex-wrap items-center gap-1.5 mt-1">
                            {open ? Object.entries(r.needs).map(([c, n]) => (
                              <span key={c} className="flex items-center gap-0.5 font-bold text-sm rounded-full pl-0.5 pr-2"
                                style={{ background: (home.basket[c as CropId] ?? 0) >= (n ?? 0) ? '#D9F5DD' : '#FBE3D9' }}>
                                <CropIcon crop={c as CropId} size={24} /> {Math.min(home.basket[c as CropId] ?? 0, n ?? 0)}/{n}
                              </span>
                            )) : <span className="text-sm font-bold">Opens at Home {r.level}</span>}
                          </p>
                        </div>
                        {open && (
                          <button type="button" disabled={!ready} onClick={() => { setSheet({ kind: 'cooking', recipe: r, stirs: 0 }); say('noel', 'Tap the pot to stir!'); }}
                            className="rounded-full px-4 font-extrabold" style={{ minHeight: 48, background: ready ? '#F6C445' : '#EAD9BC', border: `2.5px solid ${INK}`, boxShadow: ready ? `0 3px 0 ${INK}` : 'none' }}>
                            Cook
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {sheet.kind === 'cooking' && (
                <div className="mt-2 flex flex-col items-center">
                  <p className="font-bold text-lg">{sheet.recipe.name}</p>
                  <button type="button" onClick={stir} aria-label="Stir the pot" data-stir=""
                    className="mt-2 rounded-full active:scale-95 transition-transform" style={{ background: 'none', border: 0, padding: 8 }}>
                    <span key={sheet.stirs} className={sheet.stirs ? 'block kp-jelly' : 'block'}><CookPot stirring={sheet.stirs % 2 === 1} size={190} /></span>
                  </button>
                  <div className="mt-2 flex gap-2" aria-label={`${sheet.stirs} of ${STIRS} stirs`}>
                    {Array.from({ length: STIRS }, (_, k) => (
                      <span key={k} className="inline-block rounded-full" style={{ width: 18, height: 18, background: k < sheet.stirs ? '#F6C445' : 'transparent', border: `2.5px solid ${INK}` }} />
                    ))}
                  </div>
                </div>
              )}

              {sheet.kind === 'cooked' && (
                <div className="mt-3 flex flex-col items-center text-center">
                  <span className="bounce-in"><DishIcon dish={sheet.dish} size={120} /></span>
                  <p className="mt-1 text-xl font-extrabold">{RECIPES.find(r => r.id === sheet.dish)!.name}!</p>
                  <div className="mt-4 flex flex-col gap-2 w-full">
                    {hungry && (
                      <button type="button" onClick={() => feedWith({ dish: sheet.dish })} className="rounded-full py-3 font-extrabold text-lg"
                        style={{ background: '#F6C445', border: `3px solid ${INK}`, boxShadow: `0 4px 0 ${INK}`, minHeight: 56 }}>
                        Give it to {pet.name}
                      </button>
                    )}
                    <button type="button" onClick={() => setSheet(null)} className="rounded-full py-3 font-extrabold text-lg"
                      style={{ background: '#FFFFFF', border: `3px solid ${INK}`, minHeight: 56 }}>
                      Keep it for a wish
                    </button>
                  </div>
                </div>
              )}

              {sheet.kind === 'feed' && (
                <FoodPicker home={home} onPick={feedWith} />
              )}

              {sheet.kind === 'wishes' && (
                <div className="mt-4 flex flex-col gap-3">
                  {home.wishes.map((w, slot) => {
                    const ok = canGrant(home, w);
                    return (
                      <div key={slot} className="flex items-center gap-3 rounded-2xl p-2.5" data-wish={slot}
                        style={{ background: '#FFFFFF', border: `2.5px solid ${INK}` }}>
                        <WishPicture w={w} />
                        <p className="flex-1 font-extrabold leading-tight">{wishText(w)}</p>
                        <button type="button" disabled={!ok} onClick={() => grant(slot)}
                          className="rounded-full px-4 font-extrabold" style={{ minHeight: 48, background: ok ? '#F6C445' : '#EAD9BC', border: `2.5px solid ${INK}`, boxShadow: ok ? `0 3px 0 ${INK}` : 'none' }}>
                          Give
                        </button>
                      </div>
                    );
                  })}
                  <p className="text-sm font-bold opacity-80">Every wish you grant helps your home grow.</p>
                </div>
              )}

              {sheet.kind === 'basket' && (
                <div className="mt-3">
                  <p className="font-extrabold">Picked</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {Object.entries(home.basket).filter(([, n]) => (n ?? 0) > 0).map(([c, n]) => (
                      <span key={c} className="flex items-center gap-1 rounded-full pl-1 pr-3 font-extrabold" style={{ background: '#FFFFFF', border: `2px solid ${INK}` }}><CropIcon crop={c as CropId} size={34} /> {n}</span>
                    ))}
                    {Object.entries(home.dishes).filter(([, n]) => (n ?? 0) > 0).map(([d, n]) => (
                      <span key={d} className="flex items-center gap-1 rounded-full pl-1 pr-3 font-extrabold" style={{ background: '#FFFFFF', border: `2px solid ${INK}` }}><DishIcon dish={d as DishId} size={34} /> {n}</span>
                    ))}
                    {!basketCount && !Object.values(home.dishes).some(n => (n ?? 0) > 0) && <span className="font-bold opacity-80">Nothing yet. Pick something ripe!</span>}
                  </div>
                  <p className="mt-4 font-extrabold">Seeds</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {cropsAt(level).map(c => (
                      <span key={c} className="flex items-center gap-1 rounded-full pl-1 pr-3 font-extrabold" style={{ background: '#FFFFFF', border: `2px solid ${INK}` }}><SeedPacket crop={c} size={26} /> {home.seeds[c] ?? 0}</span>
                    ))}
                  </div>
                  <p className="mt-3 text-sm font-bold opacity-80">Every game you play on the map earns new seeds.</p>
                </div>
              )}

              {sheet.kind === 'level' && (() => {
                const u = unlocksAt(sheet.level);
                return (
                  <div className="mt-2 text-center">
                    <span className="inline-block bounce-in" style={{ width: 120 }}><HomeHouse size={120} /></span>
                    <p className="text-xl font-extrabold">Home {sheet.level}!</p>
                    <div className="mt-3 flex flex-wrap justify-center gap-3">
                      {u.crops.map(c => <span key={c} className="flex flex-col items-center font-bold text-sm capitalize"><SeedPacket crop={c} size={52} />{CROPS[c].name}</span>)}
                      {u.recipes.map(r => <span key={r.id} className="flex flex-col items-center font-bold text-sm"><DishIcon dish={r.id} size={52} />{r.name}</span>)}
                      {u.plot && <span className="flex flex-col items-center font-bold text-sm"><span style={{ width: 64, height: 58 }} className="block"><GardenBed crop={null} stage="empty" weed={false} /></span>A new bed</span>}
                    </div>
                    <button type="button" onClick={() => setSheet(null)} className="mt-5 w-full rounded-full py-3 font-extrabold text-lg"
                      style={{ background: '#F6C445', border: `3px solid ${INK}`, boxShadow: `0 4px 0 ${INK}`, minHeight: 56 }}>
                      Yay!
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        </OnTop>
      )}
    </main>
  );
}

const SHEET_NAME: Record<NonNullable<Sheet>['kind'], string> = {
  seeds: 'Pick a seed', kitchen: 'Kitchen', cooking: 'Stir the pot!', cooked: 'Ready!', feed: 'Fill the bowl',
  wishes: "Noel's wish board", level: 'Your home grew!', basket: 'Your basket',
};

function wishText(w: Wish) {
  if (w.kind === 'dish') return RECIPES.find(r => r.id === w.dish)!.name;
  return `${w.n} ${CROPS[w.crop].name}${w.n > 1 ? (w.crop === 'strawberry' || w.crop === 'blueberry' ? '' : 's') : ''}`.replace('strawberry', w.n > 1 ? 'strawberries' : 'strawberry').replace('blueberry', w.n > 1 ? 'blueberries' : 'blueberry').replace('tomatos', 'tomatoes');
}

function WishPicture({ w }: { w: Wish }) {
  return w.kind === 'dish' ? <DishIcon dish={w.dish} size={52} /> : (
    <span className="relative inline-block" style={{ width: 52, height: 52 }}>
      <CropIcon crop={w.crop} size={52} />
      {w.n > 1 && <span className="absolute -right-1 -bottom-1 rounded-full flex items-center justify-center font-extrabold text-sm" style={{ width: 24, height: 24, background: '#F6C445', border: `2px solid ${INK}` }}>{w.n}</span>}
    </span>
  );
}

function FoodPicker({ home, onPick }: { home: HomeState; onPick: (f: { dish?: DishId; crop?: CropId }) => void }) {
  const dishes = Object.entries(home.dishes).filter(([, n]) => (n ?? 0) > 0) as [DishId, number][];
  const crops = Object.entries(home.basket).filter(([, n]) => (n ?? 0) > 0) as [CropId, number][];
  if (!dishes.length && !crops.length) return <p className="mt-3 font-bold text-lg">The basket is empty. Pick something ripe from the garden first!</p>;
  return (
    <div className="mt-4 grid grid-cols-3 gap-3">
      {dishes.map(([d, n]) => (
        <button key={d} type="button" onClick={() => onPick({ dish: d })} aria-label={`Give ${RECIPES.find(r => r.id === d)!.name}`}
          className="flex flex-col items-center rounded-2xl py-2 font-extrabold active:scale-95" style={{ background: '#FFFFFF', border: `2.5px solid ${INK}` }}>
          <DishIcon dish={d} size={54} /><span className="text-sm">× {n}</span>
        </button>
      ))}
      {crops.map(([c, n]) => (
        <button key={c} type="button" onClick={() => onPick({ crop: c })} aria-label={`Give a ${CROPS[c].name}`}
          className="flex flex-col items-center rounded-2xl py-2 font-extrabold active:scale-95" style={{ background: '#FFFFFF', border: `2.5px solid ${INK}` }}>
          <CropIcon crop={c} size={54} /><span className="text-sm">× {n}</span>
        </button>
      ))}
    </div>
  );
}

function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="flex-shrink-0 flex items-center justify-center rounded-full active:translate-y-0.5"
      style={{ width: 52, height: 52, background: PAPER, border: `2.5px solid ${INK}`, boxShadow: '0 4px 0 rgba(59,36,22,0.25)' }}>
      {children}
    </button>
  );
}

function Basket({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 34" width={size} height={size * 0.85} aria-hidden="true">
      <path d="M8 14 Q20 -2 32 14" fill="none" stroke={INK} strokeWidth="3" />
      <path d="M3 14 H37 L33 31 H7Z" fill="#E0A86A" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M8 20 H32 M10 26 H30" stroke="#9C6438" strokeWidth="2" />
    </svg>
  );
}

function GoldKey() {
  return (
    <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
      <circle cx="13" cy="20" r="8" fill="#F6C445" stroke={INK} strokeWidth="2.6" />
      <circle cx="13" cy="20" r="3" fill="#FFF6E5" stroke={INK} strokeWidth="1.8" />
      <path d="M21 20 H36 M30 20 V26 M35 20 V25" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

function WishBoard({ wishes, ready }: { wishes: Wish[]; ready: boolean[] }) {
  return (
    <svg viewBox="0 0 150 140" width="100%" className="overflow-visible" aria-hidden="true">
      <g filter="url(#kp-brush)" stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M30 70 V136 M120 70 V136" stroke="#9C6438" strokeWidth="8" />
        <rect x="6" y="6" width="138" height="86" rx="10" fill="#C98B57" />
        <rect x="14" y="14" width="122" height="70" rx="6" fill="#E9C48F" />
      </g>
      {wishes.map((w, i) => (
        <g key={i} transform={`translate(${20 + i * 38} 22)`}>
          <rect x="0" y="0" width="34" height="50" rx="4" fill={ready[i] ? '#FFF4C2' : '#FFFFFF'} stroke={INK} strokeWidth="2" transform={`rotate(${(i - 1) * 4} 17 25)`} />
          <circle cx="17" cy="4" r="3" fill="#E8483F" stroke={INK} strokeWidth="1.5" />
          <foreignObject x="3" y="10" width="28" height="28">
            {w.kind === 'dish' ? <DishIcon dish={w.dish} size={28} /> : <CropIcon crop={w.crop} size={28} />}
          </foreignObject>
          {ready[i] && <path d="M8 44 l5 4 10 -10" fill="none" stroke="#3F9152" strokeWidth="3" strokeLinecap="round" />}
        </g>
      ))}
    </svg>
  );
}
