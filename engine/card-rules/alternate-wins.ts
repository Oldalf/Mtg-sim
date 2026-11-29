/**
 * Cards that say "you win the game" outside the draws (Laboratory Maniac's is in draw-triggers.ts): Twenty-Toed Toad.
 * GameCore.winTheGame.
 */
import type { CardRules } from './card-rules';

export const ALTERNATE_WINS: CardRules[] = [
  {
    names: ['Twenty-Toed Toad'],
    // (its maximum hand size of twenty is GameCore.maximumHandSize)
    // Both triggers happen as we attack; the win's resolves last, so the counter and the card count for it.
    onWeAttack(game, toad, attackers) {
      // whenever we attack with two or more creatures: a +1/+1 counter on it and a card
      if (attackers.length >= 2) {
        game.addCounters(toad, 1);
        game.draw(1);
      }
      // whenever it attacks: we win with twenty or more counters on it or twenty or more cards in hand
      if (
        attackers.includes(toad) &&
        (toad.counters >= 20 || game.hand.length >= 20)
      )
        game.winTheGame('Toad');
    },
  },
];
