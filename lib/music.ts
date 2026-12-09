// ── Soft background music for the games ──
// A gentle, lullaby-lofi loop made right here in code with the browser's
// Web Audio (no music files, no network, nothing to license: the notes
// are written below, so the app owns them outright).
//
// Four layers, all kept quiet so they sit under the game:
//   pad      warm, slow chords (the "bed")
//   bass     one soft low note per chord
//   bells    a sparse, mellow kalimba melody on a calm 5-note scale
//            (kept in a middle range with short, soft ringing: Kelvin
//            found the earlier long high tones unpleasant, 2026-11-04)
//   shaker   a whisper of rhythm on the off-beats
// Each game gets its own little tune (picked from the page's address),
// all in the same calm style. Music dips while Noel is talking.
//
// The welcome tune (front page, story, map; Kelvin 2026-11-21: "a mellow
// background sound when the app is opened, gaming kind of sound for kids,
// fun and mellow") is a written-out, catchy little game theme instead of
// a made-up one: a bouncy bass, a soft thump and clap, and a hummable
// marimba hook over a lighter pad, at a happy walking pace. Kelvin found
// the first version "almost like spa music" and asked for the middle
// between calming and exciting (2026-11-21): faster, plucky, less pad;
// then "a bit more exciting": 116 bpm, a fuller hook, a firmer beat.
// Still round and low enough to sit under Noel's voice. Calm mode drops the
// beat and the bounce and plays it softer, the old dreamy way.

import { onTalking } from './voice';
import { musicOut } from './sfx';
import { loadA11y } from './accessibility';

type Song = {
  bpm: number;
  /** chords as MIDI notes, one chord per bar */
  chords: number[][];
  /** notes the melody may use (MIDI) */
  scale: number[];
  /** a written-out melody (8 bars x 8 eighths) instead of a made-up one */
  tune?: (number | null)[];
  /** the bouncy game feel: bass on the off-beats and a soft thump */
  bouncy?: boolean;
};

const _ = null;
/** The welcome theme: C, Am, F, G with a hummable hook, all in the middle range. */
export const WELCOME_SONG: Song = {
  bpm: 116,
  chords: [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]],
  scale: [60, 62, 64, 67, 69, 72],
  bouncy: true,
  tune: [
    67, _, 64, 67, 69, _, 67, _,
    64, _, 60, 64, 67, _, 69, 71,
    72, _, 69, 72, 69, _, 65, _,
    67, _, 71, _, 74, 72, 71, _,
    72, _, 67, 64, 67, _, 69, _,
    67, _, 64, 60, 64, _, 65, 67,
    69, 67, 69, _, 72, _, 69, _,
    67, _, 62, _, 60, 64, 67, _,
  ],
};
/** The page key that plays the welcome theme. */
export const WELCOME = '/welcome';

const SONGS: Song[] = [
  // F major, drifting down: Fmaj7, Em7, Dm7, Cmaj7
  { bpm: 74, chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],
    scale: [60, 62, 65, 67, 69, 72, 74] },
  // C major, sunny: Cmaj9, Am7, Fmaj7, G6
  { bpm: 78, chords: [[48, 55, 59, 62], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 52, 59]],
    scale: [60, 62, 64, 67, 69, 72, 76] },
  // D major, dreamy: Dmaj7, Bm7, Gmaj7, A6
  { bpm: 70, chords: [[50, 57, 61, 64], [47, 54, 57, 62], [43, 50, 54, 59], [45, 52, 54, 61]],
    scale: [62, 64, 66, 69, 71, 74, 76] },
  // A minor, cosy night: Am9, Fmaj7, Cmaj7, Em7
  { bpm: 68, chords: [[45, 52, 55, 59], [41, 48, 52, 57], [48, 52, 55, 59], [40, 47, 50, 55]],
    scale: [57, 60, 62, 64, 67, 69, 72] },
];

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** A tiny repeatable random generator, so each game's tune is always the same. */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Write a melody: 8 bars x 8 eighth-notes. null = rest. Sparse and stepwise, so it stays calm. */
function writeMelody(song: Song, rand: () => number): (number | null)[] {
  const out: (number | null)[] = [];
  let i = Math.floor(song.scale.length / 2);
  for (let bar = 0; bar < 8; bar++) {
    for (let step = 0; step < 8; step++) {
      const onBeat = step % 2 === 0;
      const play = rand() < (onBeat ? 0.42 : 0.14) && !(bar % 4 === 3 && step > 4); // breathe at phrase ends
      if (!play) { out.push(null); continue; }
      const move = Math.round((rand() - 0.5) * 3); // -1, 0 or +1 mostly
      i = Math.max(0, Math.min(song.scale.length - 1, i + move));
      out.push(song.scale[i]);
    }
  }
  return out;
}

