/** Blue Farm (Tymna the Weaver + Kraum, Ludevic's Opus; cEDH, a friend's deck): a pod-only deck. See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { BlueFarmGame } from './game';
import { runBlueFarmTests } from './tests/bluefarm.test';

export const deck = {
  name: 'bluefarm',
  dir: path.join(ROOT, 'decks', 'bluefarm'),
  defaultList: 'decklist.txt',
  tests: runBlueFarmTests,
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: BlueFarmGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
