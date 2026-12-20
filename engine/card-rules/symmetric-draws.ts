/**
 * Abilities that make other players draw as well as us. The deck decides when to pay for one
 * (GameCore.activateAbility); it is only worth it when it helps us more than them.
 *   Faerie Mastermind: {3}{U}, each player draws a card.
 *   Gleaming Splendor: {2}{W}, two target players each draw a card (us and an opponent).
 * CHECK WHEN ANOTHER DECK PLAYS IT: their triggers on an opponent's second draw each turn (Mastermind draws, Splendor
 * makes a Treasure) are not modelled: a pod has no hook that tells us an opponent drew (only spells: onOpponentCasts).
 */
import type { CardRules } from './card-rules';

export const SYMMETRIC_DRAWS: CardRules[] = [
  {
    names: ['Faerie Mastermind'],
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
    // CHECK WHEN ANOTHER DECK PLAYS IT: in a pod every opponent draws (the card names only one).
    names: ['Gleaming Splendor'],
    activatedAbilities: [
      {
        name: 'two players draw',
        manaCost: '{2}{W}',
        resolve(game) {
          game.draw(1);
          game.eachOpponentDraws(1);
        },
      },
    ],
  },
];
