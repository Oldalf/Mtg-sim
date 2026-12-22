/** Gale Griselbrand / Polymorph: the card names, values and rules known to this deck (the shared ones: ../shared/cards.ts). */
import * as C from '../../../engine/cards/cards';
import { BASE_HOLD, BASE_VALUE, SHARED_KNOWN_CARDS } from '../shared/cards';

export const GRISELBRAND = 'Griselbrand';
export const POLYMORPH = 'Polymorph';
export const SHOW_AND_TELL = 'Show and Tell';
export const PROTEUS_STAFF = 'Proteus Staff';
export const ENTOMB = 'Entomb';
export const REANIMATE = 'Reanimate';
export const ANIMATE_DEAD = 'Animate Dead';
export const NECROMANCY = 'Necromancy';
export const WIZARDS_OF_THAY = 'Wizards of Thay';
export const VALLEY_FLOODCALLER = 'Valley Floodcaller';

/** The spells that bring a creature card of our graveyard back, the cheapest in mana first. */
export const REANIMATION_SPELLS_OF_DECK = [REANIMATE, ANIMATE_DEAD, NECROMANCY];

/** Cast only by the Griselbrand lines (lines.ts), never on their own. */
export const LINE_CARDS = [
  POLYMORPH,
  SHOW_AND_TELL,
  ENTOMB,
  GRISELBRAND,
  'Saw in Half',
  'Culling the Weak',
  ...REANIMATION_SPELLS_OF_DECK,
  // (it would discard the hand, counterspells and all)
  "Lion's Eye Diamond",
];

export const HOLD = new Set<string>([...BASE_HOLD, ...LINE_CARDS]);

export const VALUE: Record<string, number> = {
  ...BASE_VALUE,
  Bitterblossom: 70,
  [WIZARDS_OF_THAY]: 62,
  [VALLEY_FLOODCALLER]: 62,
  'Baral, Chief of Compliance': 55,
  [PROTEUS_STAFF]: 45,
};

C.registerKnown([
  ...SHARED_KNOWN_CARDS,
  ...LINE_CARDS,
  PROTEUS_STAFF,
  WIZARDS_OF_THAY,
  VALLEY_FLOODCALLER,
]);
