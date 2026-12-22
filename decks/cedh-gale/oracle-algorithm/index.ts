/** Gale + Scion of Halaster, Oracle / Algorithm (cEDH, pod-only). See ../shared/game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';
import { GaleOracleAlgorithmGame } from './game';
import { runGaleOracleAlgorithmTests } from './tests/oracle-algorithm.test';

export const deck = {
  name: 'gale-oracle-algorithm',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'oracle-algorithm'),
  defaultList: 'decklist.txt',
  tests: runGaleOracleAlgorithmTests,
  config: GALE_CONFIG,
  settingDescriptions: GALE_SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleOracleAlgorithmGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