const VOLUME = 0.9;    // overall: under the sound effects, soft enough to talk over
const DUCKED = 0.32;   // while Noel talks

/**
 * The music's own noise (reverb tail, shaker, brush hits). It never draws on
 * Math.random: the engine is built and rebuilt inside taps, at moments that
 * depend on timing, and each build took ~290,000 random numbers. That shifted
 * every random number a game drew after it, so the same level could lay out
 * two different ways (Hidden Friends' art check flipped between two scenes,
 * 2026-12-09). Noise is noise: a tiny generator of its own sounds the same.
 */
let hissSeed = 0x9e3779b9;
function hiss() {
  hissSeed = (hissSeed + 0x6d2b79f5) | 0;
  let t = Math.imul(hissSeed ^ (hissSeed >>> 15), 1 | hissSeed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

class ChillPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private duck: GainNode | null = null;
  private dry: GainNode | null = null;
  private wet: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private song: Song = SONGS[0];
  private melody: (number | null)[] = [];
  private step = 0;          // eighth-note counter
  private nextTime = 0;
  private stopTalk: (() => void) | null = null;
  private noise: AudioBuffer | null = null;
  private tone: BiquadFilterNode | null = null;
  playing = false;

  /** Pick this page's tune. Same page, same tune, every time. */
  choose(key: string) {
    if (key === WELCOME) {
      this.song = WELCOME_SONG;
      this.melody = WELCOME_SONG.tune!;
      return;
    }
    const h = hash(key);
    const song = SONGS[h % SONGS.length];
    this.song = song;
    this.melody = writeMelody(song, seeded(h));
  }

  private build() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.duck = ctx.createGain();
    this.duck.gain.value = 1;

    // a soft lowpass takes the edge off everything
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1800;
    tone.Q.value = 0.3;
    this.tone = tone;

    // a roomy reverb made from fading noise
    const verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (hiss() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    verb.buffer = ir;

    this.dry = ctx.createGain(); this.dry.gain.value = 0.75;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.35;
    this.dry.connect(tone);
    this.wet.connect(verb).connect(tone);
    tone.connect(this.duck).connect(this.master).connect(musicOut(ctx)); // grown-ups' music slider

    // one second of noise for the shaker
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = hiss() * 2 - 1;
  }

  private send(node: AudioNode, wet = 0.5) {
    const d = this.ctx!.createGain(); d.gain.value = 1 - wet * 0.5;
    const w = this.ctx!.createGain(); w.gain.value = wet;
    node.connect(d).connect(this.dry!);
    node.connect(w).connect(this.wet!);
  }

  private pad(notes: number[], t: number, dur: number, level = 1) {
    const ctx = this.ctx!;
    notes.forEach((m, k) => {
      [-6, 6].forEach(cents => {
        const o = ctx.createOscillator();
        o.type = 'sine'; // pure and round: no buzzy high overtones
        o.frequency.value = hz(k === notes.length - 1 ? m - 12 : m); // low and warm, top note tucked down
        o.detune.value = cents;
        const g = ctx.createGain();
        const peak = 0.034 * level;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
        g.gain.linearRampToValueAtTime(peak * 0.7, t + dur * 0.8);
        g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 650;
        o.connect(f).connect(g);
        this.send(g, 0.6);
        o.start(t); o.stop(t + dur + 0.7);
      });
    });
  }

  private bass(m: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz(m - 12 < 33 ? m : m - 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.03, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    this.send(g, 0.15);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /** A music-box / kalimba pluck: a pure tone plus a quiet bell overtone, fading fast. */
  private bell(m: number, t: number) {
    const ctx = this.ctx!;
    const f0 = hz(m);
    [[1, 0.07, 0.9], [2, 0.006, 0.25]].forEach(([mult, peak, decay]) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f0 * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g);
      this.send(g, 0.35);
      o.start(t); o.stop(t + decay + 0.05);
    });
  }

  /** A soft, round thump on the beat (a pillow, not a drum kit). */
  private thump(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g);
    this.send(g, 0.1);
    o.start(t); o.stop(t + 0.25);
  }

  /** A wooden marimba note: round, bright for a moment, gone quickly. Playful, not dreamy. */
  private marimba(m: number, t: number, level = 1) {
    const ctx = this.ctx!;
    const f0 = hz(m);
    [[1, 0.085, 0.42], [4, 0.01, 0.06], [10, 0.003, 0.02]].forEach(([mult, peak, decay]) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f0 * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak * level, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g);
      this.send(g, 0.18);
      o.start(t); o.stop(t + decay + 0.05);
    });
  }

  /** A soft clap on beats 2 and 4: a puff of filtered noise. */
  private clap(t: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.036, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    src.connect(bp).connect(g);
    this.send(g, 0.3);
    src.start(t, hiss() * 0.8); src.stop(t + 0.16);
  }

  private shaker(t: number, accent: boolean, boost = 1) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass'; hp.frequency.value = 3800; hp.Q.value = 0.8;
    const g = ctx.createGain();
    const peak = (accent ? 0.012 : 0.006) * boost;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(hp).connect(g);
    this.send(g, 0.3);
    src.start(t, hiss() * 0.8); src.stop(t + 0.12);
  }

  private schedule = () => {
    const ctx = this.ctx;
    if (!ctx) return;
    const eighth = 60 / this.song.bpm / 2;
    const bars = this.song.chords.length;
    while (this.nextTime < ctx.currentTime + 0.4) {
      const t = this.nextTime;
      const s = this.step % 64;          // 8-bar loop
      const inBar = s % 8;
      const bar = Math.floor(s / 8);
      const chord = this.song.chords[bar % bars];
      const bounce = !!this.song.bouncy && !loadA11y().calmMode;
      if (this.tone) this.tone.frequency.setTargetAtTime(bounce ? 2600 : 1800, t, 0.5); // a little brighter when playful
      if (inBar === 0) {
        // lighter pad: the floaty "spa" bed was the dreamy part. The playful tune
        // opens with the beat and the hook, no hum (Kelvin: "lessen the hymn in
        // the start"); the soft pad only joins from bar 3, very low.
        if (!bounce) this.pad(chord, t, eighth * 8);
        else if (this.step >= 16) this.pad(chord, t, eighth * 8, 0.3);
        this.bass(chord[0], t, bounce ? eighth * 2.5 : eighth * 5);
      }
      if (bounce) {
        // the game feel: bass hops on 1, the "and" of 2, and 4; a soft thump on 1 and 3
        if (inBar === 3) this.bass(chord[0], t, eighth * 2);
        if (inBar === 6) this.bass(chord[0] + 7, t, eighth * 2);
        if (inBar === 0 || inBar === 4) this.thump(t); // the beat starts right away
        if ((inBar === 2 || inBar === 6) && this.step >= 8) this.clap(t);
      } else if (inBar === 5) this.bass(chord[0] + 7, t, eighth * 3); // a soft "and" note on the fifth
      // drums stay out for the first 2 bars of the first time round, then join quietly
      if ((this.step >= 16 || (bounce && this.step >= 8)) && inBar % 2 === 1) this.shaker(t, inBar === 3 || inBar === 7, bounce ? 1.7 : 1);
      const note = this.melody[s];
      const swing = inBar % 2 ? eighth * 0.08 : 0; // a little swing
      if (bounce) {
        if (note != null) this.marimba(note, t + swing, 1.1); // the hook from the first note
        // a quiet answer from the chord when the tune rests, so it keeps moving
        else if (note == null && this.step >= 16 && inBar % 2 === 1) this.marimba(chord[1 + (inBar >> 1) % 3] + 12, t + swing, 0.45);
      } else if (note != null && this.step >= 8) this.bell(note, t + swing);
      this.nextTime += eighth;
      this.step++;
    }
  };

  /**
   * iPhone home-screen apps keep the page alive in the background. When the
   * app is opened again, the old audio engine can be stuck silent while it
   * still says "running", and only turning sound off and on woke it (Kelvin,
   * 2026-11-22). So the first tap after the page loads and after every return
   * from the background builds a fresh engine inside that tap.
   */
  private stale = true;
  markStale() { this.stale = true; }

  /** Throw the old engine away (it is rebuilt by the next start()). */
  private renew() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stopTalk?.(); this.stopTalk = null;
    this.playing = false;
    const old = this.ctx;
    this.ctx = null;
    try { void old?.close().catch(() => {}); } catch { /* ignore */ }
  }

  /** `fromTap`: called inside a real tap, the only moment a phone lets a new engine start. */
  start(fromTap = false) {
    if (typeof window === 'undefined') return;
    try {
      if (fromTap && this.ctx && (this.stale || (this.ctx.state !== 'running' && this.ctx.state !== 'suspended'))) this.renew();
      if (fromTap) this.stale = false;
      if (!this.ctx) this.build();
      const ctx = this.ctx!;
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      if (this.playing) return;
      this.playing = true;
      this.step = 0;
      this.nextTime = ctx.currentTime + 0.15;
      const now = ctx.currentTime;
      this.master!.gain.cancelScheduledValues(now);
      this.master!.gain.setValueAtTime(Math.max(0.0001, this.master!.gain.value), now);
      this.master!.gain.linearRampToValueAtTime(loadA11y().calmMode ? VOLUME * 0.7 : VOLUME, now + 2.5); // fade in gently (softer in Calm mode)
      this.timer = setInterval(this.schedule, 100);
      this.schedule();
      this.stopTalk = onTalking(talking => {
        const d = this.duck; const c = this.ctx;
        if (!d || !c) return;
        const t = c.currentTime;
        d.gain.cancelScheduledValues(t);
        d.gain.setValueAtTime(d.gain.value, t);
        d.gain.linearRampToValueAtTime(talking ? DUCKED / VOLUME : 1, t + (talking ? 0.25 : 1.2));
      });
    } catch { this.playing = false; /* music is a bonus */ }
  }

  stop() {
    if (!this.playing || !this.ctx) return;
    this.playing = false;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.master!.gain.cancelScheduledValues(now);
    this.master!.gain.setValueAtTime(this.master!.gain.value, now);
    this.master!.gain.linearRampToValueAtTime(0.0001, now + 0.8);
    const timer = this.timer;
    this.timer = null;
    this.stopTalk?.(); this.stopTalk = null;
    setTimeout(() => {
      if (timer) clearInterval(timer);
      if (!this.playing) void ctx.suspend().catch(() => {});
    }, 900);
  }

  /** Pause while the app is in the background, pick up when it's back. */
  pause() { if (this.ctx && this.playing) void this.ctx.suspend().catch(() => {}); }
  resume() { this.stale = true; if (this.ctx && this.playing) void this.ctx.resume().catch(() => {}); }
}

let player: ChillPlayer | null = null;
export function music() {
  player = player ?? new ChillPlayer();
  return player;
}
