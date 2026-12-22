/** Gale + Scion of Halaster, Doomsday / mill (cEDH, pod-only). See game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';
import { GaleDoomsdayMillGame } from './game';
import { runGaleDoomsdayMillTests } from './tests/doomsday-mill.test';

export const deck = {
  name: 'gale-doomsday-mill',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'doomsday-mill'),
  defaultList: 'decklist.txt',
  tests: runGaleDoomsdayMillTests,
  config: { ...GALE_CONFIG, opponents_end_step: true },
  settingDescriptions: GALE_SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleDoomsdayMillGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
