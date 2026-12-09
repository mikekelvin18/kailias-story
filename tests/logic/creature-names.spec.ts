import { test, expect } from '@playwright/test';
import { CREATURE_NAME } from '../../lib/creatureChallenges';
import { EMOJI_SPECIES } from '../../components/characters/CritterSprite';

// Round 10 QA: "The peacock joins the journey!" after meeting someone else.
// Every animal a riddle can use must be drawn as the animal its name says,
// or the picture and the words disagree.
test('every riddle animal is drawn as the animal it is called', () => {
  for (const [emoji, name] of Object.entries(CREATURE_NAME)) {
    expect(EMOJI_SPECIES[emoji], `${emoji} is called "${name}"`).toBe(name);
  }
  for (const emoji of Object.keys(EMOJI_SPECIES)) expect(CREATURE_NAME[emoji], `${emoji} has a name`).toBeTruthy();
});
