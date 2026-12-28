/**
 * The three cards Intuition searches for when it is part of a winning line (intuition-line.ts, intuition.ts). An opponent
 * chooses the card we get, so a pile is played only when a line wins with each of the three.
 *
 * The primer's pile without Underworld Breach: Breach, Lion's Eye Diamond, Sevinne's Reclamation. Given Breach, we
 * escape the Diamond; given Reclamation, it returns Breach; given the Diamond, its mana pays for Reclamation's
 * flashback, which returns both. Then Intuition is escaped for Brain Freeze.
 */
import { INTUITION, SEVINNES_RECLAMATION, TUTORS } from './cards';
import type { BlueFarmGame } from './game';
import { CardDef } from '../../engine/cards/cards';
import {
  canBeseechFor,
  castBeseechFor,
} from '../../engine/game/bargained-beseech';
import {
  UNDERWORLD_BREACH,
  castWithBreachEscape,
} from '../../engine/game/alternative-casts';
import {
  BRAIN_FREEZE,
  LIBRARY_EXILERS,
  LIONS_EYE_DIAMOND,
} from '../../engine/game/oracle-combo-deck';
import { sortAsc } from '../../engine/util/lists';

const PILE_SIZE = 3;
const PILE_WITHOUT_BREACH = [
  UNDERWORLD_BREACH,
  LIONS_EYE_DIAMOND,
  SEVINNES_RECLAMATION,
  BRAIN_FREEZE,
];
/** With Thassa's Oracle in hand: an exiler, or the tutor for one. */
const PILE_FOR_AN_EXILER = [...LIBRARY_EXILERS, 'Demonic Tutor'];

export interface PlannedIntuition {
  pile: string[];
  /** The card the opponent gives us. */
  gift: string;
}

/** The piles worth trying from this position. */
export function intuitionPiles(game: BlueFarmGame): string[][] {
  const isInLibrary = (name: string) =>
    game.library.some((card) => card.name === name);
  const piles = [
    game.hasBreach()
      ? withCardsToExile(game, game.breachLoopPiecesMissing())
      : PILE_WITHOUT_BREACH.filter(isInLibrary).slice(0, PILE_SIZE),
  ];
  if (game.oracleInHand() && !game.libraryExilerInHand())
    piles.push(PILE_FOR_AN_EXILER);
  return piles.filter(
    (pile) => pile.length === PILE_SIZE && pile.every(isInLibrary),
  );
}

/** The missing pieces of the Breach loop, filled up with the cards we want least: the loop exiles them. */
function withCardsToExile(
  game: BlueFarmGame,
  missingPieces: string[],
): string[] {
  if (!missingPieces.length) return [];
  const leastWantedNames = new Set(
    sortAsc(
      game.library.filter((card) => !missingPieces.includes(card.name)),
      (card) => game.discardValue(card),
    ).map((card) => card.name),
  );
  return [...missingPieces, ...leastWantedNames].slice(0, PILE_SIZE);
}

/** Is Intuition the card a tutor should find: both win lines miss more pieces than our tutors can find? Not with
 *  Gamble, which may discard it. */
export function isIntuitionWorthTutoring(game: BlueFarmGame): boolean {
  const otherTutorsInHand = game.hand.filter((card) =>
    TUTORS.includes(card.name),
  ).length;
  const fewestPiecesMissing = Math.min(
    game.countOraclePiecesMissing(),
    game.breachLoopPiecesMissing().length,
  );
  return (
    fewestPiecesMissing > 1 + otherTutorsInHand &&
    !game.hand.some((card) => card.name === INTUITION) &&
    game.instantOrSorceryBeingCast?.card.name !== 'Gamble' &&
    !game.isGraveyardReplacedByExile() &&
    intuitionPiles(game).length > 0
  );
}

/** Without Underworld Breach: with it, the loop's pieces are found one by one. */
export function canBeseechForIntuition(game: BlueFarmGame): boolean {
  return !game.hasBreach() && canBeseechFor(game, INTUITION);
}

/** Casts Intuition from hand, escapes it, or casts it with a bargained Beseech the Mirror, for this pile. False when the gift did not reach our hand. */
export function castIntuitionFor(
  game: BlueFarmGame,
  planned: PlannedIntuition,
): boolean {
  const isIntuition = (card: CardDef) => card.name === INTUITION;
  const inHand = game.hand.find(isIntuition);
  const inGraveyard = game.graveyard.find(isIntuition);
  game.plannedIntuition = planned;
  try {
    const wasCast = inHand
      ? game.castInstantOrSorcery(inHand)
      : inGraveyard && game.isOnBattlefield(UNDERWORLD_BREACH)
        ? castWithBreachEscape(game, inGraveyard)
        : canBeseechForIntuition(game) && castBeseechFor(game, INTUITION);
    return wasCast && game.hand.some((card) => card.name === planned.gift);
  } finally {
    game.plannedIntuition = null;
  }
}
