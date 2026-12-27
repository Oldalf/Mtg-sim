/** Gale + Haunted One: Oracle, Spellseeker, the Hullbreaker mill, Griselbrand and flash enablers (cEDH, pod-only). See ./game.ts. */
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
  config: {
    ...GALE_CONFIG,
    hold_from: 99,
    scholar_loop_first: 0,
    opponents_end_step: true,
    our_end_step: true,
    wins_on_opponents_turns: true,
    betrayal_least_cards: 4,
    griselbrand_life_kept: 15,
  },
  settingDescriptions: {
    ...GALE_SETTING_DESCRIPTIONS,
    opponents_end_step:
      'AI choice. In the end step before our turn, Valley Floodcaller or Borne Upon a Wind with the mana left over (flash.ts).',
    our_end_step:
      "AI choice. A win in our own end step, with Necropotence's cards and a flash enabler (flash.ts).",
    betrayal_least_cards:
      "AI choice. Gale recasts Mnemonic Betrayal when the opponents' graveyards hold at least this many spells we could cast (99 = never).",
    griselbrand_life_kept:
      'AI choice. In our own main phase Griselbrand draws only while this much life stays (in the end step before our turn he may go down to 1).',
    scholar_loop_first:
      'AI choice. 1: tutors look for the Scholar of the Ages loop before the Oracle win, and the loop goes first.',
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
