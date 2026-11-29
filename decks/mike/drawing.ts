/**
 * Mike's order for the engine's draw rules (engine/card-rules/draw-triggers.ts): the draw triggers, and which card
 * replaces a draw from an empty library. And the --diag note of when the library ran out.
 */
import {
  JACE,
  LABORATORY_MANIAC,
  LIVING_CONUNDRUM,
  ORMOS_ARCHIVE_KEEPER,
  PSYCHOSIS_CRAWLER,
  CLINQUANT_SKYMAGE,
  ONEIROPHAGE,
  OMINOUS_SEAS,
  WIZARD_CLASS,
  EMRAKULS_MESSENGER,
  MISCHIEVOUS_MYSTIC,
  KRANG,
} from './cards';
import type { MikeGame } from './game';

/** The order Mike's draw triggers resolve in (MikeGame.orderSimultaneousTriggers). */
export const DRAW_TRIGGER_ORDER = [
  PSYCHOSIS_CRAWLER,
  CLINQUANT_SKYMAGE,
  ONEIROPHAGE,
  OMINOUS_SEAS,
  WIZARD_CLASS,
  EMRAKULS_MESSENGER,
  MISCHIEVOUS_MYSTIC,
  KRANG,
];

/** Which card replaces a draw from an empty library, first first (MikeGame.emptyLibraryReplacementToApply). */
export const EMPTY_LIBRARY_ORDER = [
  LABORATORY_MANIAC,
  JACE,
  ORMOS_ARCHIVE_KEEPER,
  LIVING_CONUNDRUM,
];

/** For --diag: the turn our library first hit zero, and whether a win piece, Conundrum or Ormos was out. */
export function noteLibraryEmptied(game: MikeGame): void {
  if (game.library.length || game.emptiedTurn !== null) return;
  game.emptiedTurn = game.turn;
  game.emptiedSafe = game.isSafeToEmptyLibrary();
}
