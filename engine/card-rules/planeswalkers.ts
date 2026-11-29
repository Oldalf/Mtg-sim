/**
 * Planeswalkers: their starting loyalty and loyalty abilities (rule 606; engine/game/activated-abilities.ts uses
 * them once a turn in our main phases). Each card's chooseLoyaltyAbility is its sensible default; a deck overrides
 * GameCore.chooseLoyaltyAbility.
 */
import type { CardRules } from './card-rules';
import type { Answer } from '../game/answers';

/** Professor Dellian Fel's -3: destroy target creature (in a pod the biggest threat's best creature). */
const DESTROY_TARGET_CREATURE: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature'],
  how: 'destroy',
};

export const PLANESWALKERS: CardRules[] = [
  {
    names: ['Professor Dellian Fel'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the -6 (an emblem: each life gain drains an opponent) is not modelled, the
    // default never takes the -3, and the other players don't attack or damage planeswalkers.
    startingLoyalty: 5,
    activatedAbilities: [
      { name: '+2', loyalty: 2, resolve: (game) => game.gainLife(3) },
      {
        name: '0',
        loyalty: 0,
        resolve(game) {
          game.draw(1);
          game.loseLife(1);
        },
      },
      {
        name: '-3',
        loyalty: -3,
        resolve: (game) =>
          game.podSnipe(DESTROY_TARGET_CREATURE, 'Professor Dellian Fel'),
      },
    ],
    chooseLoyaltyAbility: (game) => (game.myLife < 12 ? '+2' : '0'),
  },
];
