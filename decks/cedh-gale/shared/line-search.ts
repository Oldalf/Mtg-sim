/**
 * Searches this turn's winning line: casts, Gale's recasts and Gale taps that end with our library exiled and Thassa's
 * Oracle entering. It works on a small copy of the game (line-cards.ts), so thousands of positions fit in a decision.
 *
 * The rules it plays by:
 *   - Gale: an instant or sorcery cast from hand may cast one card of the other type from the graveyard (its cost is
 *     paid). That card resolves first and is exiled. So Demonic Consultation can recast Demonic Tutor, which finds
 *     Oracle before the library is gone. Gale sacrificed to pay for a spell isn't there to see it cast.
 *   - A target is chosen as the spell is cast: what Gale recasts in between can't provide it.
 *   - Haunted One: when Gale becomes tapped, our creatures have undying this turn (the ones the lines use are Humans or
 *     Wizards). A creature that comes back is a new one: untapped, with a +1/+1 counter, without undying until Gale is
 *     tapped again.
 *   - Doomsday: the pile starts as five open places. The line chooses a card as it draws it, and the pile Doomsday
 *     makes is those cards in that order (withPilePlanned).
 */
import {
  LINE_CARDS,
  LineCard,
  LineCardName,
  LineChoice,
  LineCreature,
  LineMana,
  LineMove,
  LineState,
  PileSlot,
  TRANSMUTE_TUTORS,
  TUTORS_ONLY_FROM_HAND,
  WIZARDCYCLING_TUTORS,
} from './line-cards';

/** A position a move leads to, and the choices made on the way. */
interface Outcome {
  state: LineState;
  choices: LineChoice[];
}

export interface LineSearchResult {
  /** The moves that win, or null when none were found. */
  moves: LineMove[] | null;
  positionsTried: number;
}

const GALE: LineCardName = 'Gale, Waterdeep Prodigy';
const HAUNTED_ONE: LineCardName = 'Haunted One';
const ORACLE: LineCardName = "Thassa's Oracle";
const SPELLSEEKER: LineCardName = 'Spellseeker';
export const DOOMSDAY: LineCardName = 'Doomsday';
const LOTUS_PETAL: LineCardName = 'Lotus Petal';
/** A card of the pile no line uses. */
export const FILLER: LineCardName = 'Another card';
const LIBRARY_EXILERS: LineCardName[] = [
  'Demonic Consultation',
  'Tainted Pact',
];
const SACRIFICE_A_CREATURE: LineCardName[] = [
  'Culling the Weak',
  'Sacrifice',
  'Diabolic Intent',
];
/** Cards a tutor never takes for a line: they only pass on a card, or are no card of ours. */
const NOT_WORTH_FINDING: LineCardName[] = [
  'Another creature',
  'Vampiric Tutor',
  'Mystical Tutor',
  'Imperial Seal',
  'Scheming Symmetry',
  'Personal Tutor',
  'Opt',
  'Consider',
  'Brainstorm',
  'Ponder',
  'Preordain',
  "Night's Whisper",
  'Gitaxian Probe',
  // (Doomsday is never tutored for: with one more tutor in hand it won no more often)
  'Doomsday',
  'Thought Scour',
  'Energybending',
  'Lotus Petal',
  'Another card',
  ...TUTORS_ONLY_FROM_HAND,
];
/** What a line draws off its pile: one of each group, the best we have. */
const WORTH_DRAWING_FROM_A_PILE: LineCardName[][] = [
  [ORACLE],
  LIBRARY_EXILERS,
  [LOTUS_PETAL],
  ['Gitaxian Probe'],
  ["Night's Whisper"],
  ['Thought Scour', 'Consider', 'Opt', 'Brainstorm', 'Ponder', 'Preordain'],
  ['Dark Ritual'],
];
const DOOMSDAY_PILE_SIZE = 5;
const CARDS_DRAWN: Partial<Record<LineCardName, number>> = {
  "Night's Whisper": 2,
};
const THOUGHT_SCOUR_MILLS = 2;
const LIFE_PAID: Partial<Record<LineCardName, number>> = {
  'Gitaxian Probe': 2,
  'Vampiric Tutor': 2,
  'Imperial Seal': 2,
  "Night's Whisper": 2,
  'Grim Tutor': 3,
};
const TRANSMUTE_MANA_VALUE = 2;
const WIZARDS: LineCardName[] = [ORACLE, SPELLSEEKER];
const SPELLSEEKER_MANA_VALUE = 2;
const UNEARTH_MANA_VALUE = 3;
const THRESHOLD = 7;
const SPELL_MASTERY = 2;

