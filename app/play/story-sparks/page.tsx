'use client';

import { useTalkMoment } from '@/components/TalkMoment';
import { buzzGood } from '@/lib/haptics';
import { dealIndex } from '@/lib/variety';
import Link from 'next/link';
import { useEffect, useRef, useState, useCallback } from 'react';
import PandaSprite from '@/components/characters/PandaSprite';
import SkillIntro from '@/components/SkillIntro';
import { GameBackdrop, GameFinish, GameIntro, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import LevelPath from '@/components/LevelPath';
import { logQuestMetric } from '@/lib/metrics';
import { awardStarlight, recordGameLevel, levelStarlight, levelAfter } from '@/lib/rewards';
import { roundEase } from '@/lib/ageBands';
import { useGameFit, openingLevel } from '@/hooks/useGameFit';
import Stage from '@/components/friends/kit/Stage';
import KailiaActor from '@/components/games/KailiaActor';
import { usePlayPet } from '@/components/games/playPet';
import Actor, { usePetMood } from '@/components/friends/kit/Actor';
import { useBursts } from '@/components/friends/kit/Burst';
import { chime } from '@/components/friends/voice';
import { Book } from '../_pieces/pieces';

// ─── Story Sparks ─────────────────────────────────────────────────────────────
// A choose-what-happens-next story adventure (visual-novel style): the
// Story Keepers' books lost their pages, and the child steers each tale
// beat by beat, picking what really happens next. Sensible choices move
// the story forward with sparkle; silly ones get a giggle and a retry.
// Measures narrative & social inference (communication domain).
//
// The tale is acted out in the Story Keepers' dreamy sky: the two "what
// happens next" choices float as story bubbles, Kailia walks one page
// stone further toward the Story Keepers' book with every page that comes
// back, the friend cheers, wobbles with a giggle at silly picks and, after
// two silly picks on one page, runs under the bubble that really happens.
// Every scene and choice picture is painted (components/art/things), and
// Noel is drawn as Noel himself.

// pictures are painted picture ids (components/art/things); 'noel' is Noel
interface Choice { t: string; e: string[]; }
interface Beat { scene: string[]; text: string; good: Choice; silly: Choice; }
interface Story { title: string; beats: Beat[]; }

const STORIES: Story[] = [
  {
    title: 'The Fallen Ice Cream',
    beats: [
      { scene: ['icecream', 'happy'], text: 'Kailia got a big strawberry ice cream!',
        good: { t: 'She says thank you and smiles', e: ['happy', 'heart-pink'] }, silly: { t: 'She wears it like a hat', e: ['icecream', 'hat'] } },
      { scene: ['icecream-fallen', 'splat'], text: 'Oh no — the ice cream fell on the ground!',
        good: { t: 'Kailia feels sad', e: ['sad'] }, silly: { t: 'The ground says "yum!"', e: ['yum', 'ground'] } },
      { scene: ['sad'], text: "Kailia's eyes fill with tears.",
        good: { t: 'I share my ice cream', e: ['noel', 'icecream'] }, silly: { t: 'I eat a cloud', e: ['noel', 'cloud'] } },
      { scene: ['icecream', 'heart-pink'], text: 'They share the ice cream together!',
        good: { t: 'Both friends feel happy', e: ['happy', 'happy'] }, silly: { t: 'The spoon runs away', e: ['spoon'] } },
    ],
  },
  {
    title: 'The Lost Teddy',
    beats: [
      { scene: ['teddy', 'bed'], text: 'Teddy is missing at bedtime!',
        good: { t: 'Kailia looks under the bed', e: ['flashlight', 'bed'] }, silly: { t: 'She looks inside a banana', e: ['banana'] } },
      { scene: ['bed', 'flashlight'], text: 'Teddy is not under the bed…',
        good: { t: 'She asks me for help', e: ['noel', 'speech'] }, silly: { t: 'She asks the wall', e: ['bricks', 'speech'] } },
      { scene: ['noel', 'bulb'], text: 'I remember — the garden!',
        good: { t: 'They look outside together', e: ['tree', 'flower'] }, silly: { t: 'They dig to the moon', e: ['shovel', 'moon'] } },
      { scene: ['teddy', 'flower'], text: 'Teddy was napping in the flowers!',
        good: { t: 'Kailia hugs Teddy tight', e: ['teddy', 'heart-red'] }, silly: { t: 'Teddy drives away in a car', e: ['teddy', 'car'] } },
    ],
  },
  {
    title: 'The Rainy Day',
    beats: [
      { scene: ['rain', 'basket'], text: "Rain! The picnic can't happen outside.",
        good: { t: 'The friends feel a little sad', e: ['sad'] }, silly: { t: 'They drink the rain with straws', e: ['cup-straw', 'rain'] } },
      { scene: ['house', 'rain'], text: 'Kailia and I stay inside.',
        good: { t: 'I get an idea!', e: ['noel', 'bulb'] }, silly: { t: 'I turn into a fish', e: ['fish'] } },
      { scene: ['bulb', 'sparkle'], text: '"Let\'s picnic on the living room floor!"',
        good: { t: 'They spread a blanket inside', e: ['basket', 'house'] }, silly: { t: 'They put the blanket on the roof', e: ['house', 'cloud'] } },
      { scene: ['basket', 'happy'], text: 'An inside picnic — cozy and dry!',
        good: { t: 'They share snacks and giggle', e: ['cookie', 'happy'] }, silly: { t: 'The sandwiches sing a song', e: ['sandwich', 'note'] } },
    ],
  },
  {
    title: 'The Little Seed',
    beats: [
      { scene: ['seed'], text: 'Kailia plants a tiny seed.',
        good: { t: 'She waters it gently', e: ['drop', 'seed'] }, silly: { t: 'She reads it a bedtime story', e: ['book', 'seed'] } },
      { scene: ['drop', 'sun'], text: 'Water and sunshine, every single day…',
        good: { t: 'A little sprout peeks out!', e: ['sprout', 'sparkle'] }, silly: { t: 'A pizza grows instead', e: ['pizza'] } },
      { scene: ['sprout', 'happy'], text: 'The sprout grows taller and taller.',
        good: { t: 'Kailia keeps caring for it', e: ['heart-green', 'sprout'] }, silly: { t: 'She teaches it to dance', e: ['sprout', 'note'] } },
      { scene: ['flower'], text: 'One day — a beautiful flower!',
        good: { t: 'She shows me proudly', e: ['noel', 'flower'] }, silly: { t: 'The flower flies away like a rocket', e: ['flower', 'rocket'] } },
    ],
  },
  {
    title: 'The Broken Cookie',
    beats: [
      { scene: ['cookie', 'happy'], text: 'Kailia has one big cookie.',
        good: { t: 'She wants to share it with me', e: ['noel', 'cookie'] }, silly: { t: 'She mails the cookie to the moon', e: ['cookie', 'moon'] } },
      { scene: ['cookie-broken'], text: 'Crack! The cookie breaks into two pieces.',
        good: { t: 'Each friend gets a piece', e: ['cookie-broken', 'happy'] }, silly: { t: 'The pieces start to dance', e: ['cookie-broken', 'note'] } },
      { scene: ['noel', 'cookie-broken'], text: 'My piece is a little bit smaller.',
        good: { t: 'Kailia swaps so it is fair', e: ['heart-pink', 'cookie'] }, silly: { t: 'I eat the plate too', e: ['noel', 'spoon'] } },
      { scene: ['happy', 'happy'], text: 'Both friends munch and smile.',
        good: { t: 'They say thank you to each other', e: ['speech', 'heart-pink'] }, silly: { t: 'The crumbs build a castle', e: ['bricks'] } },
    ],
  },
  {
    title: 'The Windy Kite',
    beats: [
      { scene: ['kite', 'sun'], text: "It's a windy day, and Kailia has a new kite!",
        good: { t: 'She runs to make it fly', e: ['kite', 'cloud'] }, silly: { t: 'She puts the kite in the bath', e: ['kite', 'drop'] } },
      { scene: ['kite', 'tree'], text: 'Oh no! The kite is stuck in a tree.',
        good: { t: 'Kailia asks a grown-up for help', e: ['speech', 'tree'] }, silly: { t: 'She tells the tree a joke', e: ['tree', 'note'] } },
      { scene: ['tree', 'happy'], text: 'A tall grown-up reaches the kite.',
        good: { t: 'Kailia says thank you', e: ['speech', 'heart-pink'] }, silly: { t: 'The kite turns into a bird', e: ['kite', 'bird'] } },
      { scene: ['kite', 'sparkle'], text: 'The kite flies high again!',
        good: { t: 'Kailia and I cheer', e: ['noel', 'happy'] }, silly: { t: 'The kite goes to school', e: ['kite', 'book'] } },
    ],
  },
  {
    title: 'The New Puppy',
    beats: [
      { scene: ['dog', 'house'], text: 'A new puppy moved in next door!',
        good: { t: 'Kailia waves hello', e: ['happy', 'dog'] }, silly: { t: 'She hides inside a pizza', e: ['pizza'] } },
      { scene: ['dog', 'sad'], text: 'The puppy looks shy and scared.',
        good: { t: 'Kailia talks softly and kindly', e: ['speech', 'heart-pink'] }, silly: { t: 'She plays a loud trumpet', e: ['note', 'note'] } },
      { scene: ['dog', 'ball'], text: "The puppy looks at Kailia's ball.",
        good: { t: 'Kailia rolls it gently to the puppy', e: ['ball', 'dog'] }, silly: { t: 'She hides the ball in her soup', e: ['ball', 'spoon'] } },
      { scene: ['dog', 'happy'], text: 'Now they are new friends!',
        good: { t: 'They play together every day', e: ['dog', 'heart-red'] }, silly: { t: 'The puppy drives a car home', e: ['dog', 'car'] } },
    ],
  },
  {
    title: 'The Forgotten Snack',
    beats: [
      { scene: ['basket', 'banana'], text: 'Kailia packs a snack for the park.',
        good: { t: 'She packs a banana and water', e: ['banana', 'cup-blue'] }, silly: { t: 'She packs a hat to eat', e: ['hat', 'yum'] } },
      { scene: ['noel', 'sad'], text: 'At the park, I forgot my snack!',
        good: { t: 'Kailia shares her banana', e: ['banana', 'noel'] }, silly: { t: 'I eat the grass', e: ['ground'] } },
      { scene: ['banana', 'happy'], text: 'I say thank you to Kailia.',
        good: { t: "Kailia says you're welcome", e: ['speech', 'happy'] }, silly: { t: 'The banana says thank you too', e: ['banana', 'speech'] } },
      { scene: ['heart-pink'], text: 'Sharing made the day even better.',
        good: { t: 'They play on the carousel', e: ['carousel', 'happy'] }, silly: { t: 'They swim in the sandbox', e: ['fish', 'ground'] } },
    ],
  },
  {
    title: 'The Sleepy Bat',
    beats: [
      { scene: ['bat', 'moon'], text: 'A little bat wakes up at night.',
        good: { t: 'It flies out to find food', e: ['bat', 'cherries'] }, silly: { t: 'It brushes its teeth with a carrot', e: ['carrot', 'bat'] } },
      { scene: ['bat', 'rain'], text: "Rain starts falling on the bat's wings.",
        good: { t: 'The bat hides under a big leaf', e: ['leaf', 'bat'] }, silly: { t: 'The bat eats an ice cream in the rain', e: ['icecream', 'rain'] } },
      { scene: ['bat', 'sun'], text: 'The sun comes up. Time for bats to sleep!',
        good: { t: 'The bat hangs upside down to nap', e: ['bat', 'bed'] }, silly: { t: 'The bat goes to the beach', e: ['bat', 'fish'] } },
      { scene: ['bat', 'sparkle'], text: 'Sweet dreams, little bat.',
        good: { t: 'Kailia whispers good night', e: ['speech', 'moon'] }, silly: { t: 'Kailia sings super loud', e: ['note', 'note'] } },
    ],
  },
  {
    title: 'The Lost Ladybug',
    beats: [
      { scene: ['ladybug', 'flower'], text: "A ladybug lands on Kailia's hand!",
        good: { t: 'Kailia holds very still', e: ['ladybug', 'happy'] }, silly: { t: 'She sneezes it to the moon', e: ['moon', 'ladybug'] } },
      { scene: ['ladybug', 'sad'], text: "The ladybug can't find her family.",
        good: { t: 'Kailia helps her look around', e: ['flashlight', 'flower'] }, silly: { t: 'Kailia looks inside the cheese', e: ['cheese'] } },
      { scene: ['sunflower', 'ladybug'], text: 'Look! Lots of ladybugs on the sunflower!',
        good: { t: 'Kailia carries her there gently', e: ['ladybug', 'sunflower'] }, silly: { t: 'Kailia paints them all blue', e: ['drop', 'ladybug'] } },
      { scene: ['ladybug', 'heart-pink'], text: 'The ladybug is home with her family.',
        good: { t: 'Kailia waves goodbye', e: ['happy', 'ladybug'] }, silly: { t: 'The ladybugs ride a rocket', e: ['rocket', 'ladybug'] } },
    ],
  },
];

import { soundEnabled } from '@/lib/accessibility';
import { Things } from '@/components/art/things';
import { audioCtx, sfxOut } from '@/lib/sfx';
function playNotes(notes: { f: number; t: number; d: number }[]) {
  if (!soundEnabled()) return;
  try {
    const ctx = audioCtx();
    if (!ctx) return;
    notes.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = f;
      gain.gain.setValueAtTime(0.12, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + d);
      osc.connect(gain).connect(sfxOut(ctx));
      osc.start(ctx.currentTime + t); osc.stop(ctx.currentTime + t + d);
    });
  } catch { /* sound optional */ }
}
const sfx = {
  spark: () => { buzzGood(); playNotes([{ f: 740, t: 0, d: 0.1 }, { f: 988, t: 0.07, d: 0.18 }]); },
  giggle: () => playNotes([{ f: 392, t: 0, d: 0.09 }, { f: 494, t: 0.09, d: 0.09 }, { f: 392, t: 0.18, d: 0.12 }]),
  fanfare: () => playNotes([{ f: 523, t: 0, d: 0.15 }, { f: 659, t: 0.12, d: 0.15 }, { f: 784, t: 0.24, d: 0.15 }, { f: 1047, t: 0.36, d: 0.45 }]),
};

