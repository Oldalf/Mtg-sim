/** Blue Farm's deck: card names and values. The rules of its cards are the engine's (engine/card-rules/). */
import * as C from '../../engine/cards/cards';
import {
  BREACH_LOOP_PIECES,
  ORACLE_COMBO_PIECES,
} from '../../engine/game/oracle-combo-deck';

export const TYMNA = 'Tymna the Weaver';
export const KRAUM = "Kraum, Ludevic's Opus";
/** In a winning line (intuition-piles.ts), or with Underworld Breach for the loop's other pieces (game.ts: intuitionPile). */
export const INTUITION = 'Intuition';
/** Returns Underworld Breach in a winning line (win-line.ts), else held. */
export const SEVINNES_RECLAMATION = "Sevinne's Reclamation";
/** Exiles what would go to our graveyard: never cast while the Breach line is live (candidates.ts). */
export const NECRODOMINANCE = 'Necrodominance';
export const BESEECH_THE_MIRROR = 'Beseech the Mirror';
export const NECROPOTENCE = 'Necropotence';
export const WISHCLAW_TALISMAN = 'Wishclaw Talisman';

/** Tutors, aimed at the closer win line (game.ts: tutorTarget). */
export const TUTORS = [
  'Demonic Tutor',
  'Vampiric Tutor',
  'Imperial Seal',
  'Diabolic Intent',
  'Mystical Tutor',
  'Enlightened Tutor',
  'Gamble',
  'Beseech the Mirror',
  INTUITION,
];

export const JESKAS_WILL = "Jeska's Will";

/** The tutors whose card we can cast the same turn (win-line.ts). */
export const TUTORS_TO_HAND = [
  'Demonic Tutor',
  'Diabolic Intent',
  BESEECH_THE_MIRROR,
  WISHCLAW_TALISMAN,
  'Gamble',
];

/** The tutors that put a card on top of the library at instant speed (upkeep-tutor.ts). */
export const INSTANT_TUTORS_TO_TOP = [
  'Vampiric Tutor',
  'Mystical Tutor',
  'Enlightened Tutor',
];

/** Mana that costs 0 or 1 to put out: a hand kept after Necropotence holds some (combo-cleanup-hand.ts). */
export const FAST_MANA = [
  'Sol Ring',
  'Mana Vault',
  'Lotus Petal',
  'Chrome Mox',
  'Mox Diamond',
  'Mox Opal',
  'Mox Amber',
  'Simian Spirit Guide',
  'Dark Ritual',
  'Cabal Ritual',
  'Rite of Flame',
];

/** The counterspells: the backup of a win attempt. */
export const COUNTERSPELLS = [
  'Force of Will',
  'Fierce Guardianship',
  'Pact of Negation',
  'Force of Negation',
  'Flusterstorm',
  'Mental Misstep',
  'Red Elemental Blast',
  "An Offer You Can't Refuse",
];

/** What a pod win attempt casts first when there is mana for both (candidates.ts), most protection first: a creature
 *  that stops the opponents casting spells on our turn, then Silence. Hexing Squelcher (our spells can't be countered)
 *  is cast as a permanent whenever it can. */
export const PROTECTION_FIRST = [
  'Grand Abolisher',
  'Voice of Victory',
  'Silence',
];

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). */
export const VALUE: Record<string, number> = {
  [TYMNA]: 88,
  [KRAUM]: 86,
  'Sol Ring': 100,
  'Mana Vault': 96,
  'Chrome Mox': 90,
  'Mox Diamond': 90,
  'Mox Opal': 84,
  'Mox Amber': 70,
  'Arcane Signet': 84,
  'Fellwar Stone': 70,
  'Lotus Petal': 60,
  'Rhystic Study': 84,
  'Mystic Remora': 78,
  'Esper Sentinel': 74,
  'Smothering Tithe': 80,
  Necropotence: 76,
  'Birgi, God of Storytelling': 66,
  'Lotho, Corrupt Shirriff': 66,
  'Tataru Taru': 60,
  'The Queen of Dale': 62,
  'Ragavan, Nimble Pilferer': 60,
  'Hexing Squelcher': 72,
  'Samut, Tyrant of Naktamun': 70,
};

/** Cards never cast in a goldfish game: removal, protection and counterspells (the pod uses them as answers). */
export const HOLD = new Set<string>([
  ...COUNTERSPELLS,
  'Deflecting Swat',
  'Snapback',
  'Chain of Vapor',
  'Into the Flood Maw',
  'Final Fortune',
  'Last Chance',
  'Mnemonic Betrayal',
  'Flare of Duplication',
  // copies: nothing to copy in a goldfish game
  'Mockingbird',
  // not modelled for this deck yet (PLAN.md task 10): late-game rituals, protection before a win, recursion, piles
  'Rain of Filth',
  'Silence',
  'Borne Upon a Wind',
  SEVINNES_RECLAMATION,
  'Mnemonic Betrayal',
  // the Breach line: cast only by its loop (engine/game/breach-loop.ts)
  ...BREACH_LOOP_PIECES,
]);

C.registerKnown([
  ...HOLD,
  ...ORACLE_COMBO_PIECES,
  TYMNA,
  KRAUM,
  INTUITION,
  NECRODOMINANCE,
  WISHCLAW_TALISMAN,
]);