const cardOf = (name: LineCardName): LineCard => LINE_CARDS[name];
const manaValueOf = (name: LineCardName): number =>
  cardOf(name).generic + cardOf(name).blue + cardOf(name).black;
const isInstantOrSorcery = (name: LineCardName): boolean =>
  cardOf(name).type === 'instant' || cardOf(name).type === 'sorcery';
const differentCards = (names: LineCardName[]): LineCardName[] => [
  ...new Set(names),
];
const withoutOne = <Item>(items: Item[], item: Item): Item[] => {
  const index = items.indexOf(item);
  return [...items.slice(0, index), ...items.slice(index + 1)];
};
const noChoice = (state: LineState): Outcome[] => [{ state, choices: [] }];

/** Goes on from each outcome, joining the choices made. */
const andThen = (
  outcomes: Outcome[],
  next: (state: LineState) => Outcome[],
): Outcome[] =>
  outcomes.flatMap((outcome) =>
    next(outcome.state).map((after) => ({
      state: after.state,
      choices: [...outcome.choices, ...after.choices],
    })),
  );

const choosing = (choice: LineChoice, outcomes: Outcome[]): Outcome[] =>
  outcomes.map((outcome) => ({
    state: outcome.state,
    choices: [choice, ...outcome.choices],
  }));

// ================================================================ mana
/** The mana left after paying, or null. Generic takes what is least useful first: colourless, black, blue, either. */
function manaAfterPaying(
  state: LineState,
  name: LineCardName,
  isAbility = false,
): LineMana | null {
  const cost = cardOf(name);
  const left = { ...state.mana };
  const blueFromEither = Math.max(0, cost.blue - left.blue);
  const blackFromEither = Math.max(0, cost.black - left.black);
  left.blue -= cost.blue - blueFromEither;
  left.black -= cost.black - blackFromEither;
  left.either -= blueFromEither + blackFromEither;
  if (left.either < 0) return null;
  const spellCostChange = isInstantOrSorcery(name)
    ? state.instantOrSorceryCostChange
    : state.otherSpellCostChange;
  const costChange = isAbility ? 0 : spellCostChange;
  let genericLeft = Math.max(0, cost.generic + costChange);
  for (const kind of ['colourless', 'black', 'blue', 'either'] as const) {
    const paid = Math.min(genericLeft, left[kind]);
    left[kind] -= paid;
    genericLeft -= paid;
  }
  return genericLeft > 0 ? null : left;
}

const addMana = (
  state: LineState,
  kind: keyof LineMana,
  amount: number,
): LineState => ({
  ...state,
  canGaleAttack: false,
  mana: { ...state.mana, [kind]: state.mana[kind] + amount },
});

// ================================================================ creatures
const arrivingCreature = (
  name: LineCardName,
  extra: Partial<LineCreature> = {},
): LineCreature => ({
  name,
  isToken: false,
  isTapped: false,
  isUndying: false,
  hasPlusOneCounter: false,
  ...extra,
});

