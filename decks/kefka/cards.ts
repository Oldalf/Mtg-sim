/** Kefka's deck: card names and values. The rules of its cards are the engine's (engine/card-rules/). */
import * as C from '../../engine/cards/cards';

export const KEFKA = 'Kefka, Court Mage';
export const THE_ONE_RING = 'The One Ring';
export const THASSAS_ORACLE = "Thassa's Oracle";
export const DEMONIC_CONSULTATION = 'Demonic Consultation';
export const TAINTED_PACT = 'Tainted Pact';
export const LIONS_EYE_DIAMOND = "Lion's Eye Diamond";
export const BRAIN_FREEZE = 'Brain Freeze';
/** Win line 2's pieces (breach-loop.ts): Thassa's Oracle finishes it, or Brain Freeze mills the opponents. */
export const BREACH_LOOP_PIECES = [
  'Underworld Breach',
  LIONS_EYE_DIAMOND,
  BRAIN_FREEZE,
];
/** Reanimate brings Thassa's Oracle back when it was binned or discarded. */
export const REANIMATE = 'Reanimate';

/** The two spells that exile the library, the cheaper first: then Thassa's Oracle wins. */
export const LIBRARY_EXILERS = [DEMONIC_CONSULTATION, TAINTED_PACT];
export const COMBO_PIECES = [THASSAS_ORACLE, ...LIBRARY_EXILERS];

/** Tutors, aimed at the missing piece of the combo (game.ts: tutorTarget). */
export const TUTORS = [
  'Demonic Tutor',
  'Vampiric Tutor',
  'Imperial Seal',
  'Diabolic Intent',
  'Gifts Ungiven',
  "Lim-Dûl's Vault",
  'Mystical Tutor',
  'Gamble',
  'Beseech the Mirror',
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
  // copies: nothing to copy in a goldfish game (an opponent's creature, a Wizard of ours)
  'Mockingbird',
  'Phantasmal Image',
  'Imposter Mech',
  // win line 2: cast only by its loop (breach-loop.ts)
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
]);
