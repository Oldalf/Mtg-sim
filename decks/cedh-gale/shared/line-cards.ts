/** The cards the line search knows (line-search.ts), with their costs, and the position it searches from. */

type LineCardType =
  'instant' | 'sorcery' | 'creature' | 'enchantment' | 'other';

export interface LineCard {
  type: LineCardType;
  generic: number;
  blue: number;
  black: number;
}

const card = (
  type: LineCardType,
  generic: number,
  blue: number,
  black: number,
): LineCard => ({ type, generic, blue, black });

export const LINE_CARDS = {
  'Gale, Waterdeep Prodigy': card('creature', 2, 1, 0),
  'Haunted One': card('enchantment', 2, 0, 1),
  Spellseeker: card('creature', 2, 1, 0),
  "Thassa's Oracle": card('creature', 0, 2, 0),
  /** Any other creature of ours: something to sacrifice. */
  'Another creature': card('creature', 2, 0, 0),
  'Demonic Consultation': card('instant', 0, 0, 1),
  'Tainted Pact': card('instant', 1, 0, 1),
  'Culling the Weak': card('instant', 0, 0, 1),
  Sacrifice: card('instant', 0, 0, 1),
  'Rain of Filth': card('instant', 0, 0, 1),
  'Dark Ritual': card('instant', 0, 0, 1),
  'Cabal Ritual': card('instant', 1, 0, 1),
  Entomb: card('instant', 0, 0, 1),
  'Vampiric Tutor': card('instant', 0, 0, 1),
  'Mystical Tutor': card('instant', 0, 1, 0),
  Opt: card('instant', 0, 1, 0),
  Consider: card('instant', 0, 1, 0),
  Brainstorm: card('instant', 0, 1, 0),
  'Saw in Half': card('instant', 2, 0, 1),
  'Dark Petition': card('sorcery', 3, 0, 2),
  'Energy Tap': card('sorcery', 0, 1, 0),
  'Demonic Tutor': card('sorcery', 1, 0, 1),
  'Solve the Equation': card('sorcery', 2, 1, 0),
  /** (cast without its bargain: the card found goes to our hand) */
  'Beseech the Mirror': card('sorcery', 1, 0, 3),
  'Grim Tutor': card('sorcery', 1, 0, 2),
  'Diabolic Intent': card('sorcery', 1, 0, 1),
  'Imperial Seal': card('sorcery', 0, 0, 1),
  'Scheming Symmetry': card('sorcery', 0, 0, 1),
  'Personal Tutor': card('sorcery', 0, 1, 0),
  Reanimate: card('sorcery', 0, 0, 1),
  Unearth: card('sorcery', 0, 0, 1),
  /** (an Aura: Gale's trigger doesn't see it) */
  'Animate Dead': card('enchantment', 1, 0, 1),
  Persist: card('sorcery', 1, 0, 1),
  'Gitaxian Probe': card('sorcery', 0, 0, 0),
  Ponder: card('sorcery', 0, 1, 0),
  Preordain: card('sorcery', 0, 1, 0),
  "Night's Whisper": card('sorcery', 1, 0, 1),
  /** (cast and used at once: the {1} of its ability is in the cost) */
  'Wishclaw Talisman': card('other', 2, 0, 1),
  // (discarded from hand for their transmute or wizardcycling: the cost of that ability, and no spell Gale could recast)
  'Muddle the Mixture': card('other', 1, 2, 0),
  'Shred Memory': card('other', 1, 0, 2),
  'Step Through': card('other', 2, 0, 0),
  'Vedalken Aethermage': card('other', 3, 0, 0),
  // (the names below are only used in a line with Doomsday: DOOMSDAY_LINE_CARDS)
  Doomsday: card('sorcery', 0, 0, 3),
  'Thought Scour': card('instant', 0, 1, 0),
  Energybending: card('instant', 2, 0, 0),
  'Lotus Petal': card('other', 0, 0, 0),
  /** Any other card of a Doomsday pile: its place counts, the card does nothing. */
  'Another card': card('other', 0, 0, 0),
} satisfies Record<string, LineCard>;

export type LineCardName = keyof typeof LINE_CARDS;

export const isLineCard = (name: string): name is LineCardName =>
  name in LINE_CARDS;

