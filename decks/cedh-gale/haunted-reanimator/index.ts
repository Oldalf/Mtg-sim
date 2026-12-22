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
  config: GALE_CONFIG,
  settingDescriptions: GALE_SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleHauntedReanimatorGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
