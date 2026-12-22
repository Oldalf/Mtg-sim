/** Gale + Haunted One: the card names and rules known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { SHARED_KNOWN_CARDS } from '../shared/cards';
import { HAUNTED_ONE_KNOWN_CARDS } from './card-names';

C.registerKnown([...SHARED_KNOWN_CARDS, ...HAUNTED_ONE_KNOWN_CARDS]);
