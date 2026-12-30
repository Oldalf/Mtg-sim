/**
 * Searches this turn's winning line: mana (fast mana, rituals), tutors for the missing pieces and Underworld Breach
 * with escaped tutors, until one of the wins the engine knows can be paid for (oracleComboCandidates, a bargained
 * Beseech the Mirror). The primer's one-card wins are such lines: Ad Nauseam and Necropotence draw the cards, a line
 * turns them into the win. A deck adds moves of its own (win-line-deck.ts: Blue Farm's Intuition).
 *
 * Every move is played on a copy of the game, so the cards' rules, stax and payments are the engine's. The copy's
 * library is shuffled first: the search never knows what we would draw. Only tutors that put the card in hand count.
 * The line found is kept on the game (WinLineDeckGame.rememberedWinLine), so the planner's copies see the same candidate.
 */
import {
  BESEECH_THE_MIRROR,
  bargainedBeseechCandidates,
} from './bargained-beseech';
import type { WinLineDeckGame } from './win-line-deck';
import { CardDef, Cost } from '../cards/cards';
import { rulesOf } from '../card-rules/card-rules';
import { RITUALS } from '../cards/card-facts';
import { castWithBreachEscape, UNDERWORLD_BREACH } from './alternative-casts';
import { sacrificeDiamondForMana } from './breach-loop';
import { Candidate } from './game-types';
import {
  BREACH_LOOP_PIECES,
  COMBO_SCORE,
  LIONS_EYE_DIAMOND,
  REANIMATE,
  THASSAS_ORACLE,
  oracleComboCandidates,
} from './oracle-combo-deck';
import { Rng } from '../util/rng';

const WISHCLAW_TALISMAN = 'Wishclaw Talisman';

/** Positions tried before the search gives up. */
const MOST_POSITIONS = 250;
const MOST_MOVES = 11;
/** Fewer cards than this in graveyard and hand can't pay for a line's escapes. */
const CARDS_FOR_BREACH = 6;
/** The search has its own shuffle, so it changes nothing in the game's random numbers. */
const SHUFFLE_SEED = 1;

/** Thassa's Oracle and Demonic Consultation; Demonic Consultation and Beseech the Mirror; Underworld Breach and Brain
 *  Freeze. */
export const ORACLE_WIN_COST = '{U}{U}{B}';
/** Demonic Consultation and Reanimate, with Thassa's Oracle in our graveyard. */
export const REANIMATE_WIN_COST = '{B}{B}';
const BESEECH_WIN_COST = '{1}{B}{B}{B}{B}';
const BREACH_WIN_COST = '{2}{R}{U}';

/** In the order they are put out: the lands and Sol Ring pay for the next ones, Mox Opal wants artifacts out. */
const FREE_MANA = [
  'Lotus Petal',
  'Mox Diamond',
  'Mox Amber',
  'Sol Ring',
  'Mana Vault',
  'Grim Monolith',
  'Mox Opal',
];

export interface WinLineMove {
  kind:
    | 'free mana'
    | 'cast'
    | 'tutor'
    | 'escape tutor'
    | 'crack the Diamond'
    | 'own move'
    | 'win';
  card: string;
  /** The card a tutor finds, or the one an opponent gives us from a pile. */
  target?: string;
  /** The cards a pile is made of. */
  pile?: string[];
  /** The cards of a pile the opponent leaves us, when it is not one card (target): Gifts Ungiven. */
  keptCards?: string[];
}

/** The line found for a position, or null when there is none. */
export interface RememberedWinLine {
  position: string;
  moves: WinLineMove[] | null;
}

export function winLineCandidates(game: WinLineDeckGame): Candidate[] {
  const position = describePosition(game);
  if (game.rememberedWinLine?.position !== position) {
    // (the planner's copies look one play ahead: a search in each would be far too slow)
    if (game.inRollout) return [];
    game.rememberedWinLine = { position, moves: findWinLine(game) };
  }
  const moves = game.rememberedWinLine.moves;
  // (one move: the win itself, which the other candidates offer)
  if (!moves || moves.length < 2) return [];
  return [
    {
      score: COMBO_SCORE - 1,
      cost: new Cost(),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      winsTheGame: true,
      action: () => playLine(game, moves),
    },
  ];
}

