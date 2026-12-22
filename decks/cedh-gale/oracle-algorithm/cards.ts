/** Gale Oracle / Algorithm: the card names and rules known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { SHARED_KNOWN_CARDS } from '../shared/cards';

export const PROLOGUE_TO_PHYRESIS = 'Prologue to Phyresis';
export const EXPANSION_ALGORITHM = 'Expansion Algorithm';
export const SNAPCASTER_MAGE = 'Snapcaster Mage';
export const CAVERN_OF_SOULS = 'Cavern of Souls';
/** Oracle, Laboratory Maniac, Snapcaster Mage and Gale are all Wizards: Cavern of Souls names this. */
export const CAVERN_CREATURE_TYPE = 'Wizard';

C.registerKnown([
  ...SHARED_KNOWN_CARDS,
  PROLOGUE_TO_PHYRESIS,
  EXPANSION_ALGORITHM,
]);
