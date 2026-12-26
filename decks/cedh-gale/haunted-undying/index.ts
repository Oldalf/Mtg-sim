/** Gale + Haunted One, undying Spellseeker lines (cEDH, pod-only). See ./game.ts. */
import * as path from 'path';
import { ROOT } from '../../../engine/cards/cards';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';
import { GaleHauntedUndyingGame } from './game';
import { runHauntedUndyingTests } from './tests/haunted-undying.test';

export const deck = {
  name: 'gale-haunted-undying',
  dir: path.join(ROOT, 'decks', 'cedh-gale', 'haunted-undying'),
  defaultList: 'decklist.txt',
  tests: runHauntedUndyingTests,
  // (hold_from: no mana is kept open for answers on our own turn, it goes into winning first)
  config: { ...GALE_CONFIG, hold_from: 99, scholar_loop_first: 0 },
  settingDescriptions: {
    ...GALE_SETTING_DESCRIPTIONS,
    scholar_loop_first:
      'AI choice, for lists/scholar.txt. 1: tutors look for the Scholar of the Ages loop before the Oracle win, and the loop goes first.',
  },
  // a pod: every other player must be dead (Thassa's Oracle wins the game outright)
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: GaleHauntedUndyingGame,
  metrics: [
    ['Win', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
};
