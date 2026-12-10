'use client';

import { useState } from 'react';
import { CritterSprite, type SpeciesKey } from '@/components/characters/CritterSprite';

const WHO: SpeciesKey[] = ['rabbit', 'peacock', 'frog', 'butterfly'];

export default function TalkingCritters() {
  const [hops, setHops] = useState<Record<string, number>>({});
  return (
    <main className="min-h-screen p-4" style={{ background: 'linear-gradient(180deg, #0B1238, #1C2E6B 60%, #24557A)' }}>
      <h1 className="text-center text-white font-extrabold text-2xl mb-4">Tap a friend to hear it talk</h1>
      <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
        {WHO.map(w => (
          <div key={w} data-critter={w} className="flex flex-col items-center justify-end rounded-3xl p-3" style={{ background: 'rgba(255,255,255,0.08)', minHeight: 180 }}
            onClick={() => setHops(h => ({ ...h, [w]: (h[w] ?? 0) + 1 }))}>
            <span className={`inline-block ${hops[w] ? (hops[w] % 2 ? 'talk-hop' : 'talk-hop2') : ''}`}>
              <CritterSprite species={w} size={130} />
            </span>
            <span className="text-white font-bold mt-1 capitalize">{w}</span>
          </div>
        ))}
      </div>
    </main>
  );
}
