/**
 * Searches this turn's winning line: mana (fast mana, rituals), tutors for the missing pieces and Underworld Breach
 * with escaped tutors, until one of the wins the engine knows can be paid for (oracleComboCandidates, a bargained
 * Beseech the Mirror). The primer's one-card wins are such lines: Ad Nauseam and Necropotence draw the cards, a line
 * turns them into the win.
 *
 * Every move is played on a copy of the game, so the cards' rules, stax and payments are the engine's. The copy's
 * library is shuffled first: the search never knows what we would draw. Only tutors that put the card in hand count.
 * The line found is kept on the game (BlueFarmGame.rememberedWinLine), so the planner's copies see the same candidate.
 */
import { bargainedBeseechCandidates } from './beseech';
import {
  BESEECH_THE_MIRROR,
  FAST_MANA,
  JESKAS_WILL,
  TUTORS_TO_HAND,
  WISHCLAW_TALISMAN,
} from './cards';
import type { BlueFarmGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { RITUALS } from '../../engine/cards/card-facts';
import {
  castWithBreachEscape,
  UNDERWORLD_BREACH,
} from '../../engine/game/alternative-casts';
import { sacrificeDiamondForMana } from '../../engine/game/breach-loop';
import { Candidate } from '../../engine/game/game-types';
import {
  BREACH_LOOP_PIECES,
  COMBO_SCORE,
  LIONS_EYE_DIAMOND,
  oracleComboCandidates,
} from '../../engine/game/oracle-combo-deck';
import { Rng } from '../../engine/util/rng';

/** Positions tried before the search gives up. */
const MOST_POSITIONS = 250;
const MOST_MOVES = 9;
/** Fewer cards than this in graveyard and hand can't pay for a line's escapes. */
const CARDS_FOR_BREACH = 6;
/** The search has its own shuffle, so it changes nothing in the game's random numbers. */
const SHUFFLE_SEED = 1;

/** Thassa's Oracle and Demonic Consultation; Demonic Consultation and Beseech the Mirror; Underworld Breach and Brain
 *  Freeze. */
const ORACLE_WIN_COST = '{U}{U}{B}';
const BESEECH_WIN_COST = '{1}{B}{B}{B}{B}';
const BREACH_WIN_COST = '{2}{R}{U}';

/** In the order they are put out: the lands and Sol Ring pay for the next ones, Mox Opal wants artifacts out. */
const FREE_MANA = [
  'Lotus Petal',
  'Mox Diamond',
  'Mox Amber',
  'Sol Ring',
  'Mana Vault',
  'Mox Opal',
];

export interface WinLineMove {
  kind:
    | 'free mana'
    | 'cast'
    | 'tutor'
    | 'escape tutor'
    | 'crack the Diamond'
    | 'win';
  card: string;
  /** The card a tutor finds. */
  target?: string;
}

/** The line found for a position, or null when there is none. */
export interface RememberedWinLine {
  position: string;
  moves: WinLineMove[] | null;
}

export function winLineCandidates(game: BlueFarmGame): Candidate[] {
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
function playLine(game: BlueFarmGame, moves: WinLineMove[]): boolean {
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
export function findWinLine(game: BlueFarmGame): WinLineMove[] | null {
  if (!isAWinWithinReach(game)) return null;
  const start = game.copyForSearch();
  start.isPlayingWinLine = true;
  start.rng = new Rng(SHUFFLE_SEED);
  start.rng.shuffle(start.library);
  const positionsSeen = new Set<string>();
  const search = (
    position: BlueFarmGame,
    movesMade: WinLineMove[],
  ): WinLineMove[] | null => {
    const description = describePosition(position);
    if (positionsSeen.has(description)) return null;
    if (positionsSeen.size >= MOST_POSITIONS) return null;
    positionsSeen.add(description);
    const win = winNow(position);
    if (win) return [...movesMade, win];
    if (movesMade.length >= MOST_MOVES) return null;
    for (const move of possibleMoves(position)) {
      const next = position.copyForSearch();
      if (!playMove(next, move) || next.died) continue;
      const line = search(next, [...movesMade, move]);
      if (line) return line;
    }
    return null;
  };
  return search(start, []);
}

/** Cheap check first: some win line misses no more pieces than we have tutors for it. */
function isAWinWithinReach(game: BlueFarmGame): boolean {
  const tutorsInHand = game.hand.filter(isTutorToHand).length;
  const escapableTutors = game.hasBreach()
    ? game.graveyard.filter(isTutorToHand).length
    : 0;
  const fewestMissing = Math.min(
    game.countOraclePiecesMissing(),
    game.breachLoopPiecesMissing().length,
  );
  return fewestMissing <= tutorsInHand + escapableTutors;
}

function isTutorToHand(card: CardDef): boolean {
  return TUTORS_TO_HAND.includes(card.name);
}

function possibleMoves(game: BlueFarmGame): WinLineMove[] {
  const moves: WinLineMove[] = [];
  const isBreachOut = game.isOnBattlefield(UNDERWORLD_BREACH);
  const namesInHand = new Set(game.hand.map((card) => card.name));
  if (game.hand.some((card) => isFreeMana(game, card)))
    // (never worth waiting with: the only move, so the search doesn't try every order)
    return [{ kind: 'free mana', card: '' }];
  for (const name of namesInHand)
    if (FAST_MANA.includes(name) || RITUALS.has(name) || name === JESKAS_WILL)
      moves.push({ kind: 'cast', card: name });
  const targets = piecesWorthFinding(game);
  for (const name of namesInHand)
    if (TUTORS_TO_HAND.includes(name))
      for (const target of targets)
        moves.push({ kind: 'tutor', card: name, target });
  if (
    namesInHand.has(UNDERWORLD_BREACH) &&
    game.graveyard.length + game.hand.length >= CARDS_FOR_BREACH
  )
    moves.push({ kind: 'cast', card: UNDERWORLD_BREACH });
  if (isBreachOut) {
    const tutorsInGraveyard = new Set(
      game.graveyard.filter(isTutorToHand).map((card) => card.name),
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
function isFreeMana(game: BlueFarmGame, card: CardDef): boolean {
  return (
    FREE_MANA.includes(card.name) &&
    game.canPay(game.effectiveCost(card), false) &&
    (card.name !== 'Mox Diamond' ||
      game.hand.some((other) => other.land !== null)) &&
    game.isSpellAllowedByStax(card, game.effectiveCost(card), true)
  );
}

function putOutFreeMana(game: BlueFarmGame): boolean {
  let hasCastOne = false;
  for (const name of FREE_MANA) {
    const card = game.hand.find((other) => other.name === name);
    if (card && isFreeMana(game, card) && game.castPermanent(card))
      hasCastOne = true;
  }
  return hasCastOne;
}

/** The pieces of both win lines we miss and can still find in the library. */
export function piecesWorthFinding(game: BlueFarmGame): string[] {
  const missing = [
    ...game.winPiecesMissing(),
    ...game.breachLoopPiecesMissing(),
  ];
  return missing.filter((name) =>
    game.library.some((card) => card.name === name),
  );
}

function playMove(game: BlueFarmGame, move: WinLineMove): boolean {
  switch (move.kind) {
    case 'win':
      return playWin(game);
    case 'free mana':
      return putOutFreeMana(game);
    case 'crack the Diamond':
      return sacrificeDiamondForMana(game);
    case 'escape tutor': {
      const tutor = game.graveyard.find((card) => card.name === move.card);
      return (
        !!tutor && tutorFor(game, move, () => castWithBreachEscape(game, tutor))
      );
    }
    case 'tutor':
    case 'cast': {
      const card = game.hand.find((other) => other.name === move.card);
      if (!card || !game.canPay(game.effectiveCost(card), true)) return false;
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

/** Taps the tutor's mana and the win's at once and keeps both in the pool, when we have that much: paid one after the
 *  other, the tutor could take the colours the win needs. */
function setManaAsideForTheWin(
  game: BlueFarmGame,
  tutor: CardDef,
  target: string,
): void {
  const tutorCost = game
    .effectiveCost(tutor)
    .plus(new Cost(tutor.name === WISHCLAW_TALISMAN ? 1 : 0));
  const hasBeseechLeft = game.hand.some(
    (card) => card.name === BESEECH_THE_MIRROR && card !== tutor,
  );
  const winCosts = BREACH_LOOP_PIECES.includes(target)
    ? [BREACH_WIN_COST]
    : hasBeseechLeft
      ? [BESEECH_WIN_COST, ORACLE_WIN_COST]
      : [ORACLE_WIN_COST];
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
  game: BlueFarmGame,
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

function winCandidates(game: BlueFarmGame): Candidate[] {
  return [
    ...oracleComboCandidates(game),
    ...bargainedBeseechCandidates(game),
  ].filter(
    (candidate) => candidate.winsTheGame && game.canPay(candidate.cost, true),
  );
}

function winNow(game: BlueFarmGame): WinLineMove | null {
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
function playWin(game: BlueFarmGame): boolean {
  for (const [index, candidate] of winCandidates(game).entries()) {
    const copy = game.copyForSearch();
    if (winCandidates(copy)[index].action() !== false && copy.hasWon())
      return candidate.action() !== false;
  }
  return false;
}

function describePosition(game: BlueFarmGame): string {
  const names = (cards: CardDef[]) =>
    cards
      .map((card) => card.name)
      .sort()
      .join();
  const battlefield = game.battlefield
    .map((permanent) => permanent.card.name + (permanent.tapped ? '*' : ''))
    .sort()
    .join();
  return [
    game.turn,
    game.myLife,
    JSON.stringify(game.pool),
    names(game.hand),
    battlefield,
    names(game.graveyard),
  ].join('|');
}
