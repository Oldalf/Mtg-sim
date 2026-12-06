/** Settings for the Sisay goldfish simulation (change one with: npm run sim -- sisay --set key=value). */
import { BASE_CONFIG, Config } from '../../engine/game/game-types';

export const CFG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  combat_safety: 10,
  opponents_end_step: true, // Sisay is activated at the end of the opponents' turns
  fetch_order: 1, // fetch-order.ts
  hold_wubrg: 0, // never: 15 points better by turn 6 than 1 (C2f, 500 games)
};

/** What Sisay's settings mean (the app's tooltips); the shared ones are in engine/run/setting-descriptions.ts. */
export const SETTING_DESCRIPTIONS: Record<string, string> = {
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
  fetch_order:
    "What Sisay fetches first: 1 the primer's order (Selvala, Esika, Kinnan, then Derevi and Emiel, then Ioreth), 2 the Ioreth line before Kinnan and Derevi.",
  hold_wubrg:
    "When to keep Sisay's WUBRG untapped on our turn for the end step: 0 never (search whenever we can pay), 1 unless a fetched creature taps at once (Samut, Tyvar, Shang-Chi), 2 unless what she would fetch helps this turn (a land, an artifact, Kinnan, or a creature that taps at once).",
};
