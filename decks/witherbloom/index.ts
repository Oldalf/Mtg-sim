/** Witherbloom, the Balancer (Pontus's cEDH deck, Golgari): creatures, then the Corpse Dance and Soultrader loops.
 *  See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { WitherbloomGame } from './game';
import { runWitherbloomTests } from './tests/witherbloom.test';

export const deck = {
  name: 'witherbloom',
  dir: path.join(ROOT, 'decks', 'witherbloom'),
  defaultList: 'decklist.txt',
  tests: runWitherbloomTests,
  regress: { lists: ['decklist.txt'] },
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead
  podCfg: (players: number) => ({ win_dead: players - 1 }),
  Game: WitherbloomGame,
  metrics: [
    ['Win (all 3 dead)', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [5, 6, 8, 10],
};
