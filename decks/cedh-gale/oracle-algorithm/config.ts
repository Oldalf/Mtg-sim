/** Settings of the Oracle deck: the shared ones, and its own two. */
import { Config } from '../../../engine/game/game-types';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';

export const ORACLE_CONFIG: Config = {
  ...GALE_CONFIG,
  opponents_end_step: true,
  necropotence_life_kept: 12,
  gale_with_counter_turn: 1,
  scion_earliest_turn: 1,
  gale_waits_for_the_win: true,
};

export const ORACLE_SETTING_DESCRIPTIONS: Record<string, string> = {
  ...GALE_SETTING_DESCRIPTIONS,
  opponents_end_step:
    "AI choice. On: Vampiric Tutor, Mystical Tutor and Lim-Dûl's Vault wait for the end step before our turn.",
  necropotence_life_kept:
    'AI choice. While a piece of the win is missing Necropotence pays all our life above this (the cleanup keeps the best seven cards).',
  gale_with_counter_turn:
    'AI choice. The first turn Gale may be cast early with a counterspell held for him.',
  scion_earliest_turn: 'AI choice. The first turn Scion of Halaster is cast.',
  gale_waits_for_the_win:
    'AI choice. On: with both pieces in hand but not their mana, Gale and Scion are not cast.',
};
