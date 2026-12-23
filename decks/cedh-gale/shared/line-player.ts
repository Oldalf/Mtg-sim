/**
 * Plays the winning lines the search finds (line-search.ts): reads our position for it, offers the line as a candidate
 * and carries out its moves. While a move is carried out, the engine's questions (which card to tutor, to sacrifice, to
 * recast with Gale) are answered from the plan: CedhGaleGame.takePlannedChoice.
 *
 * A line that needs Gale to attack stops there: we attack with Gale, and the second main phase searches again.
 */
import * as C from '../../../engine/cards/cards';
import { CardDef, Cost } from '../../../engine/cards/cards';
import {
  Candidate,
  emptyPool,
  Permanent,
} from '../../../engine/game/game-types';
import { isCastingOnlyFromHand } from '../../../engine/game/stax-effects';
import { playLandCard } from '../../../engine/game/land-play';
import {
  COMBO_SCORE,
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { GALE } from './cards';
import type { CedhGaleGame } from './game';
import {
  isLineCard,
  LINE_CARDS,
  LineCardName,
  LineCreature,
  LineMana,
  LineMove,
  LineState,
} from './line-cards';
import { lineStateKey, searchWinningLine } from './line-search';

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
const lineCardsAmong = (cards: CardDef[]): LineCardName[] =>
  cards.map((card) => card.name).filter(isLineCard);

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

function lineStateOf(game: CedhGaleGame, main2: boolean): LineState {
  const tapOutlets = tapOutletsForGale(game);
  const landCount = tapOutlets.filter(isLandThatTapsACreature).length;
  return {
    mana: keeping(tapOutlets, () => manaAvailable(game)),
    life: game.myLife,
    hand: lineCardsAmong(game.hand),
    graveyard: lineCardsAmong(game.graveyard),
    // (an opponent's Opposition Agent takes what we find: no tutor helps)
    library: game.isSearchTakenByOpponent() ? [] : lineCardsAmong(game.library),
    command: commandersWithoutTax(game),
    creatures: game.creatures().map((creature) => lineCreature(game, creature)),
    isHauntedOneOut: game.isOnBattlefield(HAUNTED_ONE),
    canGaleAttack: canAttackWithGale(game, main2),
    tapsForManaLeft: tapOutlets.length - landCount,
    landsThatTapGaleLeft: landCount,
    graveyardSizeAtStart: game.graveyard.length,
    instantOrSorceryCostChange: costChangeOf(game, 'Saw in Half'),
    otherSpellCostChange: costChangeOf(game, 'Spellseeker'),
    isCastingOnlyFromHand: game.mayFaceStax && isCastingOnlyFromHand(game),
    isLibraryExiled: game.library.length === 0,
    topOfLibrary: null,
    isWon: false,
  };
}

// ================================================================ the candidate
/** A card in hand that can start a line: any spell of the lines (a creature or a draw spell alone starts none). */
const canStartALine = (state: LineState): boolean =>
  state.hand.some((name) => LINE_CARDS[name].black > 0) ||
  state.hand.includes('Spellseeker');

function winningLine(game: CedhGaleGame, main2: boolean): LineMove[] | null {
  return rememberedSearch(
    lineStateOf(game, main2),
    game.config.line_search_positions as number,
  );
}

function rememberedSearch(
  state: LineState,
  mostPositions: number,
): LineMove[] | null {
  if (!mostPositions) return null;
  const { blue, black, either, colourless } = state.mana;
  if (blue + black + either + colourless < LEAST_MANA_FOR_A_LINE) return null;
  if (!canStartALine(state)) return null;
  const key = `${lineStateKey(state)}|${state.library.slice().sort().join()}|${state.graveyardSizeAtStart >= 7}|${mostPositions}`;
  const remembered = rememberedLines.get(key);
  if (remembered !== undefined) return remembered;
  if (rememberedLines.size >= MOST_LINES_REMEMBERED) rememberedLines.clear();
  const { moves } = searchWinningLine(state, mostPositions);
  rememberedLines.set(key, moves);
  return moves;
}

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
  const moves = winningLine(game, main2);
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
function lineStateNextTurn(game: CedhGaleGame): LineState {
  const tappedNow = game.battlefield.filter((permanent) => permanent.tapped);
  for (const permanent of tappedNow) permanent.tapped = false;
  const poolNow = game.pool;
  game.pool = emptyPool();
  const state = lineStateOf(game, false);
  game.pool = poolNow;
  for (const permanent of tappedNow) permanent.tapped = true;
  if (game.hand.some((card) => card.land !== null)) state.mana.either += 1;
  state.canGaleAttack = game.isGaleOut();
  for (const creature of state.creatures) creature.isUndying = false;
  return state;
}

/** Could we win next turn with what we have (the opponents do nothing)? */
export function hasLineNextTurn(game: CedhGaleGame): boolean {
  const mostPositions = game.config.line_look_ahead_positions as number;
  return !!rememberedSearch(lineStateNextTurn(game), mostPositions)?.length;
}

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
  const missingPieces = game.oracleLinePiecesMissing();
  const isMissingPiece = (card: CardDef) => missingPieces.includes(card.name);
  const known = candidates.filter((card) => isLineCard(card.name));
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
      if (isEngineOracleLine(moves.slice(i))) return;
      isAsPlanned = playMove(game, moves[i], moves.slice(i + 1), tapOutlets);
      if (!isAsPlanned || game.died || game.hasWon()) return;
    }
  });
  // (a copy of the game that tries the line: nobody answers there, so the plan was wrong)
  return isAsPlanned || !game.inRollout;
}

const describeMove = (move: LineMove): string =>
  move.kind === 'cast' ? move.card : move.kind;

function playMove(
  game: CedhGaleGame,
  move: LineMove,
  movesAfter: LineMove[],
  tapOutlets: Permanent[],
): boolean {
  if (move.kind !== 'cast')
    return tapOutlet(game, move, movesAfter, tapOutlets);
  game.plannedChoices = move.choices.slice();
  try {
    return castPlanned(game, move) && game.plannedChoices.length === 0;
  } finally {
    game.plannedChoices = null;
    game.permanentChosenForSpell = null;
  }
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
