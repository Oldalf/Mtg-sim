/** Settings for the Sisay goldfish simulation (change one with: npm run sim -- sisay --set key=value). */
import { BASE_CONFIG, Config } from '../../engine/game/game-types';

export const CFG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  tries_each_land: true, // engine/game/land-for-this-turn.ts
  combat_safety: 10,
  blockers_per_opponent: 1, // each opponent blocks one attacker sent at it (Pontus, 2026-12-07)
  opponents_end_step: true, // Sisay is activated at the end of the opponents' turns
  fetch_order: 1, // fetch-order.ts
  busy_opponents: 2, // cEDH opponents cast: Lotho about 2 Treasures, The Queen of Dale 2-3 recruits a cycle (Pontus, 2026-12-07)
  hold_wubrg: 0, // never: 15 points better by turn 6 than 1 (C2f, 500 games)
};

/** What Sisay's settings mean (the app's tooltips); the shared ones are in engine/run/setting-descriptions.ts. */
export const SETTING_DESCRIPTIONS: Record<string, string> = {
  blockers_per_opponent:
    'How many of the ground attackers sent at it each goldfish opponent blocks (the biggest); an attacker deals its damage to its own opponent only.',
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
  fetch_order:
    "What Sisay fetches first: 1 the primer's order (Selvala, Esika, Kinnan, then Derevi and Emiel, then Ioreth), 2 the Ioreth line before Kinnan and Derevi.",
  hold_wubrg:
    "When to keep Sisay's WUBRG untapped on our turn for the end step: 0 never (search whenever we can pay), 1 unless a fetched creature taps at once (Samut, Tyvar, Shang-Chi), 2 unless what she would fetch helps this turn (a land, an artifact, Kinnan, or a creature that taps at once).",
};
