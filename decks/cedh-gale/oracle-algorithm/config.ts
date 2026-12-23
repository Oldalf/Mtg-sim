/** Settings of the Oracle deck: the shared ones, and its own two. */
import { Config } from '../../../engine/game/game-types';
import { GALE_CONFIG, GALE_SETTING_DESCRIPTIONS } from '../shared/config';

export const ORACLE_CONFIG: Config = {
  ...GALE_CONFIG,
  opponents_end_step: true,
  necropotence_life_kept: 12,
};

export const ORACLE_SETTING_DESCRIPTIONS: Record<string, string> = {
  ...GALE_SETTING_DESCRIPTIONS,
  opponents_end_step:
    "AI choice. On: Vampiric Tutor, Mystical Tutor and Lim-Dûl's Vault wait for the end step before our turn.",
  necropotence_life_kept:
    'AI choice. While a piece of the win is missing Necropotence pays all our life above this (the cleanup keeps the best seven cards).',
};
