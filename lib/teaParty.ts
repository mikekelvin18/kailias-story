// ── Kailia's Tea Party: the content and the level plan ──
// Village of the Story Keepers (communication). Forest friends visit
// Kailia's party one by one, and at each visit the child picks what Kailia
// says: hello, please, thank you, sharing, sorry, comforting a sad friend,
// waiting for a turn, including someone left out, kind honesty, and (for
// the big kids) keeping a surprise or sorting out a disagreement.
//
// It is the first game of the manners-and-friendship world Kelvin asked
// for (2026-11-11: "kids more polite, social and creative").
//
// Every moment carries the age (months) by which most children manage that
// social skill with a little support, read off the CDC 2022 social-emotional
// milestones and early pragmatic-language norms (ASHA):
//   24  greets and waves bye-bye            (CDC 18–24 mo)
//   30  please / thank you when reminded    (CDC 2½ y; pragmatics norms)
//   42  shares, says sorry with a reminder  (CDC 3 y: "notices other children and joins them")
//   48  comforts a friend who is sad or hurt (CDC 4 y)
//   54  waits for a turn, takes turns        (CDC 4–5 y: "takes turns when playing games")
//   60  "excuse me", asks to join, includes  (CDC 5 y; pragmatics norms)
//   72  kind honesty, encouraging, fixing    (social-emotional norms, 6 y)
//   84  compromise, disagreeing kindly       (7 y)
//   96  keeping a surprise, fair to two friends (perspective taking, 8 y)
// A first, careful mapping: review with a clinician before launch, along
// with lib/milestones.ts. Never shown to children.
//
// Noel narrates (always as "I", never "Noel"). The choices are Kailia's own
// words. A kind pick: the guest smiles and joins the table. Any other pick
// is never "wrong": the guest's face droops and Noel says "let's try a
// kinder way". Every sentence here is recorded in Noel's voice
// (scripts/voice-lines.mjs scans this file).

import type { SpeciesKey } from '@/components/characters/CritterSprite';
import { levelStory, dealIndex } from './variety';

export type TeaSkill = 'hello' | 'bye' | 'please' | 'thanks' | 'share' | 'sorry' | 'comfort' | 'turns' | 'excuse' | 'include' | 'honest' | 'cheer' | 'fix' | 'agree' | 'secret';

export interface TeaMoment {
  id: string;
  who: SpeciesKey;
  /** the age (months) by which most children manage this */
  age: number;
  skill: TeaSkill;
  /** what is happening, and Noel's question (first person) */
  ask: string;
  /** the kind thing Kailia says */
  kind: string;
  /** other things she could say: [0] is clearly unkind, [1] is subtler */
  oops: [string, string];
  /** Noel's happy line after the kind pick */
  yay: string;
  /** the guest goes home after this moment instead of sitting down */
  leaves?: boolean;
  /** painted things (components/art/things) the guest is holding when it
   *  arrives, so the scene shows what the words say (round 16: "Hedgehog has
   *  the honey jar" must show the honey jar) */
  hold?: string[];
  /** things Kailia is holding ("Kailia has two" = two cookies in her hands) */
  mine?: string[];
  /** after the kind words, one thing changes hands: the guest passes its
   *  first thing to Kailia, or Kailia gives her last one to the guest */
  pass?: 'to-kailia' | 'to-guest';
}

/** What each guest is called in the story. */
export const GUEST_NAME: Partial<Record<SpeciesKey, string>> = {
  rabbit: 'Bunny', hedgehog: 'Hedgehog', squirrel: 'Squirrel', koala: 'Koala', raccoon: 'Raccoon',
  frog: 'Frog', deer: 'Deer', swan: 'Swan', peacock: 'Peacock', parrot: 'Parrot',
};

