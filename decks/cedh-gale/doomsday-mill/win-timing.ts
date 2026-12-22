/** When the Gale Doomsday deck goes for a win (the shared lines: ../shared/candidates.ts protectedWinLines). */
import type { GaleDoomsdayMillGame } from './game';

/** Held in a pod until a counterspell can back the win, or from go_unprotected_turn. */
export function isWinAllowedNow(game: GaleDoomsdayMillGame): boolean {
  if (!game.isPodGame() || game.areOpponentsLockedOutOfSpells()) return true;
  return (
    game.counterspellsWeCanCast().length > 0 ||
    game.turn >= (game.config.go_unprotected_turn as number)
  );
}
