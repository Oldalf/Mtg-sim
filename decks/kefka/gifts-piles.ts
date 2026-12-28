/**
 * The cards Gifts Ungiven searches for: in a winning line (gifts-line.ts, gifts-before-our-turn.ts) and otherwise.
 *
 * Of three or four cards an opponent bins two and we get the rest, so such a pile is part of a line only when the line
 * wins with every pair binned. Of one or two cards the opponent has no choice: they all go to our graveyard. With
 * Underworld Breach that is where the loop can use Lion's Eye Diamond and Brain Freeze; with Reanimate, where
 * Thassa's Oracle can be.
 */
import { COUNTERSPELLS, GIFTS_UNGIVEN } from './cards';
import type { KefkaGame } from './game';
import { CardDef } from '../../engine/cards/cards';
import {
  UNDERWORLD_BREACH,
  castWithBreachEscape,
} from '../../engine/game/alternative-casts';
import {
  canBeseechFor,
  castBeseechFor,
} from '../../engine/game/bargained-beseech';
import {
  BREACH_LOOP_PIECES,
  LIBRARY_EXILERS,
  REANIMATE,
  THASSAS_ORACLE,
} from '../../engine/game/oracle-combo-deck';

const LARGEST_PILE = 4;
const CARDS_BINNED = 2;
/** Beside the missing loop pieces: cheap spells that reach the graveyard and add mana or storm. */
const CARDS_THAT_FEED_THE_LOOP = [
  'Lotus Petal',
  'Dark Ritual',
  'Rite of Flame',
  'Gitaxian Probe',
  'Cabal Ritual',
];
/** Each finds a piece the turn we cast it, the cheapest first. */
const TUTORS_FOR_THIS_TURN = [
  'Demonic Tutor',
  'Wishclaw Talisman',
  'Diabolic Intent',
  'Beseech the Mirror',
];
/** Each finds a piece, the best first. */
const TUTORS_FOR_ANY_CARD = [
  'Demonic Tutor',
  'Vampiric Tutor',
  'Wishclaw Talisman',
  'Imperial Seal',
  'Beseech the Mirror',
  'Diabolic Intent',
];

export interface PlannedGifts {
  pile: string[];
  /** The cards the opponent leaves us (none of a pile of one or two). */
  keptCards: string[];
}

/** The piles worth trying in a winning line from this position. */
export function giftsPilesForAWin(game: KefkaGame): string[][] {
  const isInLibrary = (name: string) =>
    game.library.some((card) => card.name === name);
  const upToFour = (names: string[]) =>
    names.filter(isInLibrary).slice(0, LARGEST_PILE);
  const piles: string[][] = [];
  const missingLoopPieces = game.breachLoopPiecesMissing();
  if (game.hasBreach() && missingLoopPieces.every(isInLibrary))
    piles.push(
      missingLoopPieces,
      upToFour([...missingLoopPieces, ...CARDS_THAT_FEED_THE_LOOP]),
    );
  const holdsReanimate = game.hand.some((card) => card.name === REANIMATE);
  if (!game.hasOracle() && isInLibrary(THASSAS_ORACLE))
    piles.push(
      holdsReanimate
        ? [THASSAS_ORACLE]
        : upToFour([THASSAS_ORACLE, ...TUTORS_FOR_THIS_TURN]),
    );
  if (game.hasOracle() && !game.libraryExilerInHand())
    // (one exiler stays in the library for the tutor we are left with)
    piles.push(
      upToFour([
        ...LIBRARY_EXILERS.filter(isInLibrary).slice(0, 1),
        ...TUTORS_FOR_THIS_TURN,
      ]),
    );
  return piles.filter((pile) => pile.length > 0);
}

/** Every pair the opponent can bin, as what is left to us; the pair of the first two cards (the ones we want most)
 *  first, as it is the likeliest to stop the line. */
export function waysToSplit(pile: string[]): string[][] {
  if (pile.length <= CARDS_BINNED) return [[]];
  const keptCards: string[][] = [];
  for (let first = 0; first < pile.length; first++)
    for (let second = first + 1; second < pile.length; second++)
      keptCards.push(
        pile.filter((_name, index) => index !== first && index !== second),
      );
  return keptCards;
}

/** The names we want when no line wins, the best first (the opponent bins the first two). The combo's pieces only
 *  where a binned one is not lost. */
export function cardsWantedFromGifts(game: KefkaGame): string[] {
  const missingLoopPieces = game.breachLoopPiecesMissing();
  if (game.hasBreach() && missingLoopPieces.length > 0)
    return [...missingLoopPieces, ...TUTORS_FOR_ANY_CARD];
  // (one exiler stays in the library for the tutor we are left with)
  if (game.hasOracle() && !game.libraryExilerInHand())
    return [LIBRARY_EXILERS[0], ...TUTORS_FOR_ANY_CARD];
  if (game.isComboPieceMissing()) return TUTORS_FOR_ANY_CARD;
  return COUNTERSPELLS;
}

/** Can a card go into a pile that no line needs? Not one that is lost when the opponent bins it. */
export function isSafeToOffer(game: KefkaGame, card: CardDef): boolean {
  return (
    game.hasBreach() ||
    ![THASSAS_ORACLE, ...LIBRARY_EXILERS, ...BREACH_LOOP_PIECES].includes(
      card.name,
    )
  );
}

/** Underworld Breach and Gifts Ungiven find the rest of the loop together: the one of the two a tutor should find when
 *  we hold the other and both win lines miss two pieces or more. Null otherwise. */
export function missingHalfOfGiftsAndBreach(game: KefkaGame): string | null {
  const missingLoopPieces = game.breachLoopPiecesMissing();
  if (missingLoopPieces.length < 2 || game.countOraclePiecesMissing() < 2)
    return null;
  const holdsGifts = game.hand.some((card) => card.name === GIFTS_UNGIVEN);
  if (holdsGifts) return game.hasBreach() ? null : UNDERWORLD_BREACH;
  // (Gamble may discard the Gifts Ungiven it finds)
  const isGamble = game.instantOrSorceryBeingCast?.card.name === 'Gamble';
  return game.hasBreach() && !isGamble ? GIFTS_UNGIVEN : null;
}

/** Gifts Ungiven in hand, escaped with Underworld Breach out, or cast by a bargained Beseech the Mirror. */
export function canCastGifts(game: KefkaGame): boolean {
  const isGifts = (card: CardDef) => card.name === GIFTS_UNGIVEN;
  return (
    game.hand.some(isGifts) ||
    canBeseechFor(game, GIFTS_UNGIVEN) ||
    (game.isOnBattlefield(UNDERWORLD_BREACH) && game.graveyard.some(isGifts))
  );
}

/** Casts Gifts Ungiven for this pile. False when it was countered. */
export function castGiftsFor(game: KefkaGame, planned: PlannedGifts): boolean {
  const isGifts = (card: CardDef) => card.name === GIFTS_UNGIVEN;
  const inHand = game.hand.find(isGifts);
  const inGraveyard = game.graveyard.find(isGifts);
  game.plannedGifts = planned;
  try {
    const wasCast = inHand
      ? game.castInstantOrSorcery(inHand)
      : inGraveyard && game.isOnBattlefield(UNDERWORLD_BREACH)
        ? castWithBreachEscape(game, inGraveyard)
        : castBeseechFor(game, GIFTS_UNGIVEN);
    return (
      wasCast && !game.library.some((card) => planned.pile.includes(card.name))
    );
  } finally {
    game.plannedGifts = null;
  }
}
