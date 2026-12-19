/** Settings for Etali's deck (change one with: npm run sim -- etali --set key=value). */
import { BASE_CONFIG, Config } from '../../engine/game/game-types';

export const CFG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  combat_safety: 10,
  tutor_etali_copiers: 1,
  birgi_face: 2,
  keep_clone_for_dualcaster: 1,
  primer_mulligan: 0, // tested 2026-12-19: worse in goldfish and pod (PLAN.md)
};

export const SETTING_DESCRIPTIONS: Record<string, string> = {
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
  tutor_etali_copiers:
    "1: with Etali out and no loop one piece short, a tutor finds Rionya or Jaxis (the primer's Worldly Tutor line); 0: always a loop piece.",
  birgi_face:
    'Which face of Birgi // Harnfel the deck casts: 0 Birgi ({R} for each spell we cast), 1 Harnfel (discard a card: exile the top two, play them this turn), 2 Harnfel when we can pay for it, else Birgi.',
  keep_clone_for_dualcaster:
    '1: the last clone spell in hand is not cast on Etali while Dualcaster Mage is still in the library (it waits for the loop); 0: every clone spell may copy Etali.',
  primer_mulligan:
    "1: keep a hand only if its line casts Etali soon enough (mulligan.ts SLOWEST_LINE_KEPT, the primer's mulligan); 0: the hand's mana on turn 2 (mulligan.ts MULLIGAN).",
};
