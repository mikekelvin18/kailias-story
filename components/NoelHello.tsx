'use client';

// ── Noel says hi on the front page ──
// The front page used to be completely silent, so a family opening the
// app heard nothing at all. Phones only allow sound after a tap, so Noel
// can't talk the moment the page opens; instead a little speech bubble
// invites a tap, and tapping Noel, Kailia or the bubble plays his
// recorded hello (lib/voice.ts). Nothing is ever recorded or sent.

import { useEffect, useState } from 'react';
import KailiaSprite from '@/components/characters/KailiaSprite';
import PandaSprite from '@/components/characters/PandaSprite';
import { say, hush, onTalking } from '@/lib/voice';
import { loadA11y, updateA11yPrefs } from '@/lib/accessibility';

// Recorded in Noel's voice (scripts/voice-lines.mjs picks these up).
export const HELLO = "Hi, friend! I'm Noel. Kailia and I are going on a big adventure. Will you come with us?";
// Kailia says hi first, in her own recorded voice (public/audio/kailia), so
// both of them talk and both mouths move (Kelvin 2026-12-17).
export const KAILIA_HELLO = "Hi! I'm Kailia.";

/** Kailia says hi, then Noel. Call from inside a tap (phones need one for sound). */
export function sayHello() {
  say(KAILIA_HELLO, { voice: 'kailia', onDone: () => say(HELLO) });
}

export default function NoelHello({ scale = 1 }: { scale?: number } = {}) {
  const [talking, setTalking] = useState(false);
  const [heard, setHeard] = useState(false);

  useEffect(() => {
    const off = onTalking(setTalking);
    return () => { off(); hush(); };
  }, []);

  const hello = () => {
    setHeard(true);
    // Tapping "say hi" is asking for sound: if sound was turned off or the
    // volume left at zero on this device, turn it back on (otherwise the
    // tap would do nothing and the app just seems broken).
    const a = loadA11y();
    if (a.reducedSound || !(Number(a.volume) > 0)) {
      updateA11yPrefs({ reducedSound: false, volume: Number(a.volume) > 0 ? a.volume : 0.8, musicOn: true });
    }
    sayHello();
  };

  return (
    <div className="relative flex flex-col items-center">
      <button type="button" onClick={hello}
        aria-label={heard ? 'Hear Noel again' : 'Tap to hear Noel say hi'}
        className={`ks-text relative mb-2 flex items-center gap-2 px-4 py-2 text-[15px] font-semibold transition-transform active:scale-95 ${heard ? '' : 'kp-hop'}`}
        style={{ background: 'var(--ks-cream)', color: 'var(--ks-ink)', border: '2px solid var(--ks-ink)', borderRadius: 'var(--ks-leaf-sm)', boxShadow: '0 4px 0 var(--ks-ink)' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="#1F2340" stroke="#1F2340" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M15.5 9a4 4 0 0 1 0 6" fill="none" stroke="#1F2340" strokeWidth="2.2" strokeLinecap="round"
            style={{ opacity: talking ? 1 : 0.55 }} />
          <path d="M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="#1F2340" strokeWidth="2.2" strokeLinecap="round"
            style={{ opacity: talking ? 1 : 0.3 }} />
        </svg>
        <span>{heard ? 'Hi, friend!' : 'Tap to say hi!'}</span>
        {/* the bubble's little tail, pointing down at Noel */}
        <span aria-hidden="true" className="absolute left-[62%] -bottom-[9px] w-4 h-4 rotate-45"
          style={{ background: 'var(--ks-cream)', borderRight: '2px solid var(--ks-ink)', borderBottom: '2px solid var(--ks-ink)' }} />
      </button>

      {/* Kailia and Noel, standing together and breathing, blinking and
          turning a little; tap either one and they hop, and Noel says hi. */}
      <div className="relative flex items-end justify-center gap-2 cursor-pointer" style={{ minHeight: Math.round(130 * scale) }} onClick={hello} data-cast-row="">
        {/* a soft shadow on the ground under their feet */}
        <span aria-hidden="true" className="absolute left-1/2 -translate-x-1/2 pointer-events-none"
          style={{ bottom: -Math.round(6 * scale), width: '96%', height: Math.round(18 * scale), borderRadius: '50%',
            background: 'radial-gradient(closest-side, rgba(10,20,10,0.42), rgba(10,20,10,0))' }} />
        <KailiaSprite size={Math.round(104 * scale)} expression="happy" talks />
        <PandaSprite size={Math.round(114 * scale)} expression="happy" talks />
      </div>
    </div>
  );
}
