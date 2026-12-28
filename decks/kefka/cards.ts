/** Kefka's deck: card names and values. The rules of its cards are the engine's (engine/card-rules/). */
import * as C from '../../engine/cards/cards';

export const KEFKA = 'Kefka, Court Mage';
export const THE_ONE_RING = 'The One Ring';
export const GIFTS_UNGIVEN = 'Gifts Ungiven';
export const WISHCLAW_TALISMAN = 'Wishclaw Talisman';
export {
  BRAIN_FREEZE,
  BREACH_LOOP_PIECES,
  DEMONIC_CONSULTATION,
  LIBRARY_EXILERS,
  LIONS_EYE_DIAMOND,
  REANIMATE,
  TAINTED_PACT,
  THASSAS_ORACLE,
  ORACLE_COMBO_PIECES as COMBO_PIECES,
} from '../../engine/game/oracle-combo-deck';
import {
  BREACH_LOOP_PIECES,
  ORACLE_COMBO_PIECES as COMBO_PIECES,
} from '../../engine/game/oracle-combo-deck';

/** Tutors, aimed at the missing piece of the combo (game.ts: tutorTarget). */
export const TUTORS = [
  'Demonic Tutor',
  'Vampiric Tutor',
  'Imperial Seal',
  'Diabolic Intent',
  GIFTS_UNGIVEN,
  "Lim-Dûl's Vault",
  'Mystical Tutor',
  'Gamble',
  'Beseech the Mirror',
];

/** The tutors whose card we can cast the same turn (engine/game/win-line.ts). */
export const TUTORS_TO_HAND = [
  'Demonic Tutor',
  'Diabolic Intent',
  'Beseech the Mirror',
  WISHCLAW_TALISMAN,
  'Gamble',
];

/** Mana that costs 0 or 1 to put out: a hand kept after Necropotence holds some (combo-cleanup-hand.ts). */
export const FAST_MANA = [
  'Sol Ring',
  'Mana Vault',
  'Lotus Petal',
  'Chrome Mox',
  'Mox Diamond',
  'Mox Opal',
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
  'Mindbreak Trap',
  'Flusterstorm',
  'Miscast',
  'Swan Song',
];

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). */
export const VALUE: Record<string, number> = {
  [KEFKA]: 95,
  'Sol Ring': 100,
  'Mana Vault': 96,
  'Chrome Mox': 90,
  'Mox Diamond': 90,
  'Mox Opal': 86,
  'Arcane Signet': 84,
  'Fellwar Stone': 70,
  'Talisman of Creativity': 74,
  'Talisman of Dominance': 74,
  'Grim Monolith': 80,
  'Lotus Petal': 60,
  'Harmonic Prodigy': 80,
  'Rhystic Study': 82,
  'Mystic Remora': 78,
  Necropotence: 76,
  'Faerie Mastermind': 70,
  'The One Ring': 84,
  'Vivi Ornitier': 80,
  'Storm-Kiln Artist': 74,
  'Samut, Tyrant of Naktamun': 72,
  'Professional Face-Breaker': 66,
  'Ragavan, Nimble Pilferer': 62,
  'Displacer Kitten': 60,
};

/** Cards never cast in a goldfish game: removal, protection and counterspells (the pod uses them as answers). */
export const HOLD = new Set<string>([
  ...COUNTERSPELLS,
  'Pyroblast',
  'Red Elemental Blast',
  'Toxic Deluge',
  'Snap',
  'Chain of Vapor',
  "An Offer You Can't Refuse",
  'Sink into Stupor',
  'Redirect Lightning',
  'Hexing Squelcher',
  'Orcish Bowmasters',
  'Final Fortune',
  // copies: Mockingbird only copies Thassa's Oracle (oracle-combo-deck.ts), Imposter Mech an opponent's creature in a
  // pod (candidates.ts); Phantasmal Image has nothing to copy
  'Mockingbird',
  'Phantasmal Image',
  'Imposter Mech',
  // win line 2: cast only by its loop (engine/game/breach-loop.ts)
  ...BREACH_LOOP_PIECES,
]);

// (not the rocks: the engine finds a rock by its text only when no deck claims the card)
C.registerKnown([
  ...HOLD,
  ...COMBO_PIECES,
  KEFKA,
  'Harmonic Prodigy',
  'Mystical Tutor',
  'Gamble',
  'Necropotence',
  'Samut, Tyrant of Naktamun',
  WISHCLAW_TALISMAN,
]);