/** Cards the search knows only when Doomsday is in the line, so a deck without it searches (and plays) as before. */
export const DOOMSDAY_LINE_CARDS: LineCardName[] = [
  'Doomsday',
  'Thought Scour',
  'Energybending',
  'Lotus Petal',
];

/** Discarded to find a card of their own mana value (2). */
export const TRANSMUTE_TUTORS: LineCardName[] = [
  'Muddle the Mixture',
  'Shred Memory',
];
/** Discarded to find a Wizard. */
export const WIZARDCYCLING_TUTORS: LineCardName[] = [
  'Step Through',
  'Vedalken Aethermage',
];
/** Tutors a line uses from hand; another tutor finds the card itself instead. */
export const TUTORS_ONLY_FROM_HAND: LineCardName[] = [
  'Solve the Equation',
  'Beseech the Mirror',
  'Wishclaw Talisman',
  ...TRANSMUTE_TUTORS,
  ...WIZARDCYCLING_TUTORS,
];

/** A place in a Doomsday pile: the card there, or null while the line hasn't chosen it. */
export type PileSlot = LineCardName | null;

export interface LineMana {
  blue: number;
  black: number;
  /** Blue or black, as we like. */
  either: number;
  colourless: number;
}

export interface LineCreature {
  name: LineCardName;
  isToken: boolean;
  isTapped: boolean;
  isUndying: boolean;
  hasPlusOneCounter: boolean;
}

export interface LineState {
  mana: LineMana;
  life: number;
  hand: LineCardName[];
  graveyard: LineCardName[];
  library: LineCardName[];
  /** Gale and Haunted One while we can still cast them for their printed cost. */
  command: LineCardName[];
  creatures: LineCreature[];
  isHauntedOneOut: boolean;
  /** Gale can still attack this turn (a tap that makes no mana). Mana made by spells doesn't last through combat, so
   *  a line attacks before its first ritual. */
  canGaleAttack: boolean;
  /** Untapped permanents that tap a creature for one mana, once each: Springleaf Drum. */
  tapsForManaLeft: number;
  /** Untapped lands that make {C}, or one mana of any colour by tapping a creature too: Holdout Settlement. */
  landsThatTapGaleLeft: number;
  /** All the cards in our graveyard (Cabal Ritual's threshold), counted at the start. */
  graveyardSizeAtStart: number;
  /** Generic mana our instants and sorceries cost more (Tax Collector) or less (Baral), and our other spells. */
  instantOrSorceryCostChange: number;
  otherSpellCostChange: number;
  /** Our lands, tapped or not: {B} each under Rain of Filth, once. */
  landsToSacrifice: number;
  /** The mana value of the creature a Sacrifice on the stack was paid with. */
  manaValueSacrificed: number;
  /** An opponent's Drannith Magistrate: no commander, and Gale recasts nothing. */
  isCastingOnlyFromHand: boolean;
  isLibraryExiled: boolean;
  /** The card a tutor put on top of the library, for a spell that draws. */
  topOfLibrary: LineCardName | null;
  /** Our library after Doomsday, from the top; null when there is no pile. */
  pile: PileSlot[] | null;
  /** Our devotion to blue (only a pile asks for it: Oracle wins with that many cards left). */
  blueDevotion: number;
  isWon: boolean;
}

/** A choice made while a move is carried out, in the order the game asks for them. */
export interface LineChoice {
  kind:
    | 'recast' // Gale's trigger casts this card from the graveyard
    | 'find' // a tutor takes this card
    | 'reanimate'
    | 'sacrifice' // also the creature Saw in Half destroys
    | 'tap' // Energy Tap's creature
    | 'pile' // the next card of Doomsday's pile, from the top
    | 'draw' // a card drawn off a pile the line builds (it becomes a 'pile' choice of Doomsday)
    | 'bin'; // Consider puts the top card of the pile into the graveyard
  card: LineCardName;
  /** Which of our creatures it is (sacrifice, tap). */
  creature?: LineCreature;
}

export interface LineMove {
  kind:
    | 'cast'
    | 'discard to find' // transmute, wizardcycling
    | 'tap Gale'
    | 'tap Gale with a land'
    | 'tap that land for {C}'
    | 'attack with Gale';
  card: LineCardName;
  choices: LineChoice[];
}