/** A creature enters, with its trigger: Spellseeker finds a spell, Oracle wins with the library gone. */
function enter(state: LineState, creature: LineCreature): Outcome[] {
  const entered: LineState = {
    ...state,
    creatures: [...state.creatures, creature],
    blueDevotion: state.blueDevotion + cardOf(creature.name).blue,
  };
  if (creature.name === ORACLE)
    return noChoice({
      ...entered,
      isWon:
        state.isLibraryExiled ||
        (state.pile !== null && entered.blueDevotion >= state.pile.length),
    });
  if (creature.name !== SPELLSEEKER) return noChoice(entered);
  return findInLibrary(
    entered,
    (name) =>
      isInstantOrSorcery(name) && manaValueOf(name) <= SPELLSEEKER_MANA_VALUE,
    'hand',
  );
}

/** A creature dies: undying brings it back with a +1/+1 counter (its trigger again) unless it had one. */
function dies(state: LineState, creature: LineCreature): Outcome[] {
  const after: LineState = {
    ...state,
    creatures: withoutOne(state.creatures, creature),
    blueDevotion: state.blueDevotion - cardOf(creature.name).blue,
  };
  if (creature.isUndying && !creature.hasPlusOneCounter && !creature.isToken)
    return enter(
      after,
      arrivingCreature(creature.name, { hasPlusOneCounter: true }),
    );
  // (it may be Baral: the spells after it cost their full price)
  if (creature.name === 'Another creature')
    after.instantOrSorceryCostChange = Math.max(
      0,
      after.instantOrSorceryCostChange,
    );
  // (a token is gone, Gale goes back to the command zone with its tax)
  if (creature.isToken || creature.name === GALE) return noChoice(after);
  return noChoice({
    ...after,
    graveyard: [...after.graveyard, creature.name],
  });
}

function tapCreature(state: LineState, tapped: LineCreature): LineState {
  const givesUndying = tapped.name === GALE && state.isHauntedOneOut;
  return {
    ...state,
    creatures: state.creatures.map((creature) => ({
      ...creature,
      isTapped: creature.isTapped || creature === tapped,
      isUndying: creature.isUndying || givesUndying,
    })),
  };
}

// ================================================================ the library and the graveyard
type Destination = 'hand' | 'graveyard' | 'top';

function findInLibrary(
  state: LineState,
  isAllowed: (name: LineCardName) => boolean,
  destination: Destination,
): Outcome[] {
  if (state.isLibraryExiled) return noChoice(state);
  if (state.pile) return findInPile(state, state.pile, isAllowed, destination);
  const findable = differentCards(state.library).filter(
    (name) => !NOT_WORTH_FINDING.includes(name) && isAllowed(name),
  );
  // (it finds a card no line uses)
  if (!findable.length) return noChoice({ ...state, topOfLibrary: null });
  return findable.map((name) => ({
    state: moveFoundCard(state, name, destination),
    choices: [{ kind: 'find', card: name }],
  }));
}

function moveFoundCard(
  state: LineState,
  name: LineCardName,
  destination: Destination,
): LineState {
  if (destination === 'top') return { ...state, topOfLibrary: name };
  const found: LineState = {
    ...state,
    library: withoutOne(state.library, name),
    topOfLibrary: null,
  };
  return destination === 'hand'
    ? { ...found, hand: [...found.hand, name] }
    : { ...found, graveyard: [...found.graveyard, name] };
}

/** A spell that draws: only the card a tutor put on top is known. */
function drawTopCard(state: LineState): Outcome[] {
  if (state.isLibraryExiled) return [];
  return noChoice(
    state.topOfLibrary
      ? moveFoundCard(state, state.topOfLibrary, 'hand')
      : state,
  );
}

// ================================================================ the Doomsday pile
/** Doomsday: five cards from the library and graveyard are our library, half our life (rounded up) is lost. */
function makePile(state: LineState): Outcome[] {
  const life = Math.floor(state.life / 2);
  if (state.pile || state.isLibraryExiled || life <= 0) return [];
  return [
    {
      state: withNewPile({ ...state, life }),
      choices: [{ kind: 'pile', card: DOOMSDAY }],
    },
  ];
}

export function withNewPile(state: LineState): LineState {
  return {
    ...state,
    library: [...state.library, ...state.graveyard],
    graveyard: [],
    graveyardSizeAtStart: 0,
    topOfLibrary: null,
    pile: new Array<PileSlot>(DOOMSDAY_PILE_SIZE).fill(null),
  };
}

