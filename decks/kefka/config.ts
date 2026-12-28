/** Settings for Kefka's deck (change one with: npm run sim -- kefka --set key=value). */
import { BASE_CONFIG, Config } from '../../engine/game/game-types';

export const CFG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  combat_safety: 10,
  opponents_end_step: true, // Gifts Ungiven at the end of the opponents' turns
};

export const SETTING_DESCRIPTIONS: Record<string, string> = {
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
  opponents_end_step:
    "AI choice. On: Gifts Ungiven is cast at the end of the opponents' turns, with the mana kept for it, when it wins on our next turn however the opponent splits the pile.",
};
