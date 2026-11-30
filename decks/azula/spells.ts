/** What Azula's own instants and sorceries do when they resolve (a copy resolves the same way). The engine resolves
 *  the ones it knows (Frantic Search, Snap, Waterlogged Teachings, Torment of Hailfire, the burn and draw spells:
 *  engine/card-rules/); the additional costs (a discard, an artifact) are paid when the card is cast (candidates.ts),
 *  so a copy doesn't pay them. */
import { SCARRING_MEMORIES } from './cards';
import type { AzulaGame } from './game';
import { CardDef } from '../../engine/cards/cards';

/** Resolves one of the deck's spells. Returns false if it isn't one. */
export function resolveAzulaSpell(game: AzulaGame, card: CardDef): boolean {
  switch (card.name) {
    case SCARRING_MEMORIES: {
      // (the sacrifice and the discard are not modelled)
      const target = game.chooseTargetOpponent();
      if (target !== null) game.opponentLosesLife(target, 3);
      return true;
    }
    default:
      return false;
  }
}
