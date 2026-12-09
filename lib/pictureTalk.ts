// ─── Picture Talk: content and level plan ────────────────────────────────────
// Village of the Story Keepers (communication: talking about a picture).
// A busy picture: forest friends each doing something. I (Noel) ask one
// thing at a time. "Find" asks are answered with a tap; every other ask is
// answered out loud, and a grown-up taps how it went (a whole sentence /
// a few words / pointed or showed / not yet). Nothing is ever recorded.
//
// Ages (review with a speech-language pathologist; CDC 2022 + ASHA norms):
//   find the one with …           24 mo  (points to things in a picture when asked)
//   who is this? (names it)        30 mo  (names things in a book)
//   what is … doing?               36 mo  (talks about what is happening, ~3 y)
//   tell me about the picture      42 mo
//   how does … feel? why?          48 mo  (CDC 4 y: says why something happened / feelings)
//   what will … do next?           54 mo
//   how could we help …?           60 mo
//   tell a story about it          66 mo  (CDC 5 y: tells a story with 2+ events)
//   how are … the same/different?  78 mo
// The level's asks come from a window below the level's cap (21 + 3 × level
// months), so every level mixes easy and harder asks and no two levels match.

import type { SpeciesKey } from '@/components/characters/CritterSprite';
import { dealIndex, levelStory } from './variety';

export interface TalkActor {
  who: SpeciesKey; name: string; thing: string; thingName: string; doing: string;
  /** a friend who feels something, shown by a little picture (feelings asks use this one) */
  feel?: 'sad' | 'happy'; why?: string;
}
export interface TalkScene {
  id: string; title: string; hello: string;
  sky: [string, string]; ground: string;
  actors: TalkActor[];
  /** two friends to compare */
  pair: [number, number];
}

export const SCENES: TalkScene[] = [
  { id: 'park', title: 'the park', hello: 'Look at the busy park! Let\'s talk about what everyone is doing.', sky: ['#F6EEDF', '#FFE3A8'], ground: '#9CC58A', pair: [0, 1],
    actors: [
      { who: 'rabbit', name: 'bunny', thing: 'kite', thingName: 'kite', doing: 'flying a kite' },
      { who: 'squirrel', name: 'squirrel', thing: 'ball', thingName: 'ball', doing: 'playing ball' },
      { who: 'frog', name: 'frog', thing: 'icecream', thingName: 'ice cream', doing: 'eating ice cream', feel: 'happy', why: 'it has a yummy ice cream' },
      { who: 'hedgehog', name: 'hedgehog', thing: 'book', thingName: 'book', doing: 'reading a book' },
      { who: 'raccoon', name: 'raccoon', thing: 'icecream-fallen', thingName: 'dropped ice cream', doing: 'looking at the ice cream on the ground', feel: 'sad', why: 'the ice cream fell down' },
    ] },
  { id: 'garden', title: 'the garden', hello: 'Here is the garden on a sunny day. What can you see?', sky: ['#FFF7E6', '#D8ECC8'], ground: '#8CBF73', pair: [1, 3],
    actors: [
      { who: 'bee', name: 'bee', thing: 'flower', thingName: 'flower', doing: 'visiting a flower' },
      { who: 'deer', name: 'deer', thing: 'balloon-red', thingName: 'red balloon', doing: 'holding a balloon', feel: 'happy', why: 'it got a red balloon' },
      { who: 'raccoon', name: 'raccoon', thing: 'sandwich', thingName: 'sandwich', doing: 'eating a sandwich' },
      { who: 'koala', name: 'koala', thing: 'shovel', thingName: 'shovel', doing: 'digging in the dirt' },
      { who: 'parrot', name: 'parrot', thing: 'rain', thingName: 'rain cloud', doing: 'standing in the rain', feel: 'sad', why: 'it is getting all wet' },
    ] },
  { id: 'party', title: 'the birthday party', hello: 'It\'s a birthday party! Let\'s talk about the party.', sky: ['#F6EEDF', '#F4D7C4'], ground: '#B9D79C', pair: [1, 2],
    actors: [
      { who: 'koala', name: 'koala', thing: 'cake', thingName: 'birthday cake', doing: 'having a birthday cake', feel: 'happy', why: 'it is the koala\'s birthday' },
      { who: 'rabbit', name: 'bunny', thing: 'balloon-blue', thingName: 'blue balloon', doing: 'holding a balloon' },
      { who: 'squirrel', name: 'squirrel', thing: 'teddy', thingName: 'teddy bear', doing: 'giving a present' },
      { who: 'peacock', name: 'peacock', thing: 'hat', thingName: 'hat', doing: 'bringing a party hat' },
      { who: 'hedgehog', name: 'hedgehog', thing: 'cookie-broken', thingName: 'broken cookie', doing: 'holding a broken cookie', feel: 'sad', why: 'the cookie broke' },
    ] },
  { id: 'pond', title: 'the pond', hello: 'Let\'s visit the pond! Lots of friends are here today.', sky: ['#EAF3F6', '#CFE6E2'], ground: '#93C59A', pair: [0, 2],
    actors: [
      { who: 'swan', name: 'swan', thing: 'fish', thingName: 'fish', doing: 'looking at a fish' },
      { who: 'frog', name: 'frog', thing: 'ladybug', thingName: 'ladybug', doing: 'watching a ladybug' },
      { who: 'butterfly', name: 'butterfly', thing: 'leaf', thingName: 'leaf', doing: 'resting on a leaf' },
      { who: 'rabbit', name: 'bunny', thing: 'basket', thingName: 'basket', doing: 'carrying a picnic basket', feel: 'happy', why: 'it is going on a picnic' },
      { who: 'deer', name: 'deer', thing: 'splat', thingName: 'puddle', doing: 'stepping in a muddy puddle', feel: 'sad', why: 'its feet got muddy' },
    ] },
];