function worthDrawingFrom(library: LineCardName[]): LineCardName[] {
  return WORTH_DRAWING_FROM_A_PILE.map((group) =>
    group.find((name) => library.includes(name)),
  ).filter((name) => name !== undefined);
}

/** Draws the top card: the one that is there, or (an open place) any card worth drawing. None from an empty pile. */
export function drawFromPile(state: LineState): Outcome[] {
  if (!state.pile?.length) return [];
  const [topSlot, ...pile] = state.pile;
  const drawing = (name: LineCardName): LineState =>
    name === FILLER
      ? { ...state, pile }
      : {
          ...state,
          pile,
          library: withoutOne(state.library, name),
          hand: [...state.hand, name],
        };
  if (topSlot !== null) return noChoice(drawing(topSlot));
  return [...worthDrawingFrom(state.library), FILLER].map((name) => ({
    state: drawing(name),
    choices: [{ kind: 'draw', card: name }],
  }));
}

/** The top card of the pile goes to the graveyard: an open place becomes a filler. */
export function binTopOfPile(state: LineState): Outcome[] {
  if (!state.pile?.length) return [];
  const [topSlot, ...pile] = state.pile;
  if (topSlot === null || topSlot === FILLER)
    return [
      {
        state: { ...state, pile },
        choices: topSlot === null ? [{ kind: 'draw', card: FILLER }] : [],
      },
    ];
  return noChoice({
    ...state,
    pile,
    library: withoutOne(state.library, topSlot),
    graveyard: [...state.graveyard, topSlot],
  });
}

/** A spell that draws, with a pile in the library (the order is as we want it, so nothing is moved to the bottom). */
function drawOffThePile(state: LineState, spell: LineCardName): Outcome[] {
  let outcomes = noChoice(state);
  if (spell === 'Consider')
    outcomes.push(
      ...choosing({ kind: 'bin', card: FILLER }, binTopOfPile(state)),
    );
  if (spell === 'Thought Scour')
    for (let i = 0; i < THOUGHT_SCOUR_MILLS; i++)
      outcomes = andThen(outcomes, binTopOfPile);
  for (let i = 0; i < (CARDS_DRAWN[spell] ?? 1); i++)
    outcomes = andThen(outcomes, drawFromPile);
  return outcomes;
}

/** A tutor takes a card out of the pile and shuffles the rest: we no longer know their order. */
function findInPile(
  state: LineState,
  pile: PileSlot[],
  isAllowed: (name: LineCardName) => boolean,
  destination: Destination,
): Outcome[] {
  if (destination !== 'hand') return [];
  const inPile = pile.includes(null)
    ? state.library
    : pile.filter((slot) => slot !== null);
  return differentCards(inPile)
    .filter((name) => !NOT_WORTH_FINDING.includes(name) && isAllowed(name))
    .map((name) => ({
      state: {
        ...state,
        library: withoutOne(state.library, name),
        hand: [...state.hand, name],
        pile: new Array<PileSlot>(pile.length - 1).fill(FILLER),
      },
      choices: [{ kind: 'find', card: name }],
    }));
}

/** The cards drawn and found after Doomsday, in order, become its pile: 'pile' choices of the move that casts it. */
function withPilePlanned(moves: LineMove[]): LineMove[] {
  let doomsdayChoices: LineChoice[] | null = null;
  return moves.map((move) => {
    const choices: LineChoice[] = [];
    for (const choice of move.choices) {
      if (choice.kind === 'pile') {
        doomsdayChoices = choices;
        continue;
      }
      if (choice.kind !== 'draw' || !doomsdayChoices) choices.push(choice);
      if (choice.kind === 'draw' || choice.kind === 'find')
        doomsdayChoices?.push({ kind: 'pile', card: choice.card });
    }
    return { ...move, choices };
  });
}

