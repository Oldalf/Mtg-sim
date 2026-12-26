/** Gale Floodcaller mill: the card names of this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import {
  BANISHING_KNACK,
  RETRACTION_HELIX,
} from '../../../engine/card-rules/banishing-knack';
import { MNEMONIC_BETRAYAL } from '../../../engine/card-rules/mnemonic-betrayal';
import { BRAIN_FREEZE } from '../../../engine/game/oracle-combo-deck';
import { BASE_VALUE, SHARED_KNOWN_CARDS } from '../shared/cards';

export const VALLEY_FLOODCALLER = 'Valley Floodcaller';
export const HULLBREAKER_HORROR = 'Hullbreaker Horror';
export const ENTOMB = 'Entomb';

/** Either one gives Valley Floodcaller the ability that returns a permanent. */
export const RETURN_SPELLS = [BANISHING_KNACK, RETRACTION_HELIX];

/** The cards of the Floodcaller loop, in the order a tutor looks for them. */
export const FLOODCALLER_PIECES = [
  VALLEY_FLOODCALLER,
  ...RETURN_SPELLS,
  BRAIN_FREEZE,
];

/** The artifacts a loop returns and casts again for no loss of mana, the one that gains most first. Mox Amber (with
 *  Gale out) and Mox Opal (with three artifacts) make coloured mana; Lotus Petal and Chrome Mox (not imprinted) only
 *  count as spells cast. (Mox Diamond needs a land each time.) */
export const LOOP_ROCKS = [
  'Mox Amber',
  'Mox Opal',
  'Mana Vault',
  'Sol Ring',
  'Grim Monolith',
  'Lotus Petal',
  'Chrome Mox',
];

/** With endless colourless mana these make a blue or black mana each time they are cast, for two mana or none. */
export const COLOURING_ROCKS = [
  'Mox Amber',
  'Mox Opal',
  'Arcane Signet',
  'Talisman of Dominance',
  'Fellwar Stone',
  'Dimir Signet',
];

/** They would throw the pieces in our hand away: held while we have one. */
export const WHEELS = ['Windfall', 'Timetwister'];

/** What this deck wants on the battlefield more than the others do: the rocks come before Gale (60). */
export const FLOODCALLER_VALUE: Record<string, number> = {
  ...BASE_VALUE,
  'Mox Opal': 88,
  'Arcane Signet': 72,
  'Dimir Signet': 72,
  'Fellwar Stone': 72,
  'The One Ring': 82,
};

C.registerKnown([
  ...SHARED_KNOWN_CARDS,
  ...FLOODCALLER_PIECES,
  HULLBREAKER_HORROR,
  MNEMONIC_BETRAYAL,
]);
