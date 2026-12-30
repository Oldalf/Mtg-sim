/** Settings for Witherbloom's deck (change one with: npm run sim -- witherbloom --set key=value). */
import { BASE_CONFIG, Config } from '../../engine/game/game-types';

export const CFG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  tries_each_land: true, // a mana creature on turn 1 (engine/game/land-for-this-turn.ts)
  opponents_end_step: true, // Sprout Swarm's endless Saprolings (saproling-line.ts)
};

export const SETTING_DESCRIPTIONS: Record<string, string> = {
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
};
