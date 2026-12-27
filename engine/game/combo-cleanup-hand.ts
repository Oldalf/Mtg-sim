/**
 * The hand a Thassa's Oracle deck keeps at cleanup after a big draw (Necropotence, Griselbrand). One by one, the cards
 * worth most are all tutors, and seven tutors without a land win nothing. So first one hand that can win is put
 * together: the pieces, a tutor for each missing piece, a land, fast mana and an answer. The cards we want most fill
 * the rest.
 */
import { CardDef } from '../cards/cards';
import { firstMax } from '../util/lists';
import {
  LIBRARY_EXILERS,
  OracleComboDeckGame,
  THASSAS_ORACLE,
} from './oracle-combo-deck';

const FAST_MANA_KEPT = 2;
const ANSWERS_KEPT = 1;

export interface ComboHandCards {
  fastManaNames: readonly string[];
  isTutorForAPiece: (card: CardDef) => boolean;
  /** Kept before everything else (a kill line that needs them). */
  isKeptFirst?: (card: CardDef) => boolean;
}

export function cardsToDiscardForAComboHand(
  game: OracleComboDeckGame,
  maximumHandSize: number,
  cards: ComboHandCards,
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
  if (cards.isKeptFirst) keepBest(maximumHandSize, cards.isKeptFirst);
  for (const pieceNames of [[THASSAS_ORACLE], LIBRARY_EXILERS]) {
    const isPiece = (card: CardDef) => pieceNames.includes(card.name);
    keepBest(1, game.hand.some(isPiece) ? isPiece : cards.isTutorForAPiece);
  }
  keepBest(1, (card) => card.land !== null);
  keepBest(FAST_MANA_KEPT, (card) => cards.fastManaNames.includes(card.name));
  keepBest(ANSWERS_KEPT, (card) => game.counterspellNames.includes(card.name));
  keepBest(maximumHandSize, () => true);
  return cardsLeft;
}
