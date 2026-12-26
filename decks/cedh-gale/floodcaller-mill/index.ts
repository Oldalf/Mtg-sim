/** Gale + Scion of Halaster, Floodcaller mill (cEDH, pod-only). See game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { FLOODCALLER_CONFIG, FLOODCALLER_SETTING_DESCRIPTIONS } from './config';
import { GaleFloodcallerMillGame } from './game';
import { runGaleFloodcallerMillTests } from './tests/floodcaller-mill.test';

export const deck = {
  name: 'gale-floodcaller-mill',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'floodcaller-mill'),
  defaultList: 'decklist.txt',
  tests: runGaleFloodcallerMillTests,
  config: FLOODCALLER_CONFIG,
  settingDescriptions: FLOODCALLER_SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (milled out counts; Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleFloodcallerMillGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
