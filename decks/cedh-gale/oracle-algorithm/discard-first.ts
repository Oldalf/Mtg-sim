/** Thoughtseize and Duress: cast just before a win we can still pay for after them, to take an answer to it. */
import { CardDef } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { COMBO_SCORE } from '../../../engine/game/oracle-combo-deck';
import type { GaleOracleAlgorithmGame } from './game';

export const HAND_DISCARDS = ['Duress', 'Thoughtseize'];

/** The discard spell in hand as the play before one of these winning lines, when we can pay for both. (A line of the
 *  search names no cost: it counts on all our mana.) */
export function discardBeforeWinCandidates(
  game: GaleOracleAlgorithmGame,
  candidates: Candidate[],
): Candidate[] {
  const payableWins = candidates.filter(
    (candidate) => candidate.winsTheGame && candidate.cost.manaValue > 0,
  );
  const canWinAfter = (discard: CardDef) =>
    payableWins.some((win) =>
      game.canPay(win.cost.plus(game.effectiveCost(discard)), true),
    );
  return game.hand
    .filter((card) => HAND_DISCARDS.includes(card.name) && canWinAfter(card))
    .map((card) => ({
      score: COMBO_SCORE + 1,
      cost: game.effectiveCost(card),
      isInstantOrSorcery: true,
      winsTheGame: true,
      action: () => game.castInstantOrSorcery(card),
    }));
}
