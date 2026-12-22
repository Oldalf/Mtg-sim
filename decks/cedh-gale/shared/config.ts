/** Settings the five cEDH Gale decks share (change one with: npm run sim -- <deck> --set key=value). */
import { BASE_CONFIG, Config } from '../../../engine/game/game-types';

export const GALE_CONFIG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  combat_safety: 10,
  gale_earliest_turn: 3,
  go_unprotected_turn: 4,
};

export const GALE_SETTING_DESCRIPTIONS: Record<string, string> = {
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
  gale_earliest_turn:
    'AI choice. Gale and the background are not cast before this turn unless a free counterspell is in hand (the primers: often not early).',
  go_unprotected_turn:
    'AI choice. In a pod the win is held until a counterspell can be cast for it, but from this turn it goes without one.',
};
