/** Gale + Haunted One, reanimator / Archaeomancer build (cEDH, pod-only). See ./game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';
import { GaleHauntedReanimatorGame } from './game';
import { runHauntedReanimatorTests } from './tests/haunted-reanimator.test';

export const deck = {
  name: 'gale-haunted-reanimator',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'haunted-reanimator'),
  defaultList: 'decklist.txt',
  tests: runHauntedReanimatorTests,
  config: { ...GALE_CONFIG, wait_for_protection_until_turn: 0 },
  settingDescriptions: {
    ...GALE_SETTING_DESCRIPTIONS,
    wait_for_protection_until_turn:
      'AI choice. In a pod a win no counterspell backs waits one turn when one more land would pay for a counterspell in hand, up to this turn (0 = never waits).',
  },
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleHauntedReanimatorGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
