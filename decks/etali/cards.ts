/** Etali's deck: card names, values and the rituals. Etali, Food Chain and Squee have engine rules
 *  (engine/card-rules/etali-and-food-chain.ts); the rest of the cards' rules are the engine's or generic. */
import * as C from '../../engine/cards/cards';
import {
  ETALI,
  FOOD_CHAIN,
  SQUEE,
} from '../../engine/card-rules/etali-and-food-chain';
import {
  DUALCASTER_MAGE,
  HASTY_CLONE_SPELLS,
} from '../../engine/card-rules/dualcaster-and-clone-spells';
import { JAXIS, RIONYA } from '../../engine/card-rules/hasty-token-copies';
import { BIRGI, HARNFEL } from '../../engine/card-rules/birgi-and-harnfel';

export { BIRGI, ETALI, FOOD_CHAIN, HARNFEL, JAXIS, RIONYA, SQUEE };
/** The cards of the two loops: never discarded or thrown away while another card can go. */
export const LOOP_PIECES = [
  FOOD_CHAIN,
  SQUEE,
  DUALCASTER_MAGE,
  ...HASTY_CLONE_SPELLS,
];
/** The flips that, cast, make a copy of Etali: another enter trigger, which flips again (game.ts tutorTarget). */
export const ETALI_COPY_MAKERS = new Set([
  ...HASTY_CLONE_SPELLS,
  'Cursed Mirror',
  'Phantasmal Image',
  'Clever Impersonator',
  'Flesh Duplicate',
  'Gigantoplasm',
]);
export const IMPERIAL_RECRUITER = 'Imperial Recruiter';
export const HELLKITE_COURSER = 'Hellkite Courser';
export const ELDRITCH_EVOLUTION = 'Eldritch Evolution';
export const GAMBLE = 'Gamble';
export const DESPERATE_RITUAL = 'Desperate Ritual';
export const RITE_OF_FLAME = 'Rite of Flame';
export const GEOSURGE = 'Geosurge';
export const MANAMORPHOSE = 'Manamorphose';
export const JESKAS_WILL = "Jeska's Will";
/** The tutors that find the combo pieces (tutorTarget in game.ts). */
export const TUTORS = [
  'Worldly Tutor',
  GAMBLE,
  IMPERIAL_RECRUITER,
  ELDRITCH_EVOLUTION,
];
export const TINDER_WALL = 'Tinder Wall';
export const OPEN_THE_OMENPATHS = 'Open the Omenpaths';
export const METAMORPHOSIS = 'Metamorphosis';
export const LIONS_EYE_DIAMOND = "Lion's Eye Diamond";
export const WHEEL_OF_FORTUNE = 'Wheel of Fortune';
export const MOX_DIAMOND = 'Mox Diamond';
export const THE_ONE_RING = 'The One Ring';
export const ETERNAL_WITNESS = 'Eternal Witness';

/** The Spirit Guides: exiled from the hand for one mana of their colour (an engine rule), used to cast Etali. */
export const SPIRIT_GUIDE_COLOUR: Record<string, 'R' | 'G'> = {
  'Elvish Spirit Guide': 'G',
  'Simian Spirit Guide': 'R',
};

/** The rituals we pay for when their red mana lets us cast Etali now, and how much they make (the engine's: Pyretic
 *  Ritual, Seething Song, Jeska's Will; the deck's: game.ts). Geosurge's mana is for artifact and creature spells
 *  only: plain red here, as the deck casts it to cast Etali. */
export const RITUAL_MANA: Record<string, number | 'cards in an opponent hand'> =
  {
    [DESPERATE_RITUAL]: 3,
    [RITE_OF_FLAME]: 2,
    [GEOSURGE]: 7,
    'Pyretic Ritual': 3,
    'Seething Song': 5,
    [JESKAS_WILL]: 'cards in an opponent hand',
  };
export const RITUALS = new Set(Object.keys(RITUAL_MANA));

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). */
export const VALUE: Record<string, number> = {
  [FOOD_CHAIN]: 92,
  [SQUEE]: 85,
  [IMPERIAL_RECRUITER]: 70,
  [HELLKITE_COURSER]: 75,
  'Delighted Halfling': 70,
  'Sol Ring': 95,
  'Mana Vault': 94,
  'Grim Monolith': 90,
  'Chrome Mox': 88,
  [MOX_DIAMOND]: 88,
  'Mox Opal': 88,
  'Lotus Petal': 86,
  'Arcane Signet': 84,
  'Fellwar Stone': 80,
  'Talisman of Impulse': 80,
  'Birds of Paradise': 82,
  'Wild Cantor': 78,
  'Tinder Wall': 70,
  [ETERNAL_WITNESS]: 66,
  'The One Ring': 72,
  [JAXIS]: 62,
  [RIONYA]: 70,
  [BIRGI]: 60,
  [HARNFEL]: 60,
  'Dualcaster Mage': 60,
  Fury: 68,
};

/** Cards never cast from the hand loop: removal, protection and counters (the pod uses them as answers), the cards
 *  used only to cast Etali (the Spirit Guides, Lion's Eye Diamond: candidates.ts), and the cards this deck plays for
 *  a combo it does not model yet. */
export const HOLD = new Set([
  'Lightning Bolt',
  'Pyrokinesis',
  "Nature's Claim",
  'Force of Vigor',
  'Pyroblast',
  'Red Elemental Blast',
  'Deflecting Swat',
  'Redirect Lightning',
  'Veil of Summer',
  'Hexing Squelcher',
  'Elvish Spirit Guide',
  'Simian Spirit Guide',
  "Lion's Eye Diamond",
  'Dualcaster Mage',
  'Underworld Breach',
  // (cast only as mana toward Etali: candidates.ts manaStepsInHand)
  METAMORPHOSIS,
  OPEN_THE_OMENPATHS,
]);

// (not the rocks and the held cards: the engine finds a rock by its text only when no deck claims the card)
C.registerKnown([
  IMPERIAL_RECRUITER,
  HELLKITE_COURSER,
  GAMBLE,
  MANAMORPHOSE,
  DESPERATE_RITUAL,
  RITE_OF_FLAME,
  GEOSURGE,
  'Noxious Revival',
]);