export const TEA_MOMENTS: TeaMoment[] = [
  // ── hello and bye-bye (about 2) ──
  { id: 'hello-bunny', who: 'rabbit', age: 24, skill: 'hello',
    ask: 'Bunny hops up to the party! What should Kailia say?',
    kind: 'Hello, Bunny! Come and sit with us!', oops: ['Go away, Bunny!', 'I am not talking today.'],
    yay: 'Bunny waves back and sits down. Hooray!' },
  { id: 'hello-frog', who: 'frog', age: 24, skill: 'hello',
    ask: 'Frog jumps over and waves at Kailia. What should Kailia say?',
    kind: 'Hi, Frog! I like your wave!', oops: ['Stop waving at me!', 'Frogs are boring.'],
    yay: 'Frog does a happy hop onto a chair!' },
  { id: 'bye-squirrel', who: 'squirrel', age: 24, skill: 'bye', leaves: true,
    ask: 'Squirrel has to go home for her nap. What should Kailia say?',
    kind: 'Bye-bye, Squirrel! Thank you for coming!', oops: ['Good, go home!', 'Give me your acorns first!'],
    yay: 'Squirrel waves goodbye with a big smile.' },
  // ── please and thank you (about 2½) ──
  { id: 'please-koala', who: 'koala', age: 30, skill: 'please',
    ask: 'Koala is holding the cookie plate. Kailia wants a cookie. What should Kailia say?',
    kind: 'May I have a cookie, please?', oops: ['Give me that cookie!', 'Cookie! Cookie! Cookie!'],
    yay: 'Koala passes the cookies. What nice manners!',
    hold: ['cookie', 'cookie'], pass: 'to-kailia' },
  { id: 'please-hedgehog', who: 'hedgehog', age: 30, skill: 'please',
    ask: 'Hedgehog has the honey jar. Kailia would like some. What should Kailia say?',
    kind: 'Can you pass the honey, please?', oops: ['Honey, now!', 'I will just grab it.'],
    yay: 'Hedgehog passes the honey with a smile.',
    hold: ['honey'], pass: 'to-kailia' },
  { id: 'please-parrot', who: 'parrot', age: 30, skill: 'please',
    ask: "Parrot is pouring the juice, and Kailia's cup is empty. What should Kailia say?",
    kind: 'Some juice, please, Parrot!', oops: ['Pour it, bird!', 'Juice me!'],
    yay: 'Parrot pours the juice and does a happy flap!',
    hold: ['cup-straw'], mine: ['cup-blue'] },
  { id: 'thanks-deer', who: 'deer', age: 30, skill: 'thanks',
    ask: 'Deer brings Kailia a pretty flower. What should Kailia say?',
    kind: 'Thank you, Deer! It is beautiful!', oops: ['I wanted a bigger one.', 'Flowers again?'],
    yay: "Deer's face lights up. Thank you makes friends happy!",
    hold: ['flower'], pass: 'to-kailia' },
  { id: 'thanks-swan', who: 'swan', age: 30, skill: 'thanks',
    ask: 'Swan gives Kailia a slice of cake. What should Kailia say?',
    kind: 'Thank you so much, Swan!', oops: ['Only one slice?', 'I will take two more.'],
    yay: 'Swan smiles and flaps her wings.',
    hold: ['cake'], pass: 'to-kailia' },
  { id: 'thanks-raccoon', who: 'raccoon', age: 36, skill: 'thanks',
    ask: 'Raccoon helps Kailia wipe up a spill. What should Kailia say?',
    kind: 'Thank you for helping, Raccoon!', oops: ['You missed a spot.', 'That was your job anyway.'],
    yay: 'Raccoon feels proud to help.' },
  // ── sharing and sorry (about 3½) ──
  { id: 'share-bunny', who: 'rabbit', age: 42, skill: 'share',
    ask: 'Bunny has no cookie, and Kailia has two. What could Kailia say?',
    kind: 'Here, Bunny, you can have one of mine!', oops: ['These are all mine!', 'You can watch me eat them.'],
    yay: 'Bunny munches happily. Sharing feels good!',
    mine: ['cookie', 'cookie'], pass: 'to-guest' },
  { id: 'share-squirrel', who: 'squirrel', age: 42, skill: 'share',
    ask: "Squirrel wants to play with Kailia's ball too. What could Kailia say?",
    kind: "Let's play with it together!", oops: ['No! It is my ball!', 'Maybe next year.'],
    yay: 'Kailia and Squirrel roll the ball back and forth!',
    mine: ['ball'], pass: 'to-guest' },
  { id: 'share-frog', who: 'frog', age: 42, skill: 'share',
    ask: 'There is one strawberry left, and Kailia and Frog both want it. What could Kailia say?',
    kind: "Let's cut it in half and share!", oops: ['I saw it first, it is mine!', 'I will hide it in my pocket.'],
    yay: 'Half for Kailia, half for Frog. Fair and yummy!',
    mine: ['strawberry'] },
  { id: 'sorry-hedgehog', who: 'hedgehog', age: 42, skill: 'sorry',
    ask: "Oops! Kailia bumped Hedgehog's cup and it spilled. What should Kailia say?",
    kind: "I'm sorry, Hedgehog! Let me help you clean it.", oops: ['Your cup was in the way!', 'Ha ha, splash!'],
    yay: 'Hedgehog says it is okay. Friends help each other!',
    hold: ['cup-blue'] },
  { id: 'sorry-koala', who: 'koala', age: 42, skill: 'sorry',
    ask: "Kailia stepped on Koala's toe by accident. What should Kailia say?",
    kind: 'Sorry, Koala! Are you okay?', oops: ['Move your feet!', 'It was not me.'],
    yay: 'Koala gives a sleepy smile. All better!' },
  { id: 'sorry-parrot', who: 'parrot', age: 48, skill: 'sorry',
    ask: "Kailia sat in Parrot's seat without asking. What should Kailia say?",
    kind: "Sorry, Parrot! Here's your seat back.", oops: ['I am sitting here now.', 'Find another one.'],
    yay: 'Parrot flutters back to her seat, happy again.' },
  // ── comforting a friend (about 4) ──
  { id: 'comfort-deer', who: 'deer', age: 48, skill: 'comfort',
    ask: 'Deer dropped her ice cream, and she looks sad. What could Kailia say?',
    kind: 'Oh no! Do you want some of mine?', oops: ['Ha! You dropped it!', 'Stop crying, it is just ice cream.'],
    yay: 'Deer feels better already. What a kind friend!',
    hold: ['icecream-fallen'], mine: ['icecream'], pass: 'to-guest' },
  { id: 'comfort-raccoon', who: 'raccoon', age: 48, skill: 'comfort',
    ask: 'Raccoon is sad because he misses his mom. What could Kailia say?',
    kind: 'You can sit with me until she comes.', oops: ['Only babies cry!', "Let's not talk about it. More cake!"],
    yay: 'Raccoon snuggles close and feels safe.' },
  { id: 'comfort-swan', who: 'swan', age: 48, skill: 'comfort',
    ask: 'Swan is scared of the loud thunder. What could Kailia say?',
    kind: "It's okay, Swan. We can be brave together.", oops: ['Boo! The thunder will get you!', 'Thunder is silly, stop it.'],
    yay: 'Swan takes a slow breath and smiles.' },
  // ── turns (about 4½) ──
  { id: 'turns-frog', who: 'frog', age: 54, skill: 'turns',
    ask: 'Everyone wants to ring the party bell. Frog is ringing it now. What should Kailia say?',
    kind: 'Can I have a turn when you are done?', oops: ['My turn! Give it!', 'I will ring it the whole time.'],
    yay: 'Frog rings once more, then gives Kailia a turn!' },
  { id: 'turns-peacock', who: 'peacock', age: 54, skill: 'turns',
    ask: "Kailia and Peacock are playing a game. It is Peacock's turn. What should Kailia say?",
    kind: 'Your turn, Peacock! Good luck!', oops: ['I will go again, I am better.', 'Hurry up, you are too slow!'],
    yay: 'Peacock fans her feathers. Taking turns makes games fun!' },
  { id: 'turns-bunny', who: 'rabbit', age: 54, skill: 'turns',
    ask: 'Bunny is telling a story, and Kailia wants to talk too. What should Kailia say?',
    kind: 'That is a great story! Can I tell one next?', oops: ['Stop! My story is better!', 'Blah, blah, boring!'],
    yay: "Bunny finishes, and everyone listens to Kailia's story too." },
  // ── excuse me, asking to join, including (about 5) ──
  { id: 'excuse-koala', who: 'koala', age: 60, skill: 'excuse',
    ask: 'Koala is talking to a friend, and Kailia needs the sugar. What should Kailia say?',
    kind: 'Excuse me, can you pass the sugar, please?', oops: ['Hey! Hey! Sugar!', 'I will reach over everyone.'],
    yay: 'Koala passes the sugar. Excuse me is a magic word!' },
  { id: 'join-squirrel', who: 'squirrel', age: 60, skill: 'excuse',
    ask: 'Squirrel is playing a game of tag. Kailia wants to join. What could Kailia say?',
    kind: 'That looks fun! Can I play too?', oops: ['Stop playing, play with me!', 'Tag is a silly game.'],
    yay: 'Squirrel says yes! Now they play tag together.' },
  { id: 'include-hedgehog', who: 'hedgehog', age: 60, skill: 'include',
    ask: 'Hedgehog is sitting all alone at the edge of the garden. What could Kailia say?',
    kind: 'Hedgehog, come and sit with us!', oops: ['There is no room for you.', 'Hedgehogs are too prickly.'],
    yay: 'Hedgehog joins the table and smiles shyly.' },
  { id: 'include-parrot', who: 'parrot', age: 60, skill: 'include',
    ask: 'Parrot is new here and does not know anyone. What could Kailia say?',
    kind: "Hi, I'm Kailia! Do you want to be friends?", oops: ['Who invited you?', 'We have enough friends.'],
    yay: 'Parrot chirps happily. A brand new friend!' },
  // ── kind honesty, cheering on, fixing a mistake (about 6) ──
  { id: 'honest-raccoon', who: 'raccoon', age: 72, skill: 'honest',
    ask: "Raccoon baked Kailia a muffin, but Kailia doesn't like raisins. What could Kailia say?",
    kind: 'Thank you for baking for me! I do not like raisins, but I love that you made it.', oops: ['Yuck, I hate this!', 'I will hide it under my plate.'],
    yay: 'Raccoon smiles. He will bake a plain one next time!' },
  { id: 'honest-swan', who: 'swan', age: 72, skill: 'honest',
    ask: 'Swan gives Kailia a present. It is a scarf Kailia already has. What could Kailia say?',
    kind: 'Thank you, Swan! It is so nice that you thought of me.', oops: ['I already have this one.', 'That is a boring present.'],
    yay: 'Swan feels happy that her present made Kailia smile.' },
  { id: 'cheer-frog', who: 'frog', age: 72, skill: 'cheer',
    ask: 'Frog tried to juggle three berries and dropped them all. What could Kailia say?',
    kind: 'Nice try, Frog! Do you want to practice together?', oops: ['Ha! You cannot juggle!', 'Let me show you how it is really done.'],
    yay: 'Frog tries again and catches two!',
    hold: ['blueberries'] },
  { id: 'cheer-peacock', who: 'peacock', age: 72, skill: 'cheer',
    ask: 'Peacock drew a picture of the party. What could Kailia say?',
    kind: 'I love the colors you used, Peacock!', oops: ['Mine would be better.', 'What is that supposed to be?'],
    yay: "Peacock's feathers glow with pride." },
  { id: 'cheer-deer', who: 'deer', age: 72, skill: 'cheer',
    ask: 'Deer lost the race, and she looks a little sad. What could Kailia say?',
    kind: 'You ran so fast! Good race!', oops: ['I won and you lost!', 'You are the slowest.'],
    yay: 'Deer smiles. Racing is fun with good friends.' },
  { id: 'fix-squirrel', who: 'squirrel', age: 72, skill: 'fix',
    ask: "Kailia knocked over Squirrel's block tower. What could Kailia say?",
    kind: 'I am sorry I knocked it down. Can I help you build it again?', oops: ['It was a wobbly tower anyway.', 'Sorry, not sorry!'],
    yay: 'Kailia and Squirrel build an even taller tower!',
    hold: ['block-red', 'block-green'] },
  // ── working things out (about 7) ──
  { id: 'agree-koala', who: 'koala', age: 84, skill: 'agree',
    ask: 'Koala wants to play tag, but Kailia wants hide and seek. What could Kailia say?',
    kind: "Let's play tag first, then hide and seek!", oops: ['We play my game or I go home!', 'Tag is for babies.'],
    yay: 'Everyone gets a turn to choose. Fair for all!' },
  { id: 'agree-hedgehog', who: 'hedgehog', age: 84, skill: 'agree',
    ask: 'Hedgehog says the moon is made of cheese. Kailia learned that it is made of rock. What could Kailia say?',
    kind: 'That is a funny idea! I learned that the moon is made of rock.', oops: ['That is so silly, you know nothing!', 'Fine, the moon is cheese.'],
    yay: 'Hedgehog giggles. Now he knows something new!' },
  { id: 'agree-parrot', who: 'parrot', age: 84, skill: 'agree',
    ask: "Parrot keeps talking over Kailia's story. What could Kailia say?",
    kind: 'Parrot, please let me finish, then it is your turn.', oops: ['Be quiet, you noisy bird!', 'I will never tell you anything again.'],
    yay: 'Parrot nods and listens. Then she tells her story too.' },
  { id: 'agree-peacock', who: 'peacock', age: 84, skill: 'agree',
    ask: 'Peacock lets go of her balloon by accident, and everyone sees. She feels shy. What could Kailia say?',
    kind: 'That happens to everyone! Do you want to share my balloon?', oops: ['Everybody, look at Peacock!', 'You should have held on tighter.'],
    yay: 'Peacock laughs and feels much better.',
    mine: ['balloon-red'], pass: 'to-guest' },
  // ── seeing it the friend's way (about 8) ──
  { id: 'secret-swan', who: 'swan', age: 96, skill: 'secret',
    ask: 'There is a surprise party for Swan tomorrow. Swan asks Kailia what is happening tomorrow. What could Kailia say?',
    kind: 'It is a surprise! You will find out tomorrow.', oops: ['There is a surprise party for you!', 'Nothing. Go away.'],
    yay: 'Swan smiles and wonders. The surprise is safe!' },
  { id: 'oops-bunny', who: 'rabbit', age: 84, skill: 'agree',
    ask: 'Bunny called Kailia by the wrong name. Everyone giggles, and Bunny looks embarrassed. What could Kailia say?',
    kind: "That's okay, Bunny! Names can be tricky.", oops: ['Ha! You got my name wrong!', 'Everybody, Bunny does not know my name!'],
    yay: 'Bunny giggles too. Mistakes are okay with friends.' },
  { id: 'secret-deer', who: 'deer', age: 96, skill: 'secret',
    ask: 'Deer told Kailia a secret: she is scared of the dark. Another friend asks what the secret is. What could Kailia say?',
    kind: 'It is her secret to share, not mine.', oops: ['Deer is scared of the dark!', 'I will tell you for a cookie.'],
    yay: 'Deer is glad. Her secret is safe with Kailia.' },
];

