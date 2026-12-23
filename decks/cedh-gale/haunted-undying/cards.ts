/** Gale + Haunted One, undying Spellseeker lines: the cards known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { SHARED_KNOWN_CARDS } from '../shared/cards';

export const HAUNTED_ONE = 'Haunted One';
export const SPRINGLEAF_DRUM = 'Springleaf Drum';

C.registerKnown([...SHARED_KNOWN_CARDS, HAUNTED_ONE, SPRINGLEAF_DRUM]);
