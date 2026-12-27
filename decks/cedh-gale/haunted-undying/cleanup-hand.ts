/** The hand we keep at cleanup after a big draw (the rule: engine/game/combo-cleanup-hand.ts), the kill line first. */
import { CardDef } from '../../../engine/cards/cards';
import { cardsToDiscardForAComboHand } from '../../../engine/game/combo-cleanup-hand';
import { GALE_FAST_MANA } from '../shared/mulligan';
import { isTutorForAPiece } from './card-values';
import type { GaleHauntedUndyingGame } from './game';

export function cardsToDiscardAtCleanup(
  game: GaleHauntedUndyingGame,
  maximumHandSize: number,
): CardDef[] {
  return cardsToDiscardForAComboHand(game, maximumHandSize, {
    fastManaNames: GALE_FAST_MANA,
    isTutorForAPiece,
    isKeptFirst: (card) => game.cardsTheKillLineNeeds.has(card.name),
  });
}
