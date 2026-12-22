/** Gale Scion Reanimator: the card names and rules known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { SHARED_KNOWN_CARDS } from '../shared/cards';

export const GRISELBRAND = 'Griselbrand';
export const ARCHON_OF_CRUELTY = 'Archon of Cruelty';
export const EXHUME = 'Exhume';
export const PERSIST = 'Persist';

/** Cards that put a creature card from the library into the graveyard (cast while Griselbrand is not there). */
export const GRAVEYARD_FILLERS = ['Entomb', 'Buried Alive', 'Final Parting'];
/** Cards that bin Griselbrand from the hand or library at random: cast when nothing better is there. */
export const LOOTING_FILLERS = ['Careful Study'];
/** The reanimation spells that put Griselbrand back, the Auras included. Exhume gives every opponent a creature. */
export const REANIMATION_SPELL_NAMES = [
  'Reanimate',
  'Animate Dead',
  'Necromancy',
  'Dread Return',
  'Dance of the Dead',
  'Shallow Grave',
  EXHUME,
  PERSIST,
];

/** Tutors that can take Thassa's Oracle (Mystical Tutor and Muddle the Mixture only find instants and sorceries). */
export const TUTORS_FOR_ANY_CARD = [
  'Demonic Tutor',
  'Vampiric Tutor',
  'Imperial Seal',
];

/** The reanimation spells to tutor for, best first (the others are drawn). */
export const PREFERRED_REANIMATION_SPELLS = [
  'Reanimate',
  'Animate Dead',
  'Necromancy',
];

C.registerKnown([...SHARED_KNOWN_CARDS]);
