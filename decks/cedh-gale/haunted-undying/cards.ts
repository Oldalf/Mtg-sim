/** Gale + Haunted One, undying Spellseeker lines: the cards known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { SHARED_KNOWN_CARDS } from '../shared/cards';

export const HAUNTED_ONE = 'Haunted One';
export const SPRINGLEAF_DRUM = 'Springleaf Drum';
export const BESEECH_THE_MIRROR = 'Beseech the Mirror';
export const WISHCLAW_TALISMAN = 'Wishclaw Talisman';
export const MUDDLE_THE_MIXTURE = 'Muddle the Mixture';
export const LIM_DULS_VAULT = "Lim-Dûl's Vault";
export const TIMETWISTER = 'Timetwister';
export const VEXING_BAUBLE = 'Vexing Bauble';
export const DEFENSE_GRID = 'Defense Grid';
/** Cast before a win: they stop the opponents' free counterspells. */
export const PROTECTION_ARTIFACTS = [VEXING_BAUBLE, DEFENSE_GRID];

/** Permanents that tap an untapped creature of ours for a mana of any colour. */
export const CREATURE_TAPPERS = [
  SPRINGLEAF_DRUM,
  'Holdout Settlement',
  "Survivors' Encampment",
];

C.registerKnown([
  ...SHARED_KNOWN_CARDS,
  HAUNTED_ONE,
  SPRINGLEAF_DRUM,
  BESEECH_THE_MIRROR,
  WISHCLAW_TALISMAN,
  MUDDLE_THE_MIXTURE,
  LIM_DULS_VAULT,
  TIMETWISTER,
  ...PROTECTION_ARTIFACTS,
]);
