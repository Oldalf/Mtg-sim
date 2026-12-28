/**
 * In our upkeep: an instant tutor puts the missing piece on top of the library, we draw it in the draw step and win
 * this turn. Only for a win found on a copy of the game: otherwise the tutor waits for the main phase.
 */
import type { WinLineDeckGame } from './win-line-deck';
import { findWinLine, piecesWorthFinding } from './win-line';
import { CardDef } from '../cards/cards';

/** The tutors that put a card on top of the library at instant speed. */
const INSTANT_TUTORS_TO_TOP = [
  'Vampiric Tutor',
  'Mystical Tutor',
  'Enlightened Tutor',
];

export function castUpkeepTutorForTheWin(game: WinLineDeckGame): void {
  if (game.skipsOurDrawStep()) return;
  const tutors = game.hand.filter((card) =>
    INSTANT_TUTORS_TO_TOP.includes(card.name),
  );
  if (!tutors.length || canWinWithoutTheTutor(game)) return;
  for (const tutor of tutors)
    for (const piece of piecesWorthFinding(game)) {
      const copy = game.copyForSearch();
      if (!tutorToTop(copy, tutor, piece)) continue;
      copy.draw(1);
      copy.playLand();
      if (findWinLine(copy) === null) continue;
      tutorToTop(game, tutor, piece);
      return;
    }
}

function canWinWithoutTheTutor(game: WinLineDeckGame): boolean {
  const copy = game.copyForSearch();
  copy.playLand();
  return findWinLine(copy) !== null;
}

/** False when the tutor could not be cast or did not put the piece on top. */
function tutorToTop(
  game: WinLineDeckGame,
  tutor: CardDef,
  piece: string,
): boolean {
  if (!game.canPay(game.effectiveCost(tutor), true)) return false;
  game.cardToTutorFor = piece;
  try {
    return game.castInstantOrSorcery(tutor) && game.library[0]?.name === piece;
  } finally {
    game.cardToTutorFor = null;
  }
}
