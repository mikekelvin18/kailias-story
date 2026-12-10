// ── Parent-facing skill notes, one per game ──
// Shown as a small collapsible "For grown-ups" box on each game's intro
// screen: which skills the game targets and what it quietly notices.
// Written in plain parent language — no clinical jargon, no scores talk.

export interface SkillNote {
  skills: string[];        // short chips, e.g. "🤲 Fine motor"
  builds: string;          // what the game develops
  notices: string;         // what the app quietly observes
}

export const SKILL_INFO: Record<string, SkillNote> = {
  'cargo-count': {
    skills: ['Counting', 'Making numbers'],
    builds: 'Counting out an exact amount, then making a number from parts: boxes of 2, 5 and 10 build counting on, adding and early place value. Fixing an overshoot by sending a box back builds taking away.',
    notices: 'How often the rocket launches on the first try, how many launches each order needs, and the biggest order loaded.',
  },
  'reef-explorer': {
    skills: ['Looking closely', 'Visual search'],
    builds: 'Searching a dark, busy scene a little at a time and comparing color and pattern details: visual discrimination and steady scanning.',
    notices: 'First-try finds, how long each search takes, and how subtle a difference your child can spot.',
  },
  'word-wizard': {
    skills: ['📖 Books & sounds', '🔤 Phonics'],
    builds: 'Climbs the reading ladder: picture words, first letters and rhymes, blending sounds, then sentence meaning and vocabulary.',
    notices: 'Which reading chapter your child is on, first-try reads, and how long each word takes to read.',
  },
  'sense-explorer': {
    skills: ['👀 Visual discrimination', '🌈 Sorting'],
    builds: 'Spotting and sorting by color, shape and kind among moving things, and noticing small color differences.',
    notices: 'Accuracy in each kind of round and the smallest color difference your child can spot.',
  },
  'night-flight': {
    skills: ['Visual memory', 'Sequencing'],
    builds: 'Holding a path of places in mind and repeating it in order: visual-spatial working memory.',
    notices: 'The longest star path remembered, and how it grows over time.',
  },
  'vine-weave': {
    skills: ['Hand skills', 'Planning'],
    builds: 'Slow, controlled finger movement through narrow gaps, planning a route ahead, and hand steadiness.',
    notices: 'How often the vine brushes a branch, and how long each vine takes.',
  },
  'gem-scales': {
    skills: ['Counting', 'Early adding'],
    builds: 'One-to-one counting, "same as" and "more or less", counting by twos with gem pairs, and putting two heaps together.',
    notices: 'The biggest amount balanced and how many extra moves were needed.',
  },
  'star-letters': {
    skills: ['Letters', 'First sounds', 'Hand skills'],
    builds: 'Letter shapes stroke by stroke, letter names, and hearing the first sound of a word.',
    notices: 'Stray taps while joining the stars, and whether the matching word was found.',
  },
  'slow-waves': {
    skills: ['Calm', 'Body awareness'],
    builds: 'Slow belly breathing paced by the tide, a simple calming tool for big feelings.',
    notices: 'How closely holding and letting go matched the tide, and the breath length managed.',
  },
  'kiko-says': {
    skills: ['Listening', 'Following directions'],
    builds: 'Understanding spoken directions with describing words and remembering steps in order. Kiko only talks; nothing records your child.',
    notices: 'How many steps were followed, and how often Kiko was asked to repeat or show the words.',
  },
  'dragon-bridge': {
    skills: ['Fair sharing', 'Patterns', 'Counting on'],
    builds: 'Sharing a set equally (early division, and what is left over), spotting and continuing patterns of color and shape, then counting on and back by 1s, 2s, 5s and 10s.',
    notices: 'How often shares come out fair on the first go, first-try pattern stones, how long each stone takes, and the biggest amounts and numbers reached.',
  },
  'potion-sort': {
    skills: ['🧠 Thinking & remembering', '⚡ Sorting speed'],
    builds: 'Sorting by category under time pressure, quick color/rule matching, and impulse control (waiting for the right bin).',
    notices: 'Sorting accuracy, average decision speed, and how many colors your child can juggle at once.',
  },
  'noel-roll': {
    skills: ['🤲 Hand–eye timing', '🧠 Focus'],
    builds: 'Timing a tap to something moving toward you (anticipation timing), watching ahead while acting, and staying with a task as it speeds up.',
    notices: 'Logs cleared on the first try, how early or late each bounce starts, and fireflies caught as the hill gets faster.',
  },
  'gentle-garden': {
    skills: ['✂️ Cutting on a line', '🤲 Steady hand control'],
    builds: 'Guiding a finger along a line with control (the same eye–hand skill as cutting with scissors), stopping at a boundary, and planning one long smooth stroke.',
    notices: 'How close each cut lands to the line, how many land right on it, cuts that go inside the line, and long smooth cuts as the shapes get trickier.',
  },
  'firefly-catch': {
    skills: ['🤲 Hand skills', '⚡ Reaction speed'],
    builds: 'Finger accuracy on moving targets, controlled dragging, and hand–eye coordination.',
    notices: 'How precisely and quickly taps land, and how steadily your child drags.',
  },
  'snack-quest': {
    skills: ['🔢 Counting', '🧠 Planning'],
    builds: 'Counting with one-to-one correspondence, early addition ("how many more?"), and route planning.',
    notices: 'Counting accuracy, first-try deliveries, and the biggest number handled confidently.',
  },
  'sky-mail': {
    skills: ['🔢 Counting', '📖 Books & sounds', '🤲 Hand skills', '🗣️ Feelings', '🌈 Matching', '🧠 Impulse control'],
    builds: 'Each mailbag targets one skill — from comparing amounts to judging word order to resisting a misleading word.',
    notices: 'Accuracy per deck, decision speed, and how straight and confident each swipe is.',
  },
  'moonlight-match': {
    skills: ['🧠 Visual memory', '📖 Letters (older kids)'],
    builds: 'Holding locations in mind, matching pairs, and — for readers — linking capital and lowercase letters.',
    notices: 'How many flips each pair takes and how streaks grow with focus.',
  },
  'echo-song': {
    skills: ['🧠 Sequence memory', '🌈 Listening'],
    builds: 'Holding a growing sound-and-light sequence in mind and repeating it in order.',
    notices: 'The longest melody echoed correctly — a classic working-memory span.',
  },
  'story-sparks': {
    skills: ['🗣️ Talking & listening', '🧠 Social thinking'],
    builds: 'Predicting what sensibly happens next in a story — the root of narrative and social understanding. Read the pages aloud together!',
    notices: 'How often the sensible continuation is chosen over the silly one.',
  },
  'tea-party': {
    skills: ['🗣️ Kind words', '🤝 Friendship skills'],
    builds: 'Choosing what to say with friends: hello and bye-bye, please and thank you, sharing, saying sorry, comforting, taking turns, including others, and later kind honesty and working out disagreements. Acting it out together at real snack times makes it stick!',
    notices: 'How often the kind words are picked first, and which kinds of moments (sharing, sorry, turns…) need a little help.',
  },
  'picture-talk': {
    skills: ['🗣️ Talking', '👂 Understanding questions'],
    builds: 'Talking about a busy picture: finding a friend, naming it, saying what it is doing, how it feels and why, what happens next, and telling a whole little story. Nothing is recorded; a grown-up taps how each answer went.',
    notices: 'Which kinds of questions get a whole sentence, a few words or a point, so you can see where talking is growing.',
  },
  'drum-parade': {
    skills: ['👂 Listening', '🥁 Rhythm and timing'],
    builds: 'Listening to a short beat and copying it: first steady taps, then long and short beats. Rhythm copying goes hand in hand with early speech, reading and moving in time. Clap beats back and forth together!',
    notices: 'How many taps are copied, whether long and short beats come out the right way, and how often the beat is played together.',
  },
  'tidy-up': {
    skills: ['🧠 Following steps', '🏠 Helping at home'],
    builds: 'Listening to a tidy-up order of one to five steps and doing them in order, later from memory. Real tidy-ups at home build the same skill: start with one step, then two!',
    notices: 'How many steps in a row are followed, how often things are done in the right order first time, and how often the order is looked at again.',
  },
  'hidden-friends': {
    skills: ['🧠 Visual search', '🌈 Discrimination'],
    builds: 'Scanning a busy scene systematically and telling look-alikes apart.',
    notices: 'Search time and taps on look-alikes before finding the real targets.',
  },
  'fine-motor': {
    skills: ['🤲 Pre-writing control'],
    builds: 'Steady tracing within boundaries — the movement foundation of handwriting.',
    notices: 'How closely the traced line follows the path, smoothness, and pen lifts.',
  },
  'firefly-trails': {
    skills: ['🤲 Hand skills', '🧠 Visual memory'],
    builds: 'Controlled tracing of shapes and patterns; higher levels fade the guide so your child traces from memory — pre-writing and recall in one.',
    notices: 'How closely the trail is followed, wobble from the path, and how much of a faded shape is remembered.',
  },
  'journey': {
    skills: ['🔢 Counting', '🧠 Memory', '🌈 Matching', '🗣️ Feelings', '📖 Words'],
    builds: 'An explorable RPG-style world where every creature encountered poses a different kind of little challenge — a gentle mixed workout across skills, Pokémon-adventure style.',
    notices: 'Which challenge types are solved first-try, and which need another look.',
  },
  'trail-walk': {
    skills: ['🔢 Counting', '🧠 Memory', '🌈 Matching', '🗣️ Feelings', '📖 Words'],
    builds: 'A relaxed walking adventure where every creature met poses a different kind of little challenge — a gentle mixed workout across skills.',
    notices: 'Which challenge types are solved first-try, and which need another look.',
  },
};
