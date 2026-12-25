/** Gale + Scion of Halaster, Scepter mill (cEDH, pod-only). See game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { SCEPTER_CONFIG, SCEPTER_SETTING_DESCRIPTIONS } from './config';
import { GaleScepterMillGame } from './game';
import { runGaleScepterMillTests } from './tests/scepter-mill.test';

export const deck = {
  name: 'gale-scepter-mill',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'scepter-mill'),
  defaultList: 'decklist.txt',
  tests: runGaleScepterMillTests,
  config: SCEPTER_CONFIG,
  settingDescriptions: SCEPTER_SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (milled out counts; Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleScepterMillGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
