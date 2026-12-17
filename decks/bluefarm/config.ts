/** Settings for the Blue Farm deck (change one with: npm run sim -- bluefarm --set key=value). */
import { BASE_CONFIG, Config } from '../../engine/game/game-types';

export const CFG: Config = {
  ...BASE_CONFIG,
  max_turn: 10, // cEDH: games are short
  win_dead: 3,
  combat_safety: 10,
  opponents_end_step: true, // Ad Nauseam at the end of the opponents' turns (the primer's turbo line)
  our_end_step: true, // the end-step win after Necropotence: Borne Upon a Wind, Thassa's Oracle and an exiler
};

export const SETTING_DESCRIPTIONS: Record<string, string> = {
  win_dead:
    'Win when this many opponents are at 0 life (3 = all of them). A pod always needs every other player dead.',
  opponents_end_step:
    "AI choice. On: Ad Nauseam that can't be cast in the main phase with 2 mana to spare is held for the end of the opponents' turns (only its own cost needed there: we untap right after), unless a win can be paid for this turn.",
  our_end_step:
    'AI choice. On: in our own end step, after Necropotence brings its cards, Borne Upon a Wind and a win line are cast when they can be paid for (Necropotence then pays down to 10 life). Off: no window in our end step.',
};
