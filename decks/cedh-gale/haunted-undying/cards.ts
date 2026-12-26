/** Gale + Haunted One, undying Spellseeker lines: the cards known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { SHARED_KNOWN_CARDS } from '../shared/cards';

export const HAUNTED_ONE = 'Haunted One';
export const SPRINGLEAF_DRUM = 'Springleaf Drum';
export const BESEECH_THE_MIRROR = 'Beseech the Mirror';
export const WISHCLAW_TALISMAN = 'Wishclaw Talisman';
export const MUDDLE_THE_MIXTURE = 'Muddle the Mixture';
/** Discarded with transmute to find a card of the same mana value. */
export const TRANSMUTE_CARDS = [
  MUDDLE_THE_MIXTURE,
  'Shred Memory',
  'Dizzy Spell',
];
export const STEP_THROUGH = 'Step Through';
export const LIM_DULS_VAULT = "Lim-Dûl's Vault";
export const TIMETWISTER = 'Timetwister';

/** The Scholar variant's own cards (lists/scholar.txt), cast by scholar-loop.ts only. */
export const SCHOLAR_LOOP_CARDS = [
  'Scholar of the Ages',
  'Persist',
  'Sacrifice',
  'Torment of Hailfire',
];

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
  ...TRANSMUTE_CARDS,
  STEP_THROUGH,
  LIM_DULS_VAULT,
  TIMETWISTER,
  ...SCHOLAR_LOOP_CARDS,
]);
