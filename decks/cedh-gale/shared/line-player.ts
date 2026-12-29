/**
 * Plays the winning lines the search finds (line-search.ts): reads our position for it, offers the line as a candidate
 * and carries out its moves. While a move is carried out, the engine's questions (which card to tutor, to sacrifice, to
 * recast with Gale) are answered from the plan: CedhGaleGame.takePlannedChoice.
 *
 * A line that needs Gale to attack stops there: we attack with Gale, and the second main phase searches again.
 */
import { rulesOf } from '../../../engine/card-rules/card-rules';
import * as C from '../../../engine/cards/cards';
import { CardDef, Cost } from '../../../engine/cards/cards';
import {
  Candidate,
  emptyPool,
  Permanent,
} from '../../../engine/game/game-types';
import {
  areSpellsWithoutManaCountered,
  isCastingOnlyFromHand,
  isDearerThanOurLandsAllow,
} from '../../../engine/game/stax-effects';
import { playLandCard } from '../../../engine/game/land-play';
import {
  COMBO_SCORE,
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { devotionToBlue } from '../../../engine/card-rules/library-combo';
import { GALE } from './cards';
import type { CedhGaleGame } from './game';
import {
  DOOMSDAY_LINE_CARDS,
  isLineCard,
  LINE_CARDS,
  LineCardName,
  LineCreature,
  LineMana,
  LineMove,
  LineState,
  TUTORS_ONLY_FROM_HAND,
  WIZARDCYCLING_TUTORS,
} from './line-cards';
import {
  binTopOfPile,
  DOOMSDAY,
  drawFromPile,
  FILLER,
  lineStateKey,
  searchWinningLine,
  withNewPile,
} from './line-search';

const HAUNTED_ONE = 'Haunted One';
const SPRINGLEAF_DRUM = 'Springleaf Drum';
/** {T}: {C}. {T}, tap an untapped creature: one mana of any colour (the engine plays the {C} only). */
const LANDS_THAT_TAP_A_CREATURE = [
  'Holdout Settlement',
  "Survivors' Encampment",
];
/** Below the engine's own Oracle candidates: they bring Oracle in first, so a counterspell costs no library. */
const LINE_SCORE = COMBO_SCORE - 1;
/** More mana than this makes no difference to a line. */
const MOST_MANA_COUNTED = 15;
/** Dark Ritual, Demonic Tutor and Gale on the battlefield: no line costs less in all. */
const LEAST_MANA_FOR_A_LINE = 2;
const MOST_LINES_REMEMBERED = 20000;

/** The searches done, by position: the planner's copies of the game must see the same candidates as the game. */
const rememberedLines = new Map<string, LineMove[] | null>();

// ================================================================ our position, for the search
const isDoomsdayLineCard = (name: string): boolean =>
  (DOOMSDAY_LINE_CARDS as string[]).includes(name);
const lineCardsAmong = (
  cards: CardDef[],
  isDoomsdayLine: boolean,
): LineCardName[] =>
  cards
    .map((card) => card.name)
    .filter(isLineCard)
    .filter((name) => isDoomsdayLine || !isDoomsdayLineCard(name));

/** Without the cards an opponent's Lavinia keeps us from casting now, and the free ones she or a Vexing Bauble
 *  counters. (Creatures stay: a line may reanimate them.) */
function cardsStaxAllows(game: CedhGaleGame, cards: CardDef[]): CardDef[] {
  if (!game.mayFaceStax) return cards;
  const areFreeSpellsCountered = areSpellsWithoutManaCountered(game);
  return cards.filter(
    (card) =>
      card.isCreature ||
      (!isDearerThanOurLandsAllow(game, card) &&
        !(areFreeSpellsCountered && card.manaValue === 0)),
  );
}

/** The most of something we can pay for. */
function mostPayable(
  game: CedhGaleGame,
  costOf: (amount: number) => Cost,
): number {
  let amount = 0;
  while (amount < MOST_MANA_COUNTED && game.canPay(costOf(amount + 1), true))
    amount++;
  return amount;
}

/** Our mana now (the pool and the untapped sources), told apart by what it can pay for. */
function manaAvailable(game: CedhGaleGame): LineMana {
  const total = mostPayable(game, (amount) => new Cost(amount));
  const mostBlue = mostPayable(game, (amount) => new Cost(0, amount));
  const mostBlack = mostPayable(game, (amount) => new Cost(0, 0, amount));
  // (as much blue as there is, then black on top of it)
  const blackBesideBlue = mostPayable(
    game,
    (amount) => new Cost(0, mostBlue, amount),
  );
  const coloured = mostBlue + blackBesideBlue;
  return {
    blue: coloured - mostBlack,
    black: blackBesideBlue,
    either: mostBlue + mostBlack - coloured,
    colourless: total - coloured,
  };
}

const lineCreature = (
  game: CedhGaleGame,
  creature: Permanent,
): LineCreature => ({
  name: isLineCard(creature.card.name)
    ? creature.card.name
    : 'Another creature',
  isToken: creature.token,
  isTapped: creature.tapped,
  isUndying: game.hasOwnKeyword(creature, 'undying'),
  hasPlusOneCounter: creature.counters > 0,
});

function canAttackWithGale(game: CedhGaleGame, main2: boolean): boolean {
  const gale = game.findPermanent(GALE);
  return !main2 && !!gale && !gale.tapped && !gale.sick;
}

/** The commanders we can still cast for their printed cost. */
function commandersWithoutTax(game: CedhGaleGame): LineCardName[] {
  return game.command
    .filter(
      (commander) =>
        game.commanderCost(commander, commander.cost).manaValue ===
        commander.manaValue,
    )
    .map((commander) => commander.name)
    .filter(isLineCard);
}

const isLandThatTapsACreature = (permanent: Permanent): boolean =>
  LANDS_THAT_TAP_A_CREATURE.includes(permanent.card.name);

/** The untapped permanents that can tap Gale, kept for it when Haunted One is (or can be) out. */
function tapOutletsForGale(game: CedhGaleGame): Permanent[] {
  const mayGiveUndying =
    game.isOnBattlefield(HAUNTED_ONE) ||
    game.command.some((commander) => commander.name === HAUNTED_ONE);
  return mayGiveUndying
    ? game.battlefield.filter(
        (permanent) =>
          !permanent.tapped &&
          (permanent.card.name === SPRINGLEAF_DRUM ||
            isLandThatTapsACreature(permanent)),
      )
    : [];
}

/** Runs `action` with these permanents tapped, so no payment uses them; the ones still kept are untapped after. */
function keeping<Result>(kept: Permanent[], action: () => Result): Result {
  for (const permanent of kept) permanent.tapped = true;
  try {
    return action();
  } finally {
    for (const permanent of kept) permanent.tapped = false;
  }
}

/** The generic mana this spell costs more or less than printed now. (Both have {2} in their cost to take off.) */
const costChangeOf = (game: CedhGaleGame, cardName: string): number => {
  const spell = C.get(cardName);
  return game.effectiveCost(spell).generic - spell.cost.generic;
};

function lineStateOf(
  game: CedhGaleGame,
  main2: boolean,
  isDoomsdayLine = false,
): LineState {
  const tapOutlets = tapOutletsForGale(game);
  const landCount = tapOutlets.filter(isLandThatTapsACreature).length;
  return {
    mana: keeping(tapOutlets, () => manaAvailable(game)),
    life: game.myLife,
    hand: lineCardsAmong(cardsStaxAllows(game, game.hand), isDoomsdayLine),
    graveyard: lineCardsAmong(
      cardsStaxAllows(game, game.graveyard),
      isDoomsdayLine,
    ),
    // (an opponent's Opposition Agent takes what we find: no tutor helps)
    library: game.isSearchTakenByOpponent()
      ? []
      : lineCardsAmong(cardsStaxAllows(game, game.library), isDoomsdayLine),
    command: commandersWithoutTax(game),
    creatures: game.creatures().map((creature) => lineCreature(game, creature)),
    isHauntedOneOut: game.isOnBattlefield(HAUNTED_ONE),
    canGaleAttack: canAttackWithGale(game, main2),
    tapsForManaLeft: tapOutlets.length - landCount,
    landsThatTapGaleLeft: landCount,
    graveyardSizeAtStart: game.graveyard.length,
    instantOrSorceryCostChange: costChangeOf(game, 'Saw in Half'),
    otherSpellCostChange: costChangeOf(game, 'Spellseeker'),
    manaValueSacrificed: 0,
    landsToSacrifice: game.landsOnBattlefield().length,
    isCastingOnlyFromHand: game.mayFaceStax && isCastingOnlyFromHand(game),
    isLibraryExiled: game.library.length === 0,
    topOfLibrary: null,
    pile: null,
    blueDevotion: devotionToBlue(game),
    isWon: false,
  };
}

// ================================================================ the candidate
/** Blue and colourless cards that start a line (a draw spell or another creature alone starts none). */
const STARTS_A_LINE_WITHOUT_BLACK: LineCardName[] = [
  'Spellseeker',
  'Mystical Tutor',
  'Solve the Equation',
  'Muddle the Mixture',
  ...WIZARDCYCLING_TUTORS,
];
/** A card in hand that can start a line. */
const canStartALine = (state: LineState): boolean =>
  state.hand.some((name) => LINE_CARDS[name].black > 0) ||
  state.hand.some((name) => STARTS_A_LINE_WITHOUT_BLACK.includes(name)) ||
  state.pile !== null;

/** Can we cast Doomsday now: from hand, or from the graveyard with Gale's trigger? */
const canCastDoomsday = (game: CedhGaleGame): boolean =>
  game.hand.some((card) => card.name === DOOMSDAY) ||
  (game.isGaleOut() && game.graveyard.some((card) => card.name === DOOMSDAY));

/** A line without Doomsday first: it costs half our life, and all of the library when the win is stopped. */
function winningLine(game: CedhGaleGame, main2: boolean): LineMove[] | null {
  if (!game.canCastSpells()) return null; // (an opponent's Silence)
  const mostPositions = game.config.line_search_positions as number;
  const line = rememberedSearch(lineStateOf(game, main2), mostPositions);
  return line || !canCastDoomsday(game)
    ? line
    : rememberedSearch(lineStateOf(game, main2, true), mostPositions);
}

function rememberedSearch(
  state: LineState,
  mostPositions: number,
): LineMove[] | null {
  if (!mostPositions) return null;
  const { blue, black, either, colourless } = state.mana;
  if (blue + black + either + colourless < LEAST_MANA_FOR_A_LINE) return null;
  if (!canStartALine(state)) return null;
  const key = `${lineStateKey(state)}|${state.library.slice().sort().join()}|${state.graveyardSizeAtStart >= 7}|${mostPositions}${doomsdayKey(state)}`;
  const remembered = rememberedLines.get(key);
  if (remembered !== undefined) return remembered;
  if (rememberedLines.size >= MOST_LINES_REMEMBERED) rememberedLines.clear();
  const { moves } = searchWinningLine(state, mostPositions);
  rememberedLines.set(key, moves);
  return moves;
}

/** What only a line with Doomsday depends on. */
const doomsdayKey = (state: LineState): string =>
  state.pile || [...state.hand, ...state.graveyard].includes(DOOMSDAY)
    ? `|Doomsday${state.blueDevotion}`
    : '';

const isExiler = (move: LineMove): boolean =>
  LIBRARY_EXILERS.includes(move.card);

/** Only the exiler and Oracle are left to cast: the engine's own candidate does it better (Oracle first). */
const isEngineOracleLine = (moves: LineMove[]): boolean =>
  moves.length === 2 &&
  isExiler(moves[0]) &&
  moves[0].choices.length === 0 &&
  moves[1].card === THASSAS_ORACLE;

/** The line that wins this turn, as a candidate (none when the search finds none). */
export function winningLineCandidates(
  game: CedhGaleGame,
  main2: boolean,
): Candidate[] {
  return lineCandidates(game, winningLine(game, main2));
}

/** The same with a Doomsday pile in the library, whose cards we know (from the top). */
export function winningLineCandidatesWithPile(
  game: CedhGaleGame,
  pile: CardDef[],
): Candidate[] {
  const state: LineState = {
    ...lineStateOf(game, true, true),
    pile: pile.map((card) => (isLineCard(card.name) ? card.name : FILLER)),
  };
  const mostPositions = game.config.line_search_positions as number;
  return lineCandidates(game, rememberedSearch(state, mostPositions));
}

function lineCandidates(
  game: CedhGaleGame,
  moves: LineMove[] | null,
): Candidate[] {
  if (!moves?.length || isEngineOracleLine(moves)) return [];
  return [
    {
      score: LINE_SCORE,
      cost: new Cost(),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => playLine(game, moves),
    },
  ];
}

// ================================================================ looking ahead: is a line within reach?
/** Our position as our next turn begins, if nothing changes but one more land (when we hold one). */
function lineStateNextTurn(
  game: CedhGaleGame,
  isDoomsdayLine = false,
): LineState {
  const tappedNow = game.battlefield.filter((permanent) => permanent.tapped);
  for (const permanent of tappedNow) permanent.tapped = false;
  const poolNow = game.pool;
  game.pool = emptyPool();
  const state = lineStateOf(game, false, isDoomsdayLine);
  game.pool = poolNow;
  for (const permanent of tappedNow) permanent.tapped = true;
  // (a fetch land finds nothing in a Doomsday pile)
  const givesMana = (card: CardDef) =>
    card.land !== null && !(isDoomsdayLine && card.land.special === 'fetch');
  if (game.hand.some(givesMana)) state.mana.either += 1;
  state.canGaleAttack = game.isGaleOut();
  for (const creature of state.creatures) creature.isUndying = false;
  return state;
}

/** Could we win next turn with what we have (the opponents do nothing)? */
export function hasLineNextTurn(game: CedhGaleGame): boolean {
  const mostPositions = game.config.line_look_ahead_positions as number;
  return !!rememberedSearch(lineStateNextTurn(game), mostPositions)?.length;
}

/** The pile (top first) for a Doomsday we cast now to win next turn, by the line that casts the least mana then; null
 *  when none wins. With Scion of Halaster's draw one of the top two cards is binned: a filler goes on top for it. */
export function pileToWinNextTurn(
  game: CedhGaleGame,
  isScionDrawActive: boolean,
): LineCardName[] | null {
  const now = lineStateNextTurn(game, true);
  const life = Math.floor(now.life / 2);
  if (life <= 0) return null;
  const hand = now.hand.filter((name) => name !== DOOMSDAY);
  const withPile = withNewPile({ ...now, life, hand });
  const mostPositions = game.config.line_look_ahead_positions as number;
  let best: { pile: LineCardName[]; mana: number } | null = null;
  const atDrawStep = isScionDrawActive
    ? binTopOfPile(withPile).map((outcome) => outcome.state)
    : [withPile];
  for (const drawn of atDrawStep.flatMap(drawFromPile)) {
    const moves = rememberedSearch(drawn.state, mostPositions);
    if (!moves) continue;
    const mana = moves.reduce(
      (total, move) => total + manaSpentOn(move.card),
      0,
    );
    if (best && best.mana <= mana) continue;
    best = {
      pile: [
        ...(isScionDrawActive ? [FILLER] : []),
        ...drawn.choices.map((choice) => choice.card),
        ...cardsTakenFromThePile(moves),
      ],
      mana,
    };
  }
  return best?.pile ?? null;
}

/** The cards the line draws or finds, in order (they are still in its moves: it has no Doomsday to plan them for). */
const cardsTakenFromThePile = (moves: LineMove[]): LineCardName[] =>
  moves
    .flatMap((move) => move.choices)
    .filter((choice) => choice.kind === 'draw' || choice.kind === 'find')
    .map((choice) => choice.card);

const manaSpentOn = (name: LineCardName): number =>
  LINE_CARDS[name].generic + LINE_CARDS[name].blue + LINE_CARDS[name].black;

/** The card among these that a tutor should take because it wins this turn, else next turn; null when none does, or
 *  when we win without it (the tutor then finds protection). A missing piece of the Oracle line goes first: it makes
 *  the shortest line. */
export function cardThatMakesALine(
  game: CedhGaleGame,
  candidates: CardDef[],
  toTop: boolean,
): CardDef | null {
  const mostPositions = game.config.line_look_ahead_positions as number;
  if (!mostPositions) return null;
  const missingPieces = game.winPiecesMissing();
  const isMissingPiece = (card: CardDef) => missingPieces.includes(card.name);
  const known = candidates.filter(
    (card) =>
      isLineCard(card.name) &&
      !isDoomsdayLineCard(card.name) &&
      !TUTORS_ONLY_FROM_HAND.includes(card.name),
  );
  const lineCards = [
    ...known.filter(isMissingPiece),
    ...known.filter((card) => !isMissingPiece(card)),
  ];
  const wins = (state: LineState) =>
    !!rememberedSearch(state, mostPositions)?.length;
  const winnerFrom = (state: LineState, isDrawnByThen: boolean) =>
    lineCards.find((card) =>
      wins(withCardFound(state, card.name as LineCardName, isDrawnByThen)),
    ) ?? null;

  const now = lineStateOf(game, true);
  if (wins(now)) return null;
  const winnerNow = winnerFrom(now, !toTop);
  if (winnerNow) return winnerNow;
  const nextTurn = lineStateNextTurn(game);
  return wins(nextTurn) ? null : winnerFrom(nextTurn, true);
}

/** The position with this card found: in hand, or still on top of the library for a spell that draws. */
function withCardFound(
  state: LineState,
  name: LineCardName,
  isInHand: boolean,
): LineState {
  if (!isInHand) return { ...state, topOfLibrary: name };
  const library = state.library.filter((other) => other !== name);
  return { ...state, hand: [...state.hand, name], library };
}

/** Would playing this land (now) let us win this turn? */
export function isLandForALine(game: CedhGaleGame, land: CardDef): boolean {
  if (!game.config.line_look_ahead_positions || !game.hand.includes(land))
    return false;
  const copy = game.clone();
  copy.verbose = false;
  copy.inRollout = true;
  playLandCard(copy, land, 'hand');
  return !!winningLine(copy, false)?.length;
}

// ================================================================ playing it
/** Plays the moves until the win, the attack, or a move that didn't go as planned (a counterspell). */
function playLine(game: CedhGaleGame, moves: LineMove[]): boolean {
  game.say(`Winning line: ${moves.map(describeMove).join(', ')}`);
  game.winCommittedOnTurn = game.turn;
  const tapOutlets = tapOutletsForGale(game);
  let isAsPlanned = true;
  keeping(tapOutlets, () => {
    for (let i = 0; i < moves.length; i++) {
      if (moves[i].kind === 'attack with Gale') {
        game.attackWithGaleOnTurn = game.turn;
        return;
      }
      if (isEngineOracleLine(moves.slice(i))) {
        // (the engine's candidate casts these two, but only when both can be paid)
        isAsPlanned = canPayForOracleAndExiler(game, moves[i].card);
        return;
      }
      tapColourlessSourcesFor(game, moves.slice(i));
      isAsPlanned = playMove(game, moves[i], moves.slice(i + 1), tapOutlets);
      if (!isAsPlanned || game.died || game.hasWon()) return;
    }
  });
  // (a copy of the game that tries the line: nobody answers there, so the plan was wrong)
  return isAsPlanned || !game.inRollout;
}

function canPayForOracleAndExiler(
  game: CedhGaleGame,
  exilerName: LineCardName,
): boolean {
  const oracle = game.oracleInHand();
  const exiler = game.hand.find((card) => card.name === exilerName);
  return (
    !!oracle &&
    !!exiler &&
    game.canPay(
      game.effectiveCost(exiler).plus(game.effectiveCost(oracle)),
      true,
    )
  );
}

/** A payment takes what floats in the pool first: Grim Tutor's {1} would take a ritual's {B} while Sol Ring stands
 *  untapped, and the line runs out of black. So with a ritual's mana in the pool, the sources that make only {C} are
 *  tapped for the generic costs still to come. */
function tapColourlessSourcesFor(
  game: CedhGaleGame,
  movesLeft: LineMove[],
): void {
  if (game.pool.B + game.pool.U === 0) return;
  let genericLeft = 0;
  for (const move of movesLeft) {
    if (move.kind === 'attack with Gale') break;
    if (move.kind !== 'cast' && move.kind !== 'discard to find') continue;
    genericLeft += LINE_CARDS[move.card].generic;
    for (const choice of move.choices)
      if (choice.kind === 'recast')
        genericLeft += LINE_CARDS[choice.card].generic;
  }
  for (const source of game.battlefield) {
    if (game.pool.C >= genericLeft) return;
    const makesColourlessOnly = /^C\d*$/.test(
      game.manaSourceKind(source) ?? '',
    );
    if (source.tapped || !makesColourlessOnly) continue;
    game.tap(source, 'N');
    game.loseLife(game.painTaps); // (Ancient Tomb's damage)
    game.painTaps = 0;
    rulesOf(source.card)?.onTappedForMana?.(game, source);
  }
}

const describeMove = (move: LineMove): string =>
  move.kind === 'cast' || move.kind === 'discard to find'
    ? move.card
    : move.kind;

function playMove(
  game: CedhGaleGame,
  move: LineMove,
  movesAfter: LineMove[],
  tapOutlets: Permanent[],
): boolean {
  if (move.kind !== 'cast' && move.kind !== 'discard to find')
    return tapOutlet(game, move, movesAfter, tapOutlets);
  game.plannedChoices = move.choices.slice();
  try {
    const isDone =
      move.kind === 'cast'
        ? castPlanned(game, move)
        : discardPlanned(game, move);
    return isDone && game.plannedChoices.length === 0;
  } finally {
    game.plannedChoices = null;
    game.permanentChosenForSpell = null;
  }
}

/** Transmute or wizardcycling. */
function discardPlanned(game: CedhGaleGame, move: LineMove): boolean {
  const card = game.hand.find((held) => held.name === move.card);
  if (!card) return false;
  return WIZARDCYCLING_TUTORS.includes(move.card)
    ? game.wizardcycle(card)
    : game.transmute(card);
}

function castPlanned(game: CedhGaleGame, move: LineMove): boolean {
  const commander = game.command.find((card) => card.name === move.card);
  if (commander) return game.castPermanent(commander, true);
  const card = game.hand.find((held) => held.name === move.card);
  if (!card) return false;
  const bringsOracle = move.choices.some(
    (choice) => choice.kind === 'reanimate' && choice.card === THASSAS_ORACLE,
  );
  game.oracleCameBy = bringsOracle ? 'reanimate' : 'cast';
  if (card.name === 'Wishclaw Talisman') return game.wishclaw(card);
  if (!card.isInstantOrSorcery) return game.castPermanent(card);
  if (card.name !== 'Saw in Half') return game.castInstantOrSorcery(card);
  const target = game.takePlannedCreature('sacrifice');
  return !!target && game.castInstantOrSorceryChoosing(card, target);
}

/** Springleaf Drum or a land whose cost taps Gale; the mana is blue when the line still needs blue, else black. Such a
 *  land can also just make {C}. */
function tapOutlet(
  game: CedhGaleGame,
  move: LineMove,
  movesAfter: LineMove[],
  tapOutlets: Permanent[],
): boolean {
  const isLandMove = move.kind !== 'tap Gale';
  const index = tapOutlets.findIndex(
    (outlet) => isLandThatTapsACreature(outlet) === isLandMove,
  );
  if (index < 0) return false;
  // (it stays tapped: no longer one of the kept ones)
  tapOutlets.splice(index, 1);
  if (move.kind === 'tap that land for {C}') {
    game.pool.C += 1;
    return true;
  }
  const gale = game.findPermanent(GALE);
  if (!gale || gale.tapped) return false;
  const needsBlue = movesAfter.some((move) => LINE_CARDS[move.card].blue > 0);
  game.tapAsCost(gale);
  game.pool[needsBlue ? 'U' : 'B'] += 1;
  game.runBecameTappedTriggers();
  return true;
}
