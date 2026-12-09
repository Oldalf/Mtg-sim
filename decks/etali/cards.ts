/** Etali's deck: card names, values and the rituals. Etali, Food Chain and Squee have engine rules
 *  (engine/card-rules/etali-and-food-chain.ts); the rest of the cards' rules are the engine's or generic. */
import * as C from '../../engine/cards/cards';
import {
  ETALI,
  FOOD_CHAIN,
  SQUEE,
} from '../../engine/card-rules/etali-and-food-chain';

export { ETALI, FOOD_CHAIN, SQUEE };
export const IMPERIAL_RECRUITER = 'Imperial Recruiter';
export const HELLKITE_COURSER = 'Hellkite Courser';
export const ELDRITCH_EVOLUTION = 'Eldritch Evolution';
export const GAMBLE = 'Gamble';
export const DESPERATE_RITUAL = 'Desperate Ritual';
export const RITE_OF_FLAME = 'Rite of Flame';
export const GEOSURGE = 'Geosurge';
export const MANAMORPHOSE = 'Manamorphose';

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
    "Jeska's Will": 'cards in an opponent hand',
  };
export const RITUALS = new Set(Object.keys(RITUAL_MANA));

/** Cards whose {R/G} (or {G/P}) pip the engine reads as a blue-or-black hybrid: this deck pays it with red or green. */
export const RED_OR_GREEN_HYBRID = new Set([
  'Wild Cantor',
  MANAMORPHOSE,
  'Noxious Revival',
]);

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
  'Mox Diamond': 88,
  'Mox Opal': 88,
  'Lotus Petal': 86,
  'Arcane Signet': 84,
  'Fellwar Stone': 80,
  'Talisman of Impulse': 80,
  'Birds of Paradise': 82,
  'Wild Cantor': 78,
  'Tinder Wall': 70,
  'Eternal Witness': 66,
  'The One Ring': 72,
  'Jaxis, the Troublemaker': 62,
  'Dualcaster Mage': 60,
  Fury: 68,
};

/** Cards never cast in a goldfish game: removal, protection and counters (the pod uses them as answers), and the
 *  cards this deck only plays for their cost or a combo it does not model. */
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
  'Underworld Breach',
  'Metamorphosis',
  'Open the Omenpaths',
  'Strike It Rich',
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
  ...RED_OR_GREEN_HYBRID,
]);