/** Plays the moves until one fails (an opponent countered something). False when not even the first one worked. */
function playLine(game: WinLineDeckGame, moves: WinLineMove[]): boolean {
  game.isPlayingWinLine = true;
  try {
    for (const [index, move] of moves.entries())
      if (!playMove(game, move)) return index > 0;
    return true;
  } finally {
    game.isPlayingWinLine = false;
  }
}

/** The moves that win this turn from here, or null when the search finds none. */
export function findWinLine(game: WinLineDeckGame): WinLineMove[] | null {
  if (!isAWinWithinReach(game)) return null;
  const start = game.copyForSearch();
  start.isPlayingWinLine = true;
  start.rng = new Rng(SHUFFLE_SEED);
  start.rng.shuffle(start.library);
  /** The line found from each position (null: none, or still being searched). */
  const linesFound = new Map<string, WinLineMove[] | null>();
  const search = (
    position: WinLineDeckGame,
    movesLeft: number,
  ): WinLineMove[] | null => {
    const description = describePosition(position);
    const known = linesFound.get(description);
    if (known !== undefined) return known;
    if (linesFound.size >= MOST_POSITIONS) return null;
    linesFound.set(description, null);
    const line = searchMoves(position, movesLeft);
    linesFound.set(description, line);
    return line;
  };
  const searchMoves = (
    position: WinLineDeckGame,
    movesLeft: number,
  ): WinLineMove[] | null => {
    const win = winNow(position);
    if (win) return [win];
    if (movesLeft === 0) return null;
    for (const move of possibleMoves(position)) {
      const line = lineStartingWith(position, move, movesLeft);
      if (line) return line;
    }
    for (const choices of position.ownMovesOpponentsChoose()) {
      const line = lineWithEachOf(position, choices, movesLeft);
      if (line) return line;
    }
    return null;
  };
  const lineStartingWith = (
    position: WinLineDeckGame,
    move: WinLineMove,
    movesLeft: number,
  ): WinLineMove[] | null => {
    const next = position.copyForSearch();
    if (!playMove(next, move) || next.died) return null;
    const line = search(next, movesLeft - 1);
    return line && [move, ...line];
  };
  /** Each of the moves must win, as an opponent chooses one; it chooses the longest way to the win. */
  const lineWithEachOf = (
    position: WinLineDeckGame,
    choices: WinLineMove[],
    movesLeft: number,
  ): WinLineMove[] | null => {
    let longestLine: WinLineMove[] | null = null;
    for (const move of choices) {
      const line = lineStartingWith(position, move, movesLeft);
      if (!line) return null;
      if (line.length > (longestLine?.length ?? 0)) longestLine = line;
    }
    return longestLine;
  };
  return search(start, MOST_MOVES);
}

/** Cheap check first: some win line misses no more pieces than we have tutors for it. */
function isAWinWithinReach(game: WinLineDeckGame): boolean {
  const isTutorToHand = (card: CardDef) =>
    game.winLineCards.tutorsToHand.includes(card.name);
  const tutorsInHand = game.hand.filter(isTutorToHand).length;
  const escapableTutors = game.hasBreach()
    ? game.graveyard.filter(isTutorToHand).length
    : 0;
  const fewestMissing = Math.min(
    game.countOraclePiecesMissing(),
    game.breachLoopPiecesMissing().length,
  );
  return (
    fewestMissing <= tutorsInHand + escapableTutors ||
    game.isOwnWinLineInReach(tutorsInHand)
  );
}