function reanimate(
  state: LineState,
  spell: LineCardName,
  stateAtCast: LineState,
): Outcome[] {
  const targets = differentCards(state.graveyard).filter(
    (name) =>
      stateAtCast.graveyard.includes(name) &&
      // (Persist's -1/-1 counter kills Spellseeker)
      (name === ORACLE || (name === SPELLSEEKER && spell !== 'Persist')) &&
      (spell === 'Unearth'
        ? manaValueOf(name) <= UNEARTH_MANA_VALUE
        : manaValueOf(name) < state.life),
  );
  return targets.flatMap((name) =>
    choosing(
      { kind: 'reanimate', card: name },
      enter(
        {
          ...state,
          graveyard: withoutOne(state.graveyard, name),
          life: state.life - (spell === 'Reanimate' ? manaValueOf(name) : 0),
        },
        arrivingCreature(name),
      ),
    ),
  );
}

// ================================================================ casting
interface PaidSpell extends Outcome {
  sacrificed: LineCardName | null;
}

/** Pays for a spell: one outcome per creature to sacrifice (and per choice of its trigger as it comes back). */
function payFor(state: LineState, name: LineCardName): PaidSpell[] {
  const mana = manaAfterPaying(state, name);
  const life = state.life - (LIFE_PAID[name] ?? 0);
  if (!mana || life <= 0) return [];
  const paid: LineState = { ...state, mana, life };
  if (!SACRIFICE_A_CREATURE.includes(name))
    return [{ state: paid, choices: [], sacrificed: null }];
  return differentCreatures(paid.creatures).flatMap((creature) =>
    choosing(
      { kind: 'sacrifice', card: creature.name, creature },
      dies(paid, creature),
    ).map((outcome) => ({
      ...outcome,
      state:
        name === 'Sacrifice'
          ? {
              ...outcome.state,
              manaValueSacrificed: creature.isToken
                ? 0
                : manaValueOf(creature.name),
            }
          : outcome.state,
      sacrificed: creature.name,
    })),
  );
}

function resolveSpell(
  state: LineState,
  name: LineCardName,
  stateAtCast: LineState,
): Outcome[] {
  switch (name) {
    case 'Demonic Consultation':
    case 'Tainted Pact':
      return noChoice({
        ...state,
        isLibraryExiled: true,
        library: [],
        topOfLibrary: null,
        pile: null,
      });
    case 'Doomsday':
      return makePile(state);
    case 'Culling the Weak':
      return noChoice(addMana(state, 'black', 4));
    case 'Rain of Filth':
      return noChoice({
        ...addMana(state, 'black', state.landsToSacrifice),
        landsToSacrifice: 0,
      });
    case 'Sacrifice':
      return noChoice({
        ...addMana(state, 'black', state.manaValueSacrificed),
        manaValueSacrificed: 0,
      });
    case 'Dark Ritual':
      return noChoice(addMana(state, 'black', 3));
    case 'Cabal Ritual':
      return noChoice(
        addMana(
          state,
          'black',
          state.graveyardSizeAtStart >= THRESHOLD ? 5 : 3,
        ),
      );
    case 'Energy Tap':
      return state.creatures
        .filter(
          (creature) =>
            !creature.isTapped && wasThereAlready(creature, stateAtCast),
        )
        .map((creature) => ({
          state: addMana(
            tapCreature(state, creature),
            'colourless',
            manaValueOf(creature.name),
          ),
          choices: [{ kind: 'tap', card: creature.name, creature }],
        }));
    case 'Reanimate':
    case 'Unearth':
    case 'Persist':
      return reanimate(state, name, stateAtCast);
    case 'Saw in Half':
      return sawInHalf(state, stateAtCast);
    default:
      return resolveTutorOrDraw(state, name);
  }
}

