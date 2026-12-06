/** Sisay, Weatherlight Captain (cEDH, five colours): fetches legends with Sisay until it has endless mana, then
 *  Mount Doom over and over. See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { SisayGame } from './game';
import { runSisayTests } from './tests/sisay.test';

export const deck = {
  name: 'sisay',
  dir: path.join(ROOT, 'decks', 'sisay'),
  defaultList: 'decklist.txt',
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  podCfg: (players: number) => ({ win_dead: players - 1 }),
  Game: SisayGame,
  compareTurns: [3, 4, 5, 6],
  tests: runSisayTests,
};