function possibleMoves(game: WinLineDeckGame): WinLineMove[] {
  const { tutorsToHand, manaCards } = game.winLineCards;
  const moves: WinLineMove[] = [];
  const isBreachOut = game.isOnBattlefield(UNDERWORLD_BREACH);
  const namesInHand = new Set(game.hand.map((card) => card.name));
  if (game.hand.some((card) => isFreeMana(game, card)))
    // (never worth waiting with: the only move, so the search doesn't try every order)
    return [{ kind: 'free mana', card: '' }];
  for (const name of namesInHand)
    if (manaCards.includes(name) || RITUALS.has(name))
      moves.push({ kind: 'cast', card: name });
  const targets = [...piecesWorthFinding(game), ...game.ownTutorTargets()];
  for (const name of namesInHand)
    if (tutorsToHand.includes(name))
      for (const target of targets)
        moves.push({ kind: 'tutor', card: name, target });
  if (
    namesInHand.has(UNDERWORLD_BREACH) &&
    game.graveyard.length + game.hand.length >= CARDS_FOR_BREACH
  )
    moves.push({ kind: 'cast', card: UNDERWORLD_BREACH });
  moves.push(...game.ownWinLineMoves());
  if (isBreachOut) {
    const tutorsInGraveyard = new Set(
      game.graveyard
        .map((card) => card.name)
        .filter((name) => tutorsToHand.includes(name)),
    );
    for (const name of tutorsInGraveyard)
      for (const target of targets)
        moves.push({ kind: 'escape tutor', card: name, target });
    if (!game.breachLoopPiecesMissing().includes(LIONS_EYE_DIAMOND))
      moves.push({ kind: 'crack the Diamond', card: LIONS_EYE_DIAMOND });
  }
  return moves;
}

/** Mana rocks that give at least the mana they cost, at once. */
function isFreeMana(game: WinLineDeckGame, card: CardDef): boolean {
  return (
    FREE_MANA.includes(card.name) &&
    game.canPay(game.effectiveCost(card), false) &&
    (card.name !== 'Mox Diamond' ||
      game.hand.some((other) => other.land !== null)) &&
    game.isSpellAllowedByStax(card, game.effectiveCost(card), true)
  );
}

function putOutFreeMana(game: WinLineDeckGame): boolean {
  let hasCastOne = false;
  for (const name of FREE_MANA) {
    const card = game.hand.find((other) => other.name === name);
    if (card && isFreeMana(game, card) && game.castPermanent(card))
      hasCastOne = true;
  }
  return hasCastOne;
}

/** The pieces of both win lines we miss and can still find in the library. */
export function piecesWorthFinding(game: WinLineDeckGame): string[] {
  const isOracleInGraveyard = game.graveyard.some(
    (card) => card.name === THASSAS_ORACLE,
  );
  const missing = [
    ...(isOracleInGraveyard && !game.hasOracle() ? [REANIMATE] : []),
    ...game.winPiecesMissing(),
    ...game.breachLoopPiecesMissing(),
  ];
  return missing.filter((name) =>
    game.library.some((card) => card.name === name),
  );
}

function playMove(game: WinLineDeckGame, move: WinLineMove): boolean {
  switch (move.kind) {
    case 'win':
      return playWin(game);
    case 'free mana':
      return putOutFreeMana(game);
    case 'crack the Diamond':
      return sacrificeDiamondForMana(game);
    case 'own move':
      return game.playOwnWinLineMove(move);
    case 'escape tutor': {
      const tutor = game.graveyard.find((card) => card.name === move.card);
      return (
        !!tutor && tutorFor(game, move, () => castWithBreachEscape(game, tutor))
      );
    }
    case 'tutor':
    case 'cast': {
      const card = game.hand.find((other) => other.name === move.card);
      if (!card) return false;
      if (isExiledForMana(card)) return castForMana(game, card);
      if (!game.canPay(game.effectiveCost(card), true)) return false;
      if (move.kind === 'tutor')
        setManaAsideForTheWin(game, card, move.target!);
      const cast = () =>
        card.name === WISHCLAW_TALISMAN
          ? game.wishclaw(card)
          : card.isInstantOrSorcery
            ? game.castInstantOrSorcery(card)
            : game.castPermanent(card);
      return move.kind === 'cast' ? cast() : tutorFor(game, move, cast);
    }
  }
}

/** Simian Spirit Guide: "Exile this card from your hand: add {R}". */
const isExiledForMana = (card: CardDef) =>
  !!rulesOf(card)?.handAbilities?.some((ability) => ability.name === 'mana');

/** A ritual cast from hand, or a Spirit Guide exiled for its mana. */
export function castForMana(game: WinLineDeckGame, card: CardDef): boolean {
  if (isExiledForMana(card)) return game.activateFromHand(card, 'mana');
  return (
    game.canPay(game.effectiveCost(card), true) &&
    game.castInstantOrSorcery(card)
  );
}

