import type { MerenGame } from './game';
import { CardDef } from '../../engine/cards/cards';
import { Permanent } from '../../engine/game/game-types';

// ---------------------------------------------------------------- actions
/** Victimize: the creature is sacrificed as part of the cast (not yet an engine rule: PLAN.md U1c task 7). */
export function sacrificeThenCast(
  game: MerenGame,
  card: CardDef,
  permanent: Permanent,
): boolean {
  if (
    !game.canPay(game.effectiveCost(card), card.isInstantOrSorcery) ||
    !game.battlefield.includes(permanent)
  )
    return false;
  game.sacrifice(permanent);
  return game.castInstantOrSorcery(card);
}
