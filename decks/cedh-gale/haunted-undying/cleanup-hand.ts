/**
 * The hand we keep at cleanup after a big draw (Necropotence, Griselbrand). One by one, the cards worth most are all
 * tutors, and seven tutors without a land win nothing. So first one hand that can win is put together: the pieces, a
 * tutor for each missing piece, a land, fast mana and an answer. The cards we want most fill the rest.
 */
import { CardDef } from '../../../engine/cards/cards';
import {
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import { firstMax } from '../../../engine/util/lists';
import { GALE_FAST_MANA } from '../shared/mulligan';
import { isTutorForAPiece } from './card-values';
import type { GaleHauntedUndyingGame } from './game';

const FAST_MANA_KEPT = 2;
const ANSWERS_KEPT = 1;

export function cardsToDiscardAtCleanup(
  game: GaleHauntedUndyingGame,
  maximumHandSize: number,
): CardDef[] {
  const cardsLeft = [...game.hand];
  const keepBest = (count: number, isWanted: (card: CardDef) => boolean) => {
    for (let i = 0; i < count && cardsLeft.length; i++) {
      const isHandFull = game.hand.length - cardsLeft.length >= maximumHandSize;
      const choices = cardsLeft.filter(isWanted);
      if (isHandFull || !choices.length) return;
      const best = firstMax(choices, (card) => game.discardValue(card));
      cardsLeft.splice(cardsLeft.indexOf(best), 1);
    }
  };
  keepBest(maximumHandSize, (card) =>
    game.cardsTheKillLineNeeds.has(card.name),
  );
  for (const pieceNames of [[THASSAS_ORACLE], LIBRARY_EXILERS]) {
    const isPiece = (card: CardDef) => pieceNames.includes(card.name);
    keepBest(1, game.hand.some(isPiece) ? isPiece : isTutorForAPiece);
  }
  keepBest(1, (card) => card.land !== null);
  keepBest(FAST_MANA_KEPT, (card) => GALE_FAST_MANA.includes(card.name));
  keepBest(ANSWERS_KEPT, (card) => game.counterspellNames.includes(card.name));
  keepBest(maximumHandSize, () => true);
  return cardsLeft;
}