/** The mana for the tutor and for the win with the card it finds. */
function setManaAsideForTheWin(
  game: WinLineDeckGame,
  tutor: CardDef,
  target: string,
): void {
  const hasBeseechLeft = game.hand.some(
    (card) => card.name === BESEECH_THE_MIRROR && card !== tutor,
  );
  const isOracleReanimated =
    target === REANIMATE || game.reanimateForOracle() !== null;
  const oracleWinCosts = [
    ...(isOracleReanimated ? [REANIMATE_WIN_COST] : []),
    ...(hasBeseechLeft ? [BESEECH_WIN_COST] : []),
    ORACLE_WIN_COST,
  ];
  const ownWinCost = game.winCostWithOwnTarget(target);
  const winCosts = ownWinCost
    ? [ownWinCost]
    : BREACH_LOOP_PIECES.includes(target)
      ? [BREACH_WIN_COST]
      : oracleWinCosts;
  setManaAside(game, tutor, winCosts);
}

/** Taps the tutor's mana and the win's at once and keeps both in the pool, for the first win we have that much for:
 *  paid one after the other, the tutor could take the colours the win needs. */
export function setManaAside(
  game: WinLineDeckGame,
  tutor: CardDef,
  winCosts: string[],
): void {
  const tutorCost = game
    .effectiveCost(tutor)
    .plus(new Cost(tutor.name === WISHCLAW_TALISMAN ? 1 : 0));
  const totalCost = winCosts
    .map((winCost) => tutorCost.plus(Cost.parse(winCost)))
    .find((cost) => game.canPay(cost, true));
  if (!totalCost || !game.pay(totalCost, true)) return;
  game.pool.U += totalCost.blue;
  game.pool.B += totalCost.black;
  game.pool.R += totalCost.red;
  game.pool.W += totalCost.white;
  game.pool.C += totalCost.generic;
}

/** Casts a tutor for the move's target. False when the target did not reach our hand. */
function tutorFor(
  game: WinLineDeckGame,
  move: WinLineMove,
  cast: () => boolean,
): boolean {
  game.cardToTutorFor = move.target!;
  try {
    return (
      cast() !== false && game.hand.some((card) => card.name === move.target)
    );
  } finally {
    game.cardToTutorFor = null;
  }
}

function winCandidates(game: WinLineDeckGame): Candidate[] {
  return [
    ...oracleComboCandidates(game),
    ...bargainedBeseechCandidates(game),
  ].filter(
    (candidate) => candidate.winsTheGame && game.canPay(candidate.cost, true),
  );
}

function winNow(game: WinLineDeckGame): WinLineMove | null {
  const canWin = winCandidates(game).some((_, index) => {
    const copy = game.copyForSearch();
    return (
      winCandidates(copy)[index].action() !== false &&
      copy.hasWon() &&
      !copy.died
    );
  });
  return canWin ? { kind: 'win', card: '' } : null;
}

/** The first of the wins that works from here (tried on a copy, so one that falls short spends nothing). */
function playWin(game: WinLineDeckGame): boolean {
  for (const [index, candidate] of winCandidates(game).entries()) {
    const copy = game.copyForSearch();
    if (winCandidates(copy)[index].action() !== false && copy.hasWon())
      return candidate.action() !== false;
  }
  return false;
}

export function describePosition(game: WinLineDeckGame): string {
  const names = (cards: CardDef[]) =>
    cards
      .map((card) => card.name)
      .sort()
      .join();
  const battlefield = game.battlefield
    .map((permanent) =>
      // (an ability used this turn: Vivi Ornitier's mana doesn't tap her)
      [
        permanent.card.name,
        permanent.tapped ? '*' : '',
        ...permanent.usesThisTurn,
      ].join(' '),
    )
    .sort()
    .join();
  return [
    game.turn,
    game.myLife,
    JSON.stringify(game.pool),
    names(game.hand),
    battlefield,
    names(game.graveyard),
    // (an opponent can exile or mill a card that a remembered line searches for)
    game.library.length,
  ].join('|');
}