// ── The party of each level ──
// Every level is a different party (lib/variety.ts deals them), with its own
// table cloth, bunting and treats, so neighbouring levels look and feel new.
export interface TeaTheme {
  id: string;
  title: string;
  /** Noel's welcome */
  hello: string;
  /** painted things on the table (components/art/things) */
  treats: string[];
  cloth: string;
  clothDark: string;
  flags: string[];
  /** sky at the top and bottom of the scene */
  sky: [string, string];
}

export const TEA_THEMES: TeaTheme[] = [
  { id: 'tea', title: 'Garden Tea Party', hello: 'Welcome to the garden tea party! Friends are on their way. Help Kailia be a kind host!',
    treats: ['cake', 'cup-blue', 'cookie'], cloth: '#FBCFE8', clothDark: '#F472B6', flags: ['#F9A8D4', '#FDE68A', '#A7F3D0'], sky: ['#FDE7F3', '#FFF7ED'] },
  { id: 'birthday', title: 'Birthday Party', hello: 'It is a birthday party today! Friends are coming. Help Kailia be a kind host!',
    treats: ['cake', 'balloon-red', 'lollipop'], cloth: '#BFDBFE', clothDark: '#60A5FA', flags: ['#93C5FD', '#FCA5A5', '#FDE68A'], sky: ['#E0F2FE', '#FEF9C3'] },
  { id: 'picnic', title: 'Sunny Picnic', hello: 'A sunny picnic! Friends are coming to eat with us. Help Kailia be a kind host!',
    treats: ['sandwich', 'apple', 'basket'], cloth: '#FECACA', clothDark: '#EF4444', flags: ['#FCA5A5', '#FFFFFF', '#86EFAC'], sky: ['#DBEAFE', '#F0FDF4'] },
  { id: 'cookies', title: 'Cookie Party', hello: 'We baked cookies! Friends can smell them from far away. Help Kailia be a kind host!',
    treats: ['cookie', 'chocolate', 'cup-blue'], cloth: '#FDE68A', clothDark: '#D97706', flags: ['#FCD34D', '#FDBA74', '#C4B5FD'], sky: ['#FEF3C7', '#FFF7ED'] },
  { id: 'fruit', title: 'Fruit Party', hello: 'A fruit party, fresh and juicy! Friends are coming. Help Kailia be a kind host!',
    treats: ['strawberry', 'grapes', 'banana'], cloth: '#BBF7D0', clothDark: '#22C55E', flags: ['#86EFAC', '#FDE047', '#FDA4AF'], sky: ['#ECFDF5', '#FEFCE8'] },
  { id: 'icecream', title: 'Ice Cream Party', hello: 'Ice cream for everyone! Friends are coming. Help Kailia be a kind host!',
    treats: ['icecream', 'cherries', 'cup-straw'], cloth: '#DDD6FE', clothDark: '#8B5CF6', flags: ['#C4B5FD', '#F9A8D4', '#A5F3FC'], sky: ['#F5F3FF', '#FDF2F8'] },
  { id: 'pizza', title: 'Pizza Party', hello: 'Pizza night in the garden! Friends are coming. Help Kailia be a kind host!',
    treats: ['pizza', 'cup-straw', 'orange'], cloth: '#FED7AA', clothDark: '#EA580C', flags: ['#FDBA74', '#FDE68A', '#FCA5A5'], sky: ['#FFEDD5', '#FEF3C7'] },
  { id: 'donut', title: 'Donut Party', hello: 'Sprinkle donuts for everyone! Friends are coming. Help Kailia be a kind host!',
    treats: ['donut', 'cup-blue', 'strawberry'], cloth: '#A5F3FC', clothDark: '#0891B2', flags: ['#67E8F9', '#F9A8D4', '#FDE68A'], sky: ['#ECFEFF', '#FDF2F8'] },
];

