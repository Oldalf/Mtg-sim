/**
 * A combo line as data (ROADMAP step 14.3): its pieces in the order the deck builds it, and what each one out is worth
 * to the planner. Shared code answers what a tutor should find next (nextPieceToFind) and how far the board is set up
 * (lineSetupValue), and, among several lines, which are closest (linesByFewestMissing). The planner's look-ahead games
 * don't play the combo, so without the setup value a piece is only its own card to them. The deck says which lines it
 * plays and when it wants a piece.
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from './game-core';
import type { Permanent } from './game-types';

export interface ComboPiece {
  /** The card's name, or what kind of card it is (a creature to sacrifice). */
  name: string;
  /** Is this card the piece? By default: the card of that name. */
  isPiece?: (card: CardDef) => boolean;
  /** What the planner's score adds while it is out, and every piece before it is too (lineSetupValue). */
  valueOut?: number;
}

export interface ComboLine {
  name: string;
  pieces: ComboPiece[];
}

export function isThePiece(piece: ComboPiece, card: CardDef): boolean {
  return piece.isPiece ? piece.isPiece(card) : card.name === piece.name;
}

/** The permanent of ours that is this piece, or undefined. */
export function pieceOut(
  game: GameCore,
  piece: ComboPiece,
): Permanent | undefined {
  return game.battlefield.find((permanent) =>
    isThePiece(piece, permanent.card),
  );
}

function isPieceOut(game: GameCore, piece: ComboPiece): boolean {
  return pieceOut(game, piece) !== undefined;
}

/** In hand, or exiled for us to play (Hoarding Broodlord's find). */
function isPieceFound(game: GameCore, piece: ComboPiece): boolean {
  return (
    game.hand.some((card) => isThePiece(piece, card)) ||
    game.playableExile.some((entry) => isThePiece(piece, entry.card))
  );
}

/** Have we got it: out, in hand or exiled for us to play? */
function hasPiece(game: GameCore, piece: ComboPiece): boolean {
  return isPieceOut(game, piece) || isPieceFound(game, piece);
}

/** The pieces neither out, in hand nor exiled for us to play, in the line's order. */
export function missingPieces(game: GameCore, line: ComboLine): ComboPiece[] {
  return line.pieces.filter((piece) => !hasPiece(game, piece));
}

const piecesGot = ({
  line,
  missing,
}: {
  line: ComboLine;
  missing: ComboPiece[];
}): number => line.pieces.length - missing.length;

/** The lines that still miss a piece, with those pieces: the fewest missing first, then the most pieces got, then in
 *  the order given. A line with every piece is left out (it either wins now or needs another line's piece). */
export function linesByFewestMissing(
  game: GameCore,
  lines: ComboLine[],
): { line: ComboLine; missing: ComboPiece[] }[] {
  return lines
    .map((line) => ({ line, missing: missingPieces(game, line) }))
    .filter(({ missing }) => missing.length > 0)
    .sort(
      (first, second) =>
        first.missing.length - second.missing.length ||
        piecesGot(second) - piecesGot(first),
    );
}

function isPieceInLibrary(game: GameCore, piece: ComboPiece): boolean {
  return game.library.some((card) => isThePiece(piece, card));
}

/** Can the line still happen: each piece on the battlefield, in our hand or in the library? */
export function canStillAssembleLine(game: GameCore, line: ComboLine): boolean {
  return line.pieces.every(
    (piece) => hasPiece(game, piece) || isPieceInLibrary(game, piece),
  );
}

/** The line's first missing piece, when it is in the library and the line can still happen: what a tutor should
 *  find. Null otherwise. */
export function nextPieceToFind(
  game: GameCore,
  line: ComboLine,
): ComboPiece | null {
  if (!canStillAssembleLine(game, line)) return null;
  const missing = missingPieces(game, line)[0];
  return missing && isPieceInLibrary(game, missing) ? missing : null;
}

/** How far the line is set up, for the planner's score: the values of its pieces out, in order, up to the first that
 *  is not (0 when the line can no longer happen). */
export function lineSetupValue(game: GameCore, line: ComboLine): number {
  if (!canStillAssembleLine(game, line)) return 0;
  let value = 0;
  for (const piece of line.pieces) {
    if (!isPieceOut(game, piece)) break;
    value += piece.valueOut ?? 0;
  }
  return value;
}
