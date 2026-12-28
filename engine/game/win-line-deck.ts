/**
 * An Oracle combo deck (oracle-combo-deck.ts) that searches this turn's winning line (win-line.ts): what the search
 * keeps on the game and asks the deck. Blue Farm and Kefka; the cEDH Gale decks have a search of their own.
 */
import { CardDef } from '../cards/cards';
import {
  LIBRARY_EXILERS,
  OracleComboDeckGame,
  THASSAS_ORACLE,
} from './oracle-combo-deck';
import type { RememberedWinLine, WinLineMove } from './win-line';

export interface WinLineCards {
  /** The tutors whose card we can cast the same turn. */
  tutorsToHand: readonly string[];
  /** Fast mana and spells that make mana (the rituals of card-facts.ts are always tried). */
  manaCards: readonly string[];
}

export abstract class WinLineDeckGame extends OracleComboDeckGame {
  abstract readonly winLineCards: WinLineCards;

  /** The winning line found for a position (win-line.ts). */
  rememberedWinLine: RememberedWinLine | null = null;
  /** A winning line may sacrifice a commander (Diabolic Intent): the game ends this turn. */
  isPlayingWinLine = false;
  /** The card the tutor being cast is for (the deck's tutorTarget returns it), or null: tutorTarget chooses. */
  cardToTutorFor: string | null = null;

  /** The pieces the Thassa's Oracle line misses: the Oracle, the exiler. */
  winPiecesMissing(): string[] {
    return [
      ...(this.hasOracle() ? [] : [THASSAS_ORACLE]),
      ...(this.libraryExilerInHand() ? [] : LIBRARY_EXILERS),
    ];
  }

  /** The same as a count: the exiler is one piece, either one does. */
  countOraclePiecesMissing(): number {
    return (this.hasOracle() ? 0 : 1) + (this.libraryExilerInHand() ? 0 : 1);
  }

  /** The card a planned tutor is for, when this search can find it. */
  plannedTutorTarget(allowed: (card: CardDef) => boolean): CardDef | null {
    return (
      this.library.find(
        (card) => card.name === this.cardToTutorFor && allowed(card),
      ) ?? null
    );
  }

  // ================================================================ a deck's own moves (Blue Farm: Intuition)
  /** Can a line with the deck's own moves win, with pieces missing that the tutors in hand can't find? */
  isOwnWinLineInReach(_tutorsInHand: number): boolean {
    return false;
  }
  ownWinLineMoves(): WinLineMove[] {
    return [];
  }
  /** Moves an opponent chooses between: each group is played only when every move of it wins. */
  ownMovesOpponentsChoose(): WinLineMove[][] {
    return [];
  }
  /** Cards that are no piece of the two win lines, but worth a tutor in a line. */
  ownTutorTargets(): string[] {
    return [];
  }
  /** The mana the win needs once a tutor found one of those. */
  winCostWithOwnTarget(_target: string): string | null {
    return null;
  }
  playOwnWinLineMove(_move: WinLineMove): boolean {
    return false;
  }
}