function resolveTutorOrDraw(state: LineState, name: LineCardName): Outcome[] {
  switch (name) {
    case 'Entomb':
      return findInLibrary(state, () => true, 'graveyard');
    case 'Vampiric Tutor':
    case 'Imperial Seal':
    case 'Scheming Symmetry':
      return findInLibrary(state, () => true, 'top');
    case 'Mystical Tutor':
      return findInLibrary(state, isInstantOrSorcery, 'top');
    case 'Personal Tutor':
      return findInLibrary(
        state,
        (found) => cardOf(found).type === 'sorcery',
        'top',
      );
    case 'Demonic Tutor':
    case 'Grim Tutor':
    case 'Diabolic Intent':
    case 'Beseech the Mirror':
      return findInLibrary(state, () => true, 'hand');
    case 'Solve the Equation':
      return findInLibrary(state, isInstantOrSorcery, 'hand');
    case 'Dark Petition': {
      const hasSpellMastery =
        state.graveyard.filter(isInstantOrSorcery).length >= SPELL_MASTERY;
      return findInLibrary(
        hasSpellMastery ? addMana(state, 'black', 3) : state,
        () => true,
        'hand',
      );
    }
    default:
      return state.pile ? drawOffThePile(state, name) : drawTopCard(state);
  }
}

/** Is it the creature that was there as the spell was cast (not one that died and came back since)? */
const wasThereAlready = (
  creature: LineCreature,
  stateAtCast: LineState,
): boolean =>
  stateAtCast.creatures.some(
    (before) =>
      before.name === creature.name &&
      before.isToken === creature.isToken &&
      before.hasPlusOneCounter === creature.hasPlusOneCounter,
  );

/** Saw in Half on Spellseeker: she dies (undying brings her back), then two token copies enter. */
function sawInHalf(state: LineState, stateAtCast: LineState): Outcome[] {
  const enterToken = (after: LineState) =>
    enter(after, arrivingCreature(SPELLSEEKER, { isToken: true }));
  return differentCreatures(state.creatures)
    .filter(
      (creature) =>
        creature.name === SPELLSEEKER && wasThereAlready(creature, stateAtCast),
    )
    .flatMap((target) =>
      choosing(
        { kind: 'sacrifice', card: SPELLSEEKER, creature: target },
        andThen(andThen(dies(state, target), enterToken), enterToken),
      ),
    );
}

/** Gale's trigger for a spell cast from hand: nothing, or a card of the other type cast from the graveyard. */
function galeRecasts(state: LineState, castName: LineCardName): Outcome[] {
  if (
    state.isCastingOnlyFromHand ||
    !state.creatures.some((creature) => creature.name === GALE)
  )
    return noChoice(state);
  const otherType = cardOf(castName).type === 'instant' ? 'sorcery' : 'instant';
  const recasts = differentCards(state.graveyard)
    .filter((name) => cardOf(name).type === otherType)
    .flatMap((name) =>
      choosing(
        { kind: 'recast', card: name },
        payFor(
          { ...state, graveyard: withoutOne(state.graveyard, name) },
          name,
        ).flatMap((paid) =>
          andThen([paid], (after) => resolveSpell(after, name, paid.state)),
        ),
      ),
    );
  return [...recasts, ...noChoice(state)];
}

function castFromHand(state: LineState, name: LineCardName): Outcome[] {
  const onTheStack = { ...state, hand: withoutOne(state.hand, name) };
  if (name === LOTUS_PETAL) return noChoice(addMana(onTheStack, 'either', 1));
  if (name === 'Animate Dead') {
    const mana = manaAfterPaying(state, name);
    return mana ? reanimate({ ...onTheStack, mana }, name, state) : [];
  }
  if (name === 'Wishclaw Talisman') {
    const mana = manaAfterPaying(state, name);
    return mana
      ? findInLibrary({ ...onTheStack, mana }, () => true, 'hand')
      : [];
  }
  if (!isInstantOrSorcery(name)) {
    const mana = manaAfterPaying(state, name);
    return mana ? enter({ ...onTheStack, mana }, arrivingCreature(name)) : [];
  }
  return payFor(onTheStack, name).flatMap((paid) => {
    const recast =
      paid.sacrificed === GALE
        ? [paid]
        : andThen([paid], (after) => galeRecasts(after, name));
    return andThen(recast, (after) =>
      resolveSpell(after, name, paid.state),
    ).map((outcome) => ({
      ...outcome,
      state: {
        ...outcome.state,
        graveyard: [...outcome.state.graveyard, name],
      },
    }));
  });
}