export type AskKind = 'find' | 'name' | 'doing' | 'describe' | 'feel' | 'next' | 'help' | 'story' | 'compare';
export const ASK_AGE: Record<AskKind, number> = { find: 24, name: 30, doing: 36, describe: 42, feel: 48, next: 54, help: 60, story: 66, compare: 78 };

export interface TalkAsk {
  kind: AskKind; line: string;
  /** the friends the ask is about (glowing in the picture); for find, the one to tap */
  actors: number[];
  /** what a grown-up can listen for */
  listen: string;
  age: number;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Every ask a scene can hold. */
export function sceneAsks(sc: TalkScene): TalkAsk[] {
  const out: TalkAsk[] = [];
  sc.actors.forEach((a, i) => {
    out.push({ kind: 'find', line: `Can you find the one with the ${a.thingName}?`, actors: [i], listen: '', age: ASK_AGE.find });
    out.push({ kind: 'name', line: 'Who is this? Can you say its name?', actors: [i], listen: `"${cap(a.name)}!"`, age: ASK_AGE.name });
    out.push({ kind: 'doing', line: `What is the ${a.name} doing?`, actors: [i], listen: `"It's ${a.doing}."`, age: ASK_AGE.doing });
    if (a.feel) {
      out.push({ kind: 'feel', line: `How does the ${a.name} feel? Why?`, actors: [i], listen: `"${cap(a.feel)}, because ${a.why}."`, age: ASK_AGE.feel });
      out.push({ kind: 'next', line: `What do you think the ${a.name} will do next?`, actors: [i], listen: 'Any idea that fits the picture.', age: ASK_AGE.next });
    }
    if (a.feel === 'sad') out.push({ kind: 'help', line: `How could we help the ${a.name} feel better?`, actors: [i], listen: 'A kind idea: share, hug, help fix it.', age: ASK_AGE.help });
  });
  out.push({ kind: 'describe', line: 'Tell me about the picture. What do you see?', actors: [], listen: 'Two or more friends and what they are doing.', age: ASK_AGE.describe });
  out.push({ kind: 'story', line: 'Can you tell a story about this picture? How does it start, and how does it end?', actors: [], listen: 'A start, something that happens, and an end.', age: ASK_AGE.story });
  const [p, q] = sc.pair;
  out.push({ kind: 'compare', line: `How are the ${sc.actors[p].name} and the ${sc.actors[q].name} the same? How are they different?`, actors: [p, q], listen: 'One way they are alike and one way they are not.', age: ASK_AGE.compare });
  return out;
}

/** Every sentence the game can say (for voice recording). */
export function allTalkLines(): string[] {
  const out = new Set<string>();
  for (const sc of SCENES) for (const a of sceneAsks(sc)) out.add(a.line);
  return [...out];
}

export const talkCap = (L: number) => Math.min(78, 21 + 3 * Math.max(1, L));
export const ASKS_PER_LEVEL = 4;

export interface TalkPlan { level: number; scene: TalkScene; asks: TalkAsk[]; cap: number; }

/** The level's 4 asks: from the window below the cap, the hardest one last, no friend asked about twice in a row. */
export function talkPlan(level: number): TalkPlan {
  const L = Math.max(1, Math.floor(level));
  const scene = levelStory(SCENES, 'picture-talk-scene', L);
  const c = talkCap(L);
  const all = sceneAsks(scene);
  const inWindow = (a: TalkAsk, lo: number) => a.age <= c && a.age >= lo;
  let lo = c - 18;
  let pool = all.filter(a => inWindow(a, lo));
  while (new Set(pool.map(a => a.kind === 'find' ? `f${a.actors[0]}` : a.line)).size < ASKS_PER_LEVEL && lo > 0) { lo -= 6; pool = all.filter(a => inWindow(a, lo)); }
  const picked: TalkAsk[] = [];
  for (let k = 0; picked.length < ASKS_PER_LEVEL && k < 400; k++) {
    const a = pool[dealIndex(pool.length, `picture-talk-${scene.id}`, (L - 1) * 13 + k)];
    if (picked.includes(a)) continue;
    const last = picked[picked.length - 1];
    if (last && a.actors.length && last.actors.length && a.actors[0] === last.actors[0] && k < 300) continue;
    // same kind at most twice
    if (picked.filter(p => p.kind === a.kind).length >= 2 && k < 300) continue;
    picked.push(a);
  }
  // the level's hardest ask always comes; easier ones lead
  const hardest = pool.reduce((m, a) => (a.age > m.age ? a : m), pool[0]);
  if (!picked.some(p => p.age === hardest.age)) picked[picked.length - 1] = hardest;
  picked.sort((a, b) => a.age - b.age);
  return { level: L, scene, asks: picked, cap: c };
}

export const talkDemand = (L: number) => Math.max(...talkPlan(L).asks.map(a => a.age));

export const TALK_FOUND = ['You found it!', 'Yes, there it is!', 'Great looking!'];
export const TALK_LOOK = 'Look again. Can you find it?';
export const TALK_THANKS = ['Thank you for telling me!', 'I love hearing you talk!', 'What great talking!', 'Ooh, good thinking!'];
export const TALK_TRY = 'That\'s okay! Let\'s point to it together.';
export const TALK_DONE = 'What a lot of great talking! Thank you for telling me about the picture.';
