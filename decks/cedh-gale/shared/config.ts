/** Settings the cEDH Gale decks share (change one with: npm run sim -- <deck> --set key=value). */
import { BASE_CONFIG, Config } from '../../../engine/game/game-types';

export const GALE_CONFIG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  combat_safety: 10,
  gale_earliest_turn: 3,
  go_unprotected_turn: 2,
  line_search_positions: 3000,
  line_look_ahead_positions: 400,
};

export const GALE_SETTING_DESCRIPTIONS: Record<string, string> = {
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
  gale_earliest_turn:
    'AI choice. Gale and the background are not cast before this turn unless a free counterspell is in hand (the primers: often not early).',
  go_unprotected_turn:
    'AI choice. In a pod the win is held until a counterspell can be cast for it, but from this turn it goes without one.',
  hold_from:
    'AI choice. In a pod, from this round on we keep mana open on our own turn for the cheapest instant-speed answer in hand (99 = never).',
  line_search_positions:
    'AI choice. How many positions the search for a winning line this turn may try (0 = no search).',
  line_look_ahead_positions:
    'AI choice. The same limit when it looks ahead: which card a tutor takes, which land to play, and whether a position wins next turn (0 = no looking ahead).',
};
