/** Settings for Etali's deck (change one with: npm run sim -- etali --set key=value). */
import { BASE_CONFIG, Config } from '../../engine/game/game-types';

export const CFG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  combat_safety: 10,
  tutor_etali_copiers: 1,
};

export const SETTING_DESCRIPTIONS: Record<string, string> = {
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
  tutor_etali_copiers:
    "1: with Etali out and no loop one piece short, a tutor finds Rionya or Jaxis (the primer's Worldly Tutor line); 0: always a loop piece.",
};
