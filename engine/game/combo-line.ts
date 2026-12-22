/**
 * A combo line as data (ROADMAP step 14.3): its pieces in the order the deck builds it, and what each one out is worth
 * to the planner. Shared code answers what a tutor should find next (nextPieceToFind) and how far the board is set up
 * (lineSetupValue): the planner's look-ahead games don't play the combo, so without the setup value a piece is only
 * its own card to them. The deck says which lines it plays and when it wants a piece.
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from './game-core';

export interface ComboPiece {
  /** The card's name, or what kind of card it is (a creature to sacrifice). */
  name: string;
  /** Is this card the piece? By default: the card of that name. */
  isPiece?: (card: CardDef) => boolean;
  /** What the planner's score adds while it is out, and every piece before it is too. */
  valueOut: number;
}

export interface ComboLine {
  name: string;
  pieces: ComboPiece[];
}

function isThePiece(piece: ComboPiece, card: CardDef): boolean {
  return piece.isPiece ? piece.isPiece(card) : card.name === piece.name;
}

function isPieceOut(game: GameCore, piece: ComboPiece): boolean {
  return game.battlefield.some((permanent) =>
    isThePiece(piece, permanent.card),
  );
}

function isPieceInHand(game: GameCore, piece: ComboPiece): boolean {
  return game.hand.some((card) => isThePiece(piece, card));
}

function isPieceInLibrary(game: GameCore, piece: ComboPiece): boolean {
  return game.library.some((card) => isThePiece(piece, card));
}

/** Can the line still happen: each piece on the battlefield, in our hand or in the library? */
export function canStillAssembleLine(game: GameCore, line: ComboLine): boolean {
  return line.pieces.every(
    (piece) =>
      isPieceOut(game, piece) ||
      isPieceInHand(game, piece) ||
      isPieceInLibrary(game, piece),
  );
}

/** The first piece neither out nor in hand, when it is in the library and the line can still happen: what a tutor
 *  should find. Null otherwise. */
export function nextPieceToFind(
  game: GameCore,
  line: ComboLine,
): ComboPiece | null {
  if (!canStillAssembleLine(game, line)) return null;
  const missing = line.pieces.find(
    (piece) => !isPieceOut(game, piece) && !isPieceInHand(game, piece),
  );
  return missing && isPieceInLibrary(game, missing) ? missing : null;
}

/** How far the line is set up, for the planner's score: the values of its pieces out, in order, up to the first that
 *  is not (0 when the line can no longer happen). */
export function lineSetupValue(game: GameCore, line: ComboLine): number {
  if (!canStillAssembleLine(game, line)) return 0;
  let value = 0;
  for (const piece of line.pieces) {
    if (!isPieceOut(game, piece)) break;
    value += piece.valueOut;
  }
  return value;
}
