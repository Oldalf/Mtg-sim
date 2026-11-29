/**
 * Mike's draws from an empty library (Laboratory Maniac and Jace win, Ormos takes counters, Living Conundrum skips
 * it, otherwise we lose: the empty-library row of U1b step 5a) and the --diag note of when the library ran out. The
 * draw replacements and "whenever you draw" triggers are the engine's (engine/card-rules/draw-triggers.ts).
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

/** A draw from an empty library. */
export function drawFromEmptyLibrary(game: MikeGame): void {
  if (game.milled) return; // we already won
  if (
    game.countOnBattlefield(LABORATORY_MANIAC) > 0 ||
    game.isOnBattlefield(JACE)
  ) {
    game.milled = true;
    game.winHow = 'mill';
    game.say('draw from an empty library: WIN');
  } else if (game.countOnBattlefield(ORMOS_ARCHIVE_KEEPER) > 0) {
    const permanent = game.battlefield.find(
      (candidate) => candidate.card.name === ORMOS_ARCHIVE_KEEPER,
    )!;
    permanent.counters += 5;
  } else if (game.isOnBattlefield(LIVING_CONUNDRUM)) {
    // the draw is skipped
  } else {
    game.died = true;
    game.say('draw from an empty library: we lose');
  }
}

/** For --diag: the turn our library first hit zero, and whether a win piece, Conundrum or Ormos was out. */
export function noteLibraryEmptied(game: MikeGame): void {
  if (game.library.length || game.emptiedTurn !== null) return;
  game.emptiedTurn = game.turn;
  game.emptiedSafe = game.isSafeToEmptyLibrary();
}
