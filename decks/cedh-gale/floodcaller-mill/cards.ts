/** Gale Floodcaller mill: the card names of this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { MNEMONIC_BETRAYAL } from '../../../engine/card-rules/mnemonic-betrayal';
import { BASE_VALUE, SHARED_KNOWN_CARDS } from '../shared/cards';
import {
  FLOODCALLER_PIECES,
  HULLBREAKER_HORROR,
} from '../shared/mill-loops/cards';

export * from '../shared/mill-loops/cards';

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
