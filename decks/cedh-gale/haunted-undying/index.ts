/** Gale + Haunted One, undying Spellseeker lines (cEDH, pod-only). See ./game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';
import { GaleHauntedUndyingGame } from './game';
import { runHauntedUndyingTests } from './tests/haunted-undying.test';

export const deck = {
  name: 'gale-haunted-undying',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'haunted-undying'),
  defaultList: 'decklist.txt',
  tests: runHauntedUndyingTests,
  config: GALE_CONFIG,
  settingDescriptions: GALE_SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleHauntedUndyingGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
