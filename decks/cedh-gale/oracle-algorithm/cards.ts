/** Gale Oracle / Algorithm: the card names and rules known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { SHARED_KNOWN_CARDS } from '../shared/cards';

C.registerKnown([
  ...SHARED_KNOWN_CARDS,
  'Prologue to Phyresis',
  'Expansion Algorithm',
]);