/** Transmute and wizardcycling: abilities, so Gale has nothing to answer and no spell gets cheaper. */
function discardToFind(state: LineState, name: LineCardName): Outcome[] {
  const mana = manaAfterPaying(state, name, true);
  if (!mana) return [];
  const isAllowed = WIZARDCYCLING_TUTORS.includes(name)
    ? (found: LineCardName) => WIZARDS.includes(found)
    : (found: LineCardName) => manaValueOf(found) === TRANSMUTE_MANA_VALUE;
  return findInLibrary(
    {
      ...state,
      mana,
      hand: withoutOne(state.hand, name),
      graveyard: [...state.graveyard, name],
    },
    isAllowed,
    'hand',
  );
}

const isDiscardedToFind = (name: LineCardName): boolean =>
  TRANSMUTE_TUTORS.includes(name) || WIZARDCYCLING_TUTORS.includes(name);

/** Gale (sick: he can't attack this turn) or Haunted One from the command zone. */
function castFromCommandZone(state: LineState, name: LineCardName): Outcome[] {
  const mana = manaAfterPaying(state, name);
  if (!mana) return [];
  const command = withoutOne(state.command, name);
  if (name === HAUNTED_ONE)
    return noChoice({ ...state, mana, command, isHauntedOneOut: true });
  return enter({ ...state, mana, command }, arrivingCreature(name));
}

// ================================================================ the moves
interface MoveOutcome {
  state: LineState;
  move: LineMove;
}

function tapLandMoves(state: LineState): MoveOutcome[] {
  if (!state.landsThatTapGaleLeft) return [];
  return [
    {
      state: {
        ...addMana(state, 'colourless', 1),
        landsThatTapGaleLeft: state.landsThatTapGaleLeft - 1,
      },
      move: { kind: 'tap that land for {C}', card: GALE, choices: [] },
    },
  ];
}

function tapGaleMoves(state: LineState): MoveOutcome[] {
  const gale = state.creatures.find(
    (creature) => creature.name === GALE && !creature.isTapped,
  );
  if (!gale || !state.isHauntedOneOut) return [];
  const tapped = tapCreature(state, gale);
  const moves: MoveOutcome[] = [];
  if (state.canGaleAttack)
    moves.push({
      state: { ...tapped, canGaleAttack: false },
      move: { kind: 'attack with Gale', card: GALE, choices: [] },
    });
  if (state.tapsForManaLeft > 0)
    moves.push({
      state: {
        ...addMana(tapped, 'either', 1),
        tapsForManaLeft: state.tapsForManaLeft - 1,
      },
      move: { kind: 'tap Gale', card: GALE, choices: [] },
    });
  if (state.landsThatTapGaleLeft > 0)
    moves.push({
      state: {
        ...addMana(tapped, 'either', 1),
        landsThatTapGaleLeft: state.landsThatTapGaleLeft - 1,
      },
      move: { kind: 'tap Gale with a land', card: GALE, choices: [] },
    });
  return moves;
}

function movesFrom(state: LineState): MoveOutcome[] {
  const asMoves = (
    name: LineCardName,
    outcomes: Outcome[],
    kind: LineMove['kind'] = 'cast',
  ): MoveOutcome[] =>
    outcomes.map((outcome) => ({
      state: outcome.state,
      move: { kind, card: name, choices: outcome.choices },
    }));
  return [
    ...tapGaleMoves(state),
    ...tapLandMoves(state),
    ...(state.isCastingOnlyFromHand ? [] : state.command).flatMap((name) =>
      asMoves(name, castFromCommandZone(state, name)),
    ),
    ...differentCards(state.hand).flatMap((name) =>
      isDiscardedToFind(name)
        ? asMoves(name, discardToFind(state, name), 'discard to find')
        : asMoves(name, castFromHand(state, name)),
    ),
  ];
}

