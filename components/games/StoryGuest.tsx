'use client';

import { useEffect, useRef, useState } from 'react';
import { CritterSprite, type SpeciesKey } from '@/components/characters/CritterSprite';

// ── The story's friend, standing in the scene ──
// Kelvin (2026-11-23): "it says the deer are safe to cross, but it's only
// Noel". Whoever a round's little story is about must really be on screen.
// Every story deck entry names its `who`; the game puts <StoryGuest> on the
// same ground as Kailia (x, y = % of the scene, at the feet). It hops when
// the round is won. A family or a group gets a little one beside it.

/** Animals that can star in a story. Fox, owl, turtle and dragon are the
 *  child's buddies (their own pictures), so stories only use them where the
 *  game's world is theirs (Dragon Bridge, the owl's Moonlight Match). */
export type StoryWho = SpeciesKey;

const GROUPS = new Set<StoryWho>(['deer', 'bee', 'butterfly', 'parrot']);

export default function StoryGuest({ who, x, y, size = 54, cheer = false, group, z = 4, glow = 1, flip = false, say = 0 }: {
  who: StoryWho | null | undefined;
  x: number; y: number; size?: number;
  /** the round was won: a happy hop */
  cheer?: boolean;
  /** show a little one beside it (defaults on for deer, bees, butterflies, parrots) */
  group?: boolean;
  z?: number;
  /** 0–1: how lit the guest is (night scenes brighten it as they glow) */
  glow?: number;
  flip?: boolean;
  /** goes up by one for every little win (a firefly caught): the friend
   *  says something (talking critters move their mouths) and does a quick
   *  squash-and-stretch hop. Neon's art pack, 2026-12-10. */
  say?: number;
}) {
  // every new win (and the round's big cheer) is one more thing to say
  const [said, setSaid] = useState({ n: 0, big: false });
  const before = useRef({ say, cheer });
  useEffect(() => {
    const b = before.current;
    before.current = { say, cheer };
    if (cheer && !b.cheer) setSaid(p => ({ n: p.n + 1, big: true }));
    else if (say !== b.say) setSaid(p => ({ n: p.n + 1, big: false }));
  }, [say, cheer]);
  if (!who) return null;
  const many = group ?? GROUPS.has(who);
  // switching between two names of the same hop replays it without
  // re-creating the friend (a new drawing canvas on every cheer was wasteful)
  const hop = said.n === 0 ? '' : said.big ? (said.n % 2 ? 'kp-hop' : 'kp-hop2') : (said.n % 2 ? 'talk-hop' : 'talk-hop2');
  return (
    <div data-story-friend={who} className="absolute pointer-events-none" style={{
      left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -100%)', zIndex: z,
      filter: glow < 1 ? `brightness(${0.75 + glow * 0.25})` : undefined, transition: 'filter 0.6s',
    }}>
      <span key={who} className="relative inline-block drop-in" style={{ transform: flip ? 'scaleX(-1)' : undefined }}>
        <span data-guest-hop={said.n} className={`relative inline-block ${hop}`}>
          <CritterSprite species={who} size={size} say={said.n} />
          {many && (
            <span className="absolute" style={{ left: -size * 0.5, bottom: 0 }}>
              <CritterSprite species={who} size={Math.round(size * 0.7)} say={said.n} />
            </span>
          )}
        </span>
      </span>
    </div>
  );
}
