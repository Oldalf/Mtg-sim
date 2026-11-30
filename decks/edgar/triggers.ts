/** The triggers of Edgar's cards that are still the deck's own: Emeritus of Woe's prepared spell (the others are
 *  engine card rules: engine/card-rules/; Evereth's death: abilities.ts). */
import type { EdgarGame } from './game';
import { Permanent, Zone } from '../../engine/game/game-types';

/** The enter effects of Edgar's own cards, after the engine's (EdgarGame.onEnter). */
export function onPermanentEntered(
  game: EdgarGame,
  permanent: Permanent,
  from: Zone,
): void {
  const wasCast = from === 'hand' || from === 'command';
  if (permanent.card.name === 'Emeritus of Woe' && wasCast)
    game.prepared.add(permanent);
}
