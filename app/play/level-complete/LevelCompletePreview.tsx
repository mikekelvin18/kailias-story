'use client';

import { GameFinish, GOLD, PlayButton, SoftButton, GoArrow } from '@/components/games/GameFrame';
import { usePlayPet } from '@/components/games/playPet';

// The same party every game shows at the end of a level (Word Wizard's
// colors and words), with the child's own friend.
export default function LevelCompletePreview() {
  const pet = usePlayPet();
  return (
    <GameFinish
      title="Level 16 complete!"
      theme={{ bg: 'linear-gradient(135deg, #1e3a8a, #2563eb)', accent: '#60A5FA', accent2: '#2563EB' }}
      pet={pet}
      message={<>Ranger reader! Every signpost is glowing again.</>}
      earned={44}
      actions={<>
        <PlayButton theme={GOLD} onClick={() => window.location.reload()}>Play again <GoArrow /></PlayButton>
        <SoftButton href="/play">Back to the map</SoftButton>
      </>}
    />
  );
}
