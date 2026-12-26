/** Gale + Scion of Halaster, Oracle and the Scholar loop: the cards known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { MNEMONIC_BETRAYAL } from '../../../engine/card-rules/mnemonic-betrayal';
import { BORNE_UPON_A_WIND } from '../../../engine/game/instant-speed';
import { BRAIN_FREEZE } from '../../../engine/game/oracle-combo-deck';
import { SHARED_KNOWN_CARDS } from '../shared/cards';
import {
  HULLBREAKER_HORROR,
  VALLEY_FLOODCALLER,
} from '../shared/mill-loops/cards';

export const HAUNTED_ONE = 'Haunted One';
export const GRISELBRAND = 'Griselbrand';
export const PHYREXIAN_ALTAR = 'Phyrexian Altar';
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
export const RAIN_OF_FILTH = 'Rain of Filth';
/** Discarded for their wizardcycling: they find Oracle or Spellseeker. */
export const WIZARDCYCLING_CARDS = [STEP_THROUGH, 'Vedalken Aethermage'];
export const LIM_DULS_VAULT = "Lim-Dûl's Vault";
export const TIMETWISTER = 'Timetwister';

/** The cards of the Scholar of the Ages loop, cast by scholar-loop.ts only. */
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
  ...WIZARDCYCLING_CARDS,
  RAIN_OF_FILTH,
  LIM_DULS_VAULT,
  TIMETWISTER,
  ...SCHOLAR_LOOP_CARDS,
  PHYREXIAN_ALTAR,
  GRISELBRAND,
  VALLEY_FLOODCALLER,
  HULLBREAKER_HORROR,
  BRAIN_FREEZE,
  MNEMONIC_BETRAYAL,
  BORNE_UPON_A_WIND,
]);
