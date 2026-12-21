/**
 * Faerie Mastermind and Gleaming Splendor: abilities that make other players draw as well as us, and triggers on an
 * opponent's second card each turn (GameCore.onOpponentDrawsCard). With Smothering Tithe each opponent's draw is a
 * Treasure too. The AI activates them with the mana left at the end of the opponents' turns (instant-speed.ts): the
 * player whose turn it is has drawn its first card then, so their draw is a second card.
 *   Faerie Mastermind: "Whenever an opponent draws their second card each turn, you draw a card." {3}{U}: each player
 *   draws a card.
 *   Gleaming Splendor: "Whenever an opponent draws their second card each turn, you create a Treasure token."
 *   {2}{W}: two target players each draw a card (us and the opponent that has drawn one card this turn, else the
 *   first living one).
 */
import { TREASURE } from '../cards/tokens';
import type { GameCore } from '../game/game-core';
import type { CardRules } from './card-rules';

const isSecondCardThisTurn = (drawNumber: number) => drawNumber === 2;

/** Gleaming Splendor's opponent target: the one whose next card is its second of this turn, else the first living. */
function opponentToDrawForSplendor(game: GameCore): number | null {
  const living = game.life
    .map((_life, slot) => slot)
    .filter((slot) => game.isOpponentAlive(slot));
  return (
    living.find((slot) => game.opponentCardsDrawnThisTurn(slot) === 1) ??
    living[0] ??
    null
  );
}

export const SYMMETRIC_DRAWS: CardRules[] = [
  {
    names: ['Faerie Mastermind'],
    onOpponentDrawsCard(game, _mastermind, _slot, drawNumber) {
      if (isSecondCardThisTurn(drawNumber)) game.draw(1);
    },
    activatedAbilities: [
      {
        name: 'each player draws',
        manaCost: '{3}{U}',
        resolve(game) {
          game.draw(1);
          game.eachOpponentDraws(1);
        },
      },
    ],
  },
  {
    names: ['Gleaming Splendor'],
    onOpponentDrawsCard(game, _splendor, _slot, drawNumber) {
      if (isSecondCardThisTurn(drawNumber)) game.createTokens(TREASURE);
    },
    activatedAbilities: [
      {
        name: 'two players draw',
        manaCost: '{2}{W}',
        resolve(game) {
          game.draw(1);
          const slot = opponentToDrawForSplendor(game);
          if (slot !== null) game.opponentDraws(slot, 1);
        },
      },
    ],
  },
];
