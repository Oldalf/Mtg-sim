/** Gale Scepter mill: the card names of this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import {
  DRAMATIC_REVERSAL,
  ISOCHRON_SCEPTER,
} from '../../../engine/card-rules/isochron-scepter';
import { MNEMONIC_BETRAYAL } from '../../../engine/card-rules/mnemonic-betrayal';
import { BRAIN_FREEZE } from '../../../engine/game/oracle-combo-deck';
import { BASE_VALUE, SHARED_KNOWN_CARDS } from '../shared/cards';

/** The cards of the loop, in the order a tutor looks for them. */
export const SCEPTER_PIECES = [
  ISOCHRON_SCEPTER,
  DRAMATIC_REVERSAL,
  BRAIN_FREEZE,
];

/** They would throw the pieces in our hand away: held while we have one. */
export const WHEELS = ['Windfall', 'Timetwister'];

/** What this deck wants on the battlefield more than the others do: every rock is mana for the loop, so they come
 *  before Gale (60). */
export const SCEPTER_VALUE: Record<string, number> = {
  ...BASE_VALUE,
  'Mox Opal': 88,
  'Arcane Signet': 72,
  'Dimir Signet': 72,
  'Fellwar Stone': 72,
  'Mind Stone': 68,
  'Thought Vessel': 68,
  'The One Ring': 82,
};

C.registerKnown([...SHARED_KNOWN_CARDS, ...SCEPTER_PIECES, MNEMONIC_BETRAYAL]);
