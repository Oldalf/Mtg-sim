/** Card names and lists the cEDH Gale decks share. The rules of the cards are the engine's (engine/card-rules/). */
import {
  BREACH_LOOP_PIECES,
  ORACLE_COMBO_PIECES,
} from '../../../engine/game/oracle-combo-deck';
import { LINE_CARDS } from './line-cards';

export const GALE = 'Gale, Waterdeep Prodigy';
export const SCION_OF_HALASTER = 'Scion of Halaster';
export const LABORATORY_MANIAC = 'Laboratory Maniac';
export const DARK_RITUAL = 'Dark Ritual';
export const DEMONIC_TUTOR = 'Demonic Tutor';

/** Tutors: cast while a piece of the win is missing (candidates.ts). */
export const TUTORS = [
  DEMONIC_TUTOR,
  'Vampiric Tutor',
  'Mystical Tutor',
  'Imperial Seal',
  'Scheming Symmetry',
  'Grim Tutor',
  'Muddle the Mixture',
  'Merchant Scroll',
  'Intuition',
  'Gifts Ungiven',
  'Spellseeker',
];

/** Instant tutors: cast from hand with Gale out, they let Gale recast Demonic Tutor from the graveyard. */
export const INSTANT_TUTORS = ['Vampiric Tutor', 'Mystical Tutor', 'Intuition'];

/** Cheap spells that draw: the draw that wins with Laboratory Maniac once the library is gone. */
export const DRAW_SPELLS = [
  'Brainstorm',
  'Ponder',
  'Preordain',
  'Consider',
  'Opt',
  'Gitaxian Probe',
  "Night's Whisper",
  'Frantic Search',
  'Gush',
  'Prologue to Phyresis',
];

/** Draw engines and what one on the battlefield adds to the planner's position value. The engine counts a
 *  noncreature card the same in hand and on the battlefield, so without this the planner never casts one (it
 *  preferred Gale and Archmage Emeritus over Rhystic Study). */
export const DRAW_ENGINE_BONUS: Record<string, number> = {
  'Rhystic Study': 60,
  Necropotence: 60,
  'The One Ring': 50,
  'Mystic Remora': 30,
};

/** The counterspells: the backup of a win attempt, never discarded, never cast in a goldfish game. */
export const COUNTERSPELLS = [
  'Force of Will',
  'Fierce Guardianship',
  'Force of Negation',
  'Pact of Negation',
  'Mana Drain',
  "An Offer You Can't Refuse",
  'Swan Song',
  'Misdirection',
  'Miscalculation',
  'Counterspell',
  'Spell Pierce',
  'Flusterstorm',
  'Mental Misstep',
  'Mindbreak Trap',
  'Dispel',
  'Mana Sculpt',
];

/** Cast before a win when the mana is there: it stops the opponents answering (candidates.ts). */
export const PROTECTION_FIRST = ['Grand Abolisher', 'Silence'];

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). */
export const BASE_VALUE: Record<string, number> = {
  'Sol Ring': 100,
  'Mana Vault': 96,
  'Chrome Mox': 90,
  'Mox Diamond': 90,
  'Mox Amber': 70,
  'Grim Monolith': 80,
  'Talisman of Dominance': 70,
  'Lotus Petal': 60,
  'Rhystic Study': 84,
  'Mystic Remora': 78,
  Necropotence: 76,
  'Orcish Bowmasters': 70,
  'Opposition Agent': 66,
  [GALE]: 80,
  [SCION_OF_HALASTER]: 50,
};

/** Cast only as part of a winning line (line-player.ts): alone they do little. */
export const LINE_ONLY_CARDS = [
  'Culling the Weak',
  'Diabolic Intent',
  'Energy Tap',
  'Saw in Half',
  'Entomb',
  'Reanimate',
  'Unearth',
];

/** Cards never cast in a goldfish game: protection, and the combo's pieces (the combo casts them). */
export const BASE_HOLD = new Set<string>([
  ...COUNTERSPELLS,
  ...LINE_ONLY_CARDS,
  'Snuff Out',
  'Cyclonic Rift',
  'Snap',
  'Deadly Rollick',
  'Pongify',
  'Silence',
]);

/** Every card the Gale decks give rules to beyond the engine's generic play: passed to registerKnown (cards.ts of
 *  each deck, with its own cards). */
export const SHARED_KNOWN_CARDS = [
  ...BASE_HOLD,
  ...Object.keys(LINE_CARDS),
  ...ORACLE_COMBO_PIECES,
  ...BREACH_LOOP_PIECES,
  GALE,
  SCION_OF_HALASTER,
  LABORATORY_MANIAC,
];
