/** Gale + Scion of Halaster, fast reanimator (cEDH, pod-only). See ../shared/game.ts and ./game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';
import { GaleScionReanimatorGame } from './game';
import { runGaleScionReanimatorTests } from './tests/scion-reanimator.test';

export const deck = {
  name: 'gale-scion-reanimator',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'scion-reanimator'),
  defaultList: 'decklist.txt',
  tests: runGaleScionReanimatorTests,
  // (the window at the opponents' end step: Wizards of Thay / Valley Floodcaller give Reanimate flash)
  config: { ...GALE_CONFIG, opponents_end_step: true },
  settingDescriptions: GALE_SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleScionReanimatorGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