// Kailia's page stones along the cloud path, then the Story Keepers' book
const stoneX = (i: number) => 10 + i * 16;
const BOOK_X = 90;
// where the two story bubbles float (centre x, % of the scene)
const BUBBLE_X = [26, 74];

const clampPct = (v: number) => Math.max(10, Math.min(90, v));

// a scene or choice picture: a little row of painted pictures
function Pic({ s, size }: { s: string[]; size: number }) {
  return <Things ids={s} size={size} />;
}

export default function StorySparksPage() {
  const [level, setLevel] = useState(1);
  const fit = useGameFit('story-sparks');
  const [phase, setPhase] = useState<'intro' | 'playing' | 'levelDone'>('intro');
  const [beatIdx, setBeatIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);        // randomize option order
  const [beatKey, setBeatKey] = useState(0);            // retrigger animations
  const [noelLine, setNoelLine] = useState('You hold the story spark — choose what really happens next!');
  const [noelMood, setNoelMood] = useState<'happy' | 'excited' | 'thinking' | 'celebrating'>('excited');
  const statsRef = useRef({ silly: 0, startedAt: 0 });
  /** the starlight this level gave, worked out once (round 15 QA) */
  const [awarded, setAwarded] = useState(0);
  const busyRef = useRef(false);

  // the scene: Kailia walks the page stones, the friend plays along
  const pet = usePlayPet();
  const [petMood, petMoodKey, setPetMood] = usePetMood('idle');
  const [turning, setTurning] = useState(false);  // the page is folding away
  const [step, setStep] = useState(0);           // page stones Kailia has reached
  const [kailiaHop, setKailiaHop] = useState(0);
  const [picked, setPicked] = useState<'good' | null>(null);
  const [wobble, setWobble] = useState(false);
  const [sillyThisBeat, setSillyThisBeat] = useState(0);
  const [askedHelp, setAskedHelp] = useState(false); // tapped the friend for help on this page
  const { layer: burstLayer, fire } = useBursts();
  const talk = useTalkMoment('story-sparks');

  // a new player starts on their own level (hooks/useGameFit.ts)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved level is only readable after mount
  useEffect(() => { setLevel(openingLevel('story-sparks', fit.startLevel)); }, [fit.startLevel]);

  // the stories are dealt like cards: every tale is told before any comes back
  const story = STORIES[dealIndex(STORIES.length, 'story-sparks', level - 1)];
  const beat = story.beats[beatIdx];

  const startLevel = useCallback(() => {
    statsRef.current = { silly: 0, startedAt: Date.now() };
    setBeatIdx(0);
    setFlipped(Math.random() < 0.5);
    setBeatKey(k => k + 1);
    setStep(0);
    setPicked(null);
    setSillyThisBeat(0); setAskedHelp(false);
    setNoelLine(`"${story.title}" — page one! What happens next?`);
    setNoelMood('excited');
    setPhase('playing');
  }, [story.title]);

  function choose(kind: 'good' | 'silly', slot: number) {
    if (phase !== 'playing' || busyRef.current) return;
    if (kind === 'good') {
      busyRef.current = true;
      sfx.spark();
      setNoelLine('Yes! The story sparkles on!');
      setNoelMood('celebrating');
      // the page comes back: sparkles, Kailia walks on and jumps, the friend cheers
      setPicked('good');
      fire(BUBBLE_X[slot], 28, ['#FFE066', '#FFFFFF', '#FF9EC7', '#C4B5FD'], 14, 80);
      setStep(beatIdx + 1);
      setKailiaHop(n => n + 1);
      setPetMood('cheer');
      setTimeout(() => {
        busyRef.current = false;
        if (beatIdx + 1 < story.beats.length) {
          const goOn = () => {
            // the page folds away first, then the next one opens with its
            // title, words and dots all changing together (round 13: the
            // title used to change a beat before the words)
            setTurning(true);
            setTimeout(() => { setTurning(false); nextPage(); }, 320);
          };
          const nextPage = () => {
            setBeatIdx(i => i + 1);
            setFlipped(Math.random() < 0.5);
            setBeatKey(k => k + 1);
            setPicked(null);
            setSillyThisBeat(0); setAskedHelp(false);
            setNoelMood('excited');
            setNoelLine('And then…?');
          };
          // after the first page of each story, Kailia pauses: "Your turn!"
          if (beatIdx === 0) talk.maybe(goOn, `level-${level}`); else goOn();
        } else {
          const s = statsRef.current;
          logQuestMetric('communication', 'story-sparks', {
            level, beats: story.beats.length, sillyPicks: s.silly, totalMs: Date.now() - s.startedAt,
          });
          // round 15: worked out once; the party badge shows this same number
          const gave = levelStarlight(level, s.silly);
          awardStarlight(gave);
          setAwarded(gave);
          recordGameLevel('story-sparks', level, roundEase(s.silly, story.beats.length));
          sfx.fanfare();
          setPhase('levelDone');
        }
      }, 700);
    } else {
      statsRef.current.silly += 1;
      sfx.giggle();
      setSillyThisBeat(n => n + 1);
      setWobble(true);
      setTimeout(() => setWobble(false), 600);
      setPetMood('oops');
      setNoelLine(sillyThisBeat + 1 >= 2
        ? `Hee hee — so silly! Look, ${pet.name} is under what REALLY happens!`
        : 'Hee hee — that WOULD be silly! What would REALLY happen?');
      setNoelMood('thinking');
    }
  }

  // tapping the friend asks for help (Muse round 7): it flies to the good choice
  function tickle() {
    chime.tap();
    if (!picked && phase === 'playing') {
      setAskedHelp(true);
      setNoelLine(`${pet.name} flew over to help. Look where ${pet.name} is!`);
      return;
    }
    setPetMood('dance');
    setTimeout(() => setPetMood('idle'), 1300);
  }

  const options: { kind: 'good' | 'silly'; c: Choice }[] = flipped
    ? [{ kind: 'silly', c: beat.silly }, { kind: 'good', c: beat.good }]
    : [{ kind: 'good', c: beat.good }, { kind: 'silly', c: beat.silly }];

  // Kailia stands on the last page stone she reached; the last stone is beside the book
  const kailiaX = stoneX(step);
  const hintOn = (sillyThisBeat >= 2 || askedHelp) && !picked;
  const goodSlot = options.findIndex(o => o.kind === 'good');
  // the friend stays beside Kailia; with a hint it runs under the bubble that really happens
  const hintX = BUBBLE_X[goodSlot];
  const petX = hintOn
    ? (Math.abs(hintX - kailiaX) < 15 ? clampPct(hintX + (hintX > kailiaX ? 9 : -9)) : hintX)
    : clampPct(kailiaX + (kailiaX > 70 ? -15 : 15));

  return (
    <main className="relative overflow-hidden min-h-screen pb-6" style={{ background: 'linear-gradient(180deg, #3b0764 0%, #6b21a8 60%, #9d174d 130%)', isolation: 'isolate' }}>
      <GameBackdrop mode="play" />
      <div data-play-col className="max-w-md mx-auto px-3 relative">

        <div className="flex items-center justify-between pt-4 pb-2 px-1 relative z-10">
          <Link href="/play" className="kp-back h-11 px-3 inline-flex items-center rounded-full text-sm font-bold text-white"
            style={{ background: 'rgba(255,255,255,0.15)' }}>← Map</Link>
          <h1 className="text-xl font-extrabold text-white drop-shadow">
            Story Sparks <span className="text-xs font-bold text-yellow-300 align-middle ml-1 px-2 py-0.5 rounded-full" style={{ background: 'rgba(253,224,71,0.15)', border: '1px solid rgba(253,224,71,0.4)' }}>Lv {level}</span>
          </h1>
          <span className="flex justify-end gap-1 w-14">
            {phase === 'playing' && story.beats.map((_, i) => (
              // one dot per page: done pages glow, this page has a ring
              <span key={i} data-page-dot={i < beatIdx ? 'done' : i === beatIdx ? 'now' : 'next'} className="inline-block w-2.5 h-2.5 rounded-full"
                style={{ background: i <= beatIdx ? '#FDE047' : 'rgba(255,255,255,0.35)', boxShadow: i < beatIdx ? '0 0 8px #FDE047' : i === beatIdx ? '0 0 0 2px #FFFFFF' : undefined,
                  transform: i === beatIdx ? 'scale(1.2)' : undefined, transition: 'all 0.3s' }} />
            ))}
          </span>
        </div>

        {phase === 'intro' && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <GameIntro
              title="Story Sparks"
              theme={{ bg: 'radial-gradient(130% 85% at 50% 0%, #9d174d 0%, #581c87 55%, #2e1065 100%)', accent: '#E879F9', accent2: '#A21CAF' }}
              pet={pet}
              story={<><p>
                The Story Keepers&apos; books lost their pages!
              </p>
              <p>
                YOU hold the story spark — at every page, choose what <strong>really</strong> happens
                next, and the tale comes back to life!
              </p></>}
              extras={<div className="flex items-end justify-center gap-3"><span className="mb-2 float inline-block" style={{ animationDelay: '0.5s' }}><Book size={50} /></span></div>}
              levels={<LevelPath gameId="story-sparks" level={level} onPick={setLevel} startLevel={fit.startLevel} />}
              startLabel={<>Open &ldquo;{story.title}&rdquo;</>}
              onStart={startLevel}
              footer={<SkillIntro gameId="story-sparks" />}
            />
          </div>
        )}

        {phase === 'playing' && (
          <div className="relative z-10">
            {/* the story page */}
            <div key={beatKey} data-story-page={beatIdx + 1} className={`rounded-3xl px-5 py-4 mt-1 text-center shadow-2xl relative ${turning ? 'page-out' : 'page-in'}`}
              style={{ background: 'linear-gradient(180deg, #FFFBEB, #FEF3C7)', border: '3px solid #3b2416' }}>
              <p className="text-xs font-bold text-amber-700 uppercase tracking-widest mb-1">{story.title} · page {beatIdx + 1}</p>
              <span className="block my-2 float"><Pic s={beat.scene} size={66} /></span>
              <p className="text-lg font-extrabold text-amber-950 leading-snug">{beat.text}</p>
            </div>

            {/* the Story Keepers' sky: two story bubbles, the page-stone path and the book */}
            <Stage field world="nova" className="mt-3" style={{ aspectRatio: '1 / 0.86' }}>
              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <g filter="url(#kp-brush)">
                  <path d="M0 86 Q20 80 42 85 T78 83 T100 84 V100 H0z" fill="#F3D9F7" stroke="#3b2416" strokeWidth="0.5" />
                  <path d="M0 92 Q30 88 60 92 T100 90 V100 H0z" fill="#E8C3F0" />
                </g>
                {story.beats.map((_, i) => (
                  <ellipse key={i} cx={stoneX(i + 1)} cy="94" rx="5.4" ry="2.4" filter="url(#kp-brush)"
                    fill={i < step ? '#FFE27A' : '#FFFFFF'} stroke="#3b2416" strokeWidth="0.5"
                    style={{ transition: 'fill 0.5s', filter: i < step ? 'drop-shadow(0 0 2px #FDE047)' : undefined }} />
                ))}
              </svg>
              {/* the Story Keepers' book on its stand: it opens when the tale is whole */}
              <div className="absolute pointer-events-none" style={{ left: `${BOOK_X}%`, top: '96%', transform: 'translate(-50%, -100%)', zIndex: 4 }} aria-hidden="true">
                <div className={step >= story.beats.length ? 'star-burst' : 'float'} style={{ filter: 'drop-shadow(0 0 10px rgba(255,241,184,0.8))' }}>
                  <Book size={58} open={step >= story.beats.length} />
                </div>
                <svg width="58" height="18" viewBox="0 0 58 18" style={{ display: 'block', marginTop: -6 }}>
                  <g filter="url(#kp-edge)"><path d="M10 2 H48 L42 16 H16z" fill="#C9822F" stroke="#3b2416" strokeWidth="2" strokeLinejoin="round" /></g>
                </svg>
              </div>

              {/* story bubbles */}
              {options.map((o, i) => {
                const glow = hintOn && o.kind === 'good';
                return (
                  <div key={`${beatKey}-${o.c.t}`} className="absolute" style={{ left: `${BUBBLE_X[i]}%`, top: '4%', width: '46%', transform: 'translateX(-50%)', zIndex: 8 }}>
                    <div className="float-up-in" style={{ animationDelay: `${i * 140}ms` }}>
                      <div className={picked === 'good' && o.kind === 'good' ? 'pop' : wobble && o.kind === 'silly' ? 'soft-wobble' : ''}>
                      <div className="bob-drift" style={{ animationDuration: `${3.6 + i * 0.8}s`, animationDelay: `${i * -1.1}s`, ['--dx' as string]: '3px', ['--dy' as string]: '5px' } as React.CSSProperties}>
                        <button data-kind={o.kind} onClick={() => choose(o.kind, i)}
                          className={`w-full flex flex-col items-center gap-1.5 rounded-[26px] px-2.5 py-3 text-center transition-transform active:scale-[0.96] ${glow ? 'hint-glow' : ''}`}
                          style={{ background: glow ? 'linear-gradient(180deg, #FFFDF0, #FFF3C4)' : 'linear-gradient(180deg, #FFFFFF, #FFF4FB)', border: '3px solid #3b2416',
                            boxShadow: glow ? '0 6px 0 rgba(59,36,22,0.25), 0 0 0 4px #FDE047, 0 0 22px rgba(253,224,71,0.9)' : '0 6px 0 rgba(59,36,22,0.25), 0 0 18px rgba(255,214,245,0.5)', minHeight: 150 }}>
                          <Pic s={o.c.e} size={48} />
                          <span className="font-extrabold text-purple-950 leading-snug" style={{ fontSize: 16 }}>{o.c.t}</span>
                        </button>
                        {/* bubble tail */}
                        <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true" style={{ display: 'block', margin: '-3px auto 0' }}>
                          <path d="M2 1 Q11 4 20 1 L11 13z" fill="#FFF4FB" stroke="#3b2416" strokeWidth="2.4" strokeLinejoin="round" />
                          <path d="M1 0 H21" stroke="#FFF4FB" strokeWidth="3" />
                        </svg>
                      </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              <KailiaActor x={kailiaX} y={95} h={80} hop={kailiaHop} moveMs={2200} />
              <div data-pet>
                <Actor art={pet.art} name={pet.name} x={petX} y={95} h={58}
                  mood={hintOn ? 'talk' : petMood} moodKey={petMoodKey} moveMs={hintOn ? 900 : 480} onTap={tickle} z={7} tapLabel={`Ask ${pet.name} for a hint`} />
              </div>
              {burstLayer}
            </Stage>

            <p className="text-center text-sm font-extrabold text-pink-200 mt-2">What happens next? Tap a bubble!</p>

            <div className="flex items-center gap-3 mt-2 rounded-2xl p-2.5"
              style={{ background: 'rgba(255,255,255,0.1)', border: '1.5px solid rgba(255,255,255,0.2)' }}>
              <PandaSprite size={46} expression={noelMood} style={{ flexShrink: 0 }} />
              <div data-read-aloud className="rounded-2xl px-3 py-2 text-lg font-bold text-gray-900 bg-white relative">
                <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-0 h-0"
                  style={{ borderTop: '7px solid transparent', borderBottom: '7px solid transparent', borderRight: '9px solid white' }} />
                {noelLine}
              </div>
            </div>
            <p className="text-center text-[11px] text-pink-200 mt-2" style={{ opacity: 0.75 }}>
              Grown-ups: reading the pages aloud together makes this quest extra powerful!
            </p>
          </div>
        )}
      </div>

      {phase === 'levelDone' && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <GameFinish
            title={`Level ${level} complete!`}
            theme={{ bg: 'linear-gradient(135deg, #581c87, #9d174d)', accent: '#E879F9', accent2: '#A21CAF' }}
            pet={pet}
            trophy={<span className="inline-block" style={{ filter: 'drop-shadow(0 0 18px rgba(255,241,184,0.7))' }}><Book size={92} open /></span>}
            message={<>The story lives again! &ldquo;{story.title}&rdquo; is back on the Story Keepers&apos; shelf.</>}
            earned={awarded}
            actions={<>
              <PlayButton theme={GOLD} onClick={() => { setLevel(levelAfter('story-sparks', level)); setPhase('intro'); }}>Next story <GoArrow /></PlayButton>
              <SoftButton href="/play">Back to the map</SoftButton>
            </>}
          />
        </div>
      )}
    </main>
  );
}
