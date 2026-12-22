/** Gale + Scion of Halaster, Griselbrand / Polymorph (cEDH, pod-only). See game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { GRISELBRAND_CONFIG, GRISELBRAND_SETTING_DESCRIPTIONS } from './config';
import { GaleGriselbrandPolymorphGame } from './game';
import { runGaleGriselbrandPolymorphTests } from './tests/griselbrand-polymorph.test';

export const deck = {
  name: 'gale-griselbrand-polymorph',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'griselbrand-polymorph'),
  defaultList: 'decklist.txt',
  tests: runGaleGriselbrandPolymorphTests,
  config: GRISELBRAND_CONFIG,
  settingDescriptions: GRISELBRAND_SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleGriselbrandPolymorphGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
