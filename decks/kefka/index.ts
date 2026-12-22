/** Kefka, Court Mage (cEDH, a friend's deck): a pod-only deck. Thassa's Oracle with Demonic Consultation or
 *  Tainted Pact wins. See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { KefkaGame } from './game';
import { runKefkaTests } from './tests/kefka.test';

export const deck = {
  name: 'kefka',
  dir: path.join(ROOT, 'decks', 'kefka'),
  defaultList: 'decklist.txt',
  tests: runKefkaTests,
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: KefkaGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