// ================================================================ the search
const creatureKey = (creature: LineCreature): string =>
  `${creature.name}${+creature.isToken}${+creature.isTapped}${+creature.isUndying}${+creature.hasPlusOneCounter}`;

function differentCreatures(creatures: LineCreature[]): LineCreature[] {
  const byKey = new Map(
    creatures.map((creature) => [creatureKey(creature), creature]),
  );
  return [...byKey.values()];
}

/** Two positions with the same key are the same to the search. (The library follows from the other zones within one
 *  search; a cache of searches must add it.) */
export function lineStateKey(state: LineState): string {
  const { mana } = state;
  return [
    mana.blue,
    mana.black,
    mana.either,
    mana.colourless,
    state.life,
    state.hand.slice().sort().join(),
    state.graveyard.slice().sort().join(),
    state.command.join(),
    state.creatures.map(creatureKey).sort().join(),
    +state.isHauntedOneOut,
    +state.canGaleAttack,
    state.tapsForManaLeft,
    state.landsThatTapGaleLeft,
    +state.isLibraryExiled,
    state.topOfLibrary,
    state.instantOrSorceryCostChange,
    state.otherSpellCostChange,
    state.landsToSacrifice,
    +state.isCastingOnlyFromHand,
    ...(state.pile ? pileKey(state, state.pile) : []),
  ].join('|');
}

/** (With a pile the library doesn't follow from the other zones: a card may have been drawn or milled as a filler.) */
const pileKey = (state: LineState, pile: PileSlot[]): string[] => [
  pile.map((slot) => slot ?? 'open').join(),
  state.library.slice().sort().join(),
  `${state.blueDevotion}`,
];

/** With the library exiled and no Oracle within reach we have only lost the game. */
function isLost(state: LineState): boolean {
  return (
    state.isLibraryExiled &&
    !state.isWon &&
    !state.hand.includes(ORACLE) &&
    !state.graveyard.includes(ORACLE)
  );
}

/** Doomsday costs three mana and a card, and a card drawn off its pile is the one we want. */
const PROMISE_OF_A_PILE = 6;

/** How near the win a position looks: the pieces within reach, then mana and cards. */
function promise(state: LineState): number {
  if (state.isWon) return 1000;
  const { mana } = state;
  const manaTotal = mana.blue + mana.black + mana.either + mana.colourless;
  const isWithinReach = (name: LineCardName) =>
    state.hand.includes(name) || state.graveyard.includes(name);
  const hasExiler =
    state.isLibraryExiled || LIBRARY_EXILERS.some(isWithinReach);
  return (
    (isWithinReach(ORACLE) ? 8 : 0) +
    (hasExiler ? 8 : 0) +
    Math.min(manaTotal, 12) +
    state.hand.length +
    state.creatures.length +
    (state.pile ? PROMISE_OF_A_PILE : 0)
  );
}

/** The first winning line found, trying the most promising moves first, within `mostPositions` positions. */
export function searchWinningLine(
  start: LineState,
  mostPositions: number,
): LineSearchResult {
  const seen = new Set<string>([lineStateKey(start)]);
  let positionsTried = 0;
  const search = (state: LineState): LineMove[] | null => {
    if (state.isWon) return [];
    if (positionsTried >= mostPositions) return null;
    positionsTried++;
    const next = movesFrom(state)
      .filter((outcome) => !isLost(outcome.state))
      .sort((first, second) => promise(second.state) - promise(first.state));
    for (const outcome of next) {
      const key = lineStateKey(outcome.state);
      if (seen.has(key)) continue;
      seen.add(key);
      const movesAfter = search(outcome.state);
      if (movesAfter) return [outcome.move, ...movesAfter];
    }
    return null;
  };
  const moves = search(start);
  return { moves: moves && withPilePlanned(moves), positionsTried };
}
