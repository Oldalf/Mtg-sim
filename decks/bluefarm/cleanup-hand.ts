/**
 * The hand we keep at cleanup after a big draw (Necropotence, Necrodominance, Ad Nauseam): one win line, a land, fast
 * mana and a counterspell. The pieces of the other line are the last cards kept: six pieces without mana win nothing.
 */
import { COUNTERSPELLS, FAST_MANA, TUTORS, WISHCLAW_TALISMAN } from './cards';
import type { BlueFarmGame } from './game';
import { CardDef } from '../../engine/cards/cards';
import {
  BREACH_LOOP_PIECES,
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../engine/game/oracle-combo-deck';
import { firstMax } from '../../engine/util/lists';

const FAST_MANA_KEPT = 2;

export function cardsToDiscardAtCleanup(
  game: BlueFarmGame,
  maximumHandSize: number,
): CardDef[] {
  const cardsLeft = [...game.hand];
  const keepBest = (count: number, isWanted: (card: CardDef) => boolean) => {
    for (let i = 0; i < count; i++) {
      const isHandFull = game.hand.length - cardsLeft.length >= maximumHandSize;
      const choices = cardsLeft.filter(isWanted);
      if (isHandFull || !choices.length) return;
      const best = firstMax(choices, (card) => game.discardValue(card));
      cardsLeft.splice(cardsLeft.indexOf(best), 1);
    }
  };
  const isBreachPiece = (card: CardDef) =>
    BREACH_LOOP_PIECES.includes(card.name);

  const breachPiecesMissing = game.breachLoopPiecesMissing().length;
  if (breachPiecesMissing < game.countOraclePiecesMissing()) {
    keepBest(BREACH_LOOP_PIECES.length, isBreachPiece);
    keepBest(breachPiecesMissing, isTutor);
  } else {
    keepBest(1, (card) => card.name === THASSAS_ORACLE);
    keepBest(1, (card) => LIBRARY_EXILERS.includes(card.name));
    keepBest(game.countOraclePiecesMissing(), isTutor);
  }
  keepBest(1, (card) => card.land !== null);
  keepBest(FAST_MANA_KEPT, isFastMana);
  keepBest(1, (card) => COUNTERSPELLS.includes(card.name));
  keepBest(1, (card) => isFastMana(card) || isTutor(card));
  keepBest(maximumHandSize, (card) => !isBreachPiece(card));
  keepBest(maximumHandSize, () => true);
  return cardsLeft;
}

function isTutor(card: CardDef): boolean {
  return TUTORS.includes(card.name) || card.name === WISHCLAW_TALISMAN;
}

function isFastMana(card: CardDef): boolean {
  return FAST_MANA.includes(card.name);
}
