// ── Talking mouths (Kelvin 2026-12-17: "Noel and Kailia's mouths are not
// moving ... I want them to move and follow the sentences") ──
// Each painted front portrait has five painted talk mouths, closed (between
// words) then a little open to wide open (the same mouths as the ads and the cartoon), stacked in one
// small sheet. `box` is where the mouth sits on the portrait, in the
// portrait's own pixels. While the character's recorded line plays, the
// mouth follows its loudness (public/voice/mouth.json via mouthOpen() in
// lib/voice.ts). Sheets: scripts/talk-mouths/sheet.py.

export interface TalkMouth {
  /** the portrait these mouths were painted on */
  portrait: string;
  /** mouths 1-5 stacked top to bottom: closed, then a little .. wide open */
  sheet: string;
  /** x0, y0, x1, y1 on the portrait */
  box: [number, number, number, number];
}

export const TALK_MOUTHS: Record<'kailia' | 'noel', TalkMouth> = {
  kailia: {
    portrait: '/characters/painted/kailia/portrait-front.png',
    sheet: '/characters/painted/kailia/talk/mouths.png',
    box: [146, 222, 218, 276],
  },
  noel: {
    portrait: '/characters/painted/noel/portrait-front.png',
    sheet: '/characters/painted/noel/talk/mouths.png',
    box: [140, 195, 238, 236],
  },
};

/** The mouths for this picture, or null when they weren't painted for it. */
export function talkMouthFor(character: 'kailia' | 'noel', src: string): TalkMouth | null {
  const m = TALK_MOUTHS[character];
  return src.split('?')[0] === m.portrait ? m : null;
}