/** The oldest moment a level may hold (months): 30 on level 1, then a
 *  season (3 months) more each level, up to 8 years by level 22. Gentle, so
 *  the five free levels never climb far past the child's age (lib/ageFit.ts). */
export function teaCap(level: number): number {
  return Math.min(96, 27 + 3 * Math.max(1, level));
}
/** How far below the cap a moment may be, so a level mixes the newest skill with earlier ones. */
export const TEA_WINDOW = 36;

export interface TeaPlan {
  level: number;
  theme: TeaTheme;
  moments: TeaMoment[];
  /** 2 choices for the little ones, 3 once sharing and sorry come in */
  choices: 2 | 3;
  cap: number;
}

const planMemo = new Map<number, TeaMoment[]>();

/** The moments of one level, dealt fairly from the deck: none older than the
 *  level's cap, none from the level before, no guest twice in one party. */
function levelMoments(level: number, guests: number): TeaMoment[] {
  const L = Math.max(1, level);
  const hit = planMemo.get(L);
  if (hit) return hit;
  const cap = teaCap(L);
  const prev = new Set(L > 1 ? levelMoments(L - 1, guestsFor(L - 1)).map(m => m.id) : []);
  const n = TEA_MOMENTS.length;
  const out: TeaMoment[] = [];
  const inWindow = (m: TeaMoment) => m.age <= cap && m.age >= cap - TEA_WINDOW;
  const free = (m: TeaMoment) => !out.includes(m) && !out.some(o => o.who === m.who);
  // the next cards of the deal; then, if the window is short, drop "not the level before"
  for (const strictPrev of [true, false]) {
    for (let k = 0; k < n * 3 && out.length < guests; k++) {
      const m = TEA_MOMENTS[dealIndex(n, 'tea-party', (L - 1) * guests + k)];
      if (inWindow(m) && free(m) && (!strictPrev || !prev.has(m.id))) out.push(m);
    }
  }
  // a goodbye always comes last: the friend waves and walks home
  out.sort((a, b) => Number(!!a.leaves) - Number(!!b.leaves));
  planMemo.set(L, out);
  return out;
}

function guestsFor(level: number): number {
  return level <= 2 ? 3 : level <= 8 ? 4 : 5;
}

/** Everything one level needs. `maxChoices` comes from the child's age band. */
export function teaPlan(level: number, maxChoices = 3): TeaPlan {
  const L = Math.max(1, level);
  const cap = teaCap(L);
  return {
    level: L,
    theme: levelStory(TEA_THEMES, 'tea-party-theme', L),
    moments: levelMoments(L, guestsFor(L)),
    choices: cap < 42 || maxChoices < 3 ? 2 : 3,
    cap,
  };
}

/** The demand of a level for lib/ageFit.ts: its oldest moment. */
export function teaDemand(level: number): number {
  return Math.max(...teaPlan(level).moments.map(m => m.age));
}

/** Gentle lines after a not-so-kind pick (never "wrong"). */
export const TEA_OOPS = [
  "Hmm, how would that feel? Let's try a kinder way!",
  'Oh! That might make a friend feel sad. Can you find a kinder way?',
  "Let's think again. What would a good friend say?",
];
