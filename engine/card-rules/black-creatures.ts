/**
 * Black cards of the cEDH Gale decks: Griselbrand's draw (the deck chooses how often: timesToPayLifeForGriselbrand),
 * Grief's hand disruption (its evoke is in alternative-casts.ts) and Bitterblossom's upkeep.
 */
import { FLYING_FAERIE_ROGUE } from '../cards/tokens';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

/** Griselbrand: "Pay 7 life: Draw seven cards." */
export const GRISELBRAND_LIFE_COST = 7;
export const GRISELBRAND_CARDS_DRAWN = 7;
/** Bitterblossom's life loss at each of our upkeeps. */
const BITTERBLOSSOM_LIFE_LOSS = 1;

/** Griselbrand's ability is at instant speed with no limit: this pays for as many draws as the game chooses
 *  (timesToPayLifeForGriselbrand). Returns how many it activated. */
export function drawWithGriselbrandAsOftenAsChosen(
  game: GameCore,
  griselbrand: Permanent,
): number {
  const times = game.timesToPayLifeForGriselbrand();
  let timesActivated = 0;
  while (
    timesActivated < times &&
    game.activateAbility(griselbrand, 'draw seven')
  )
    timesActivated++;
  return timesActivated;
}

export const BLACK_CREATURES: CardRules[] = [
  {
    names: ['Griselbrand'],
    activatedAbilities: [
      {
        name: 'draw seven',
        // paying life needs the life: we may not pay with 7 or less (we would die)
        canActivate: (game) => game.myLife > GRISELBRAND_LIFE_COST,
        resolve(game) {
          game.say('Griselbrand: pay 7 life, draw seven');
          game.loseLife(GRISELBRAND_LIFE_COST);
          game.draw(GRISELBRAND_CARDS_DRAWN, 'Griselbrand');
        },
      },
    ],
  },
  {
    // Menace is the deck's attack. Evoke: exile a black card from hand (castWithEvoke).
    // CHECK WHEN ANOTHER DECK PLAYS IT: in a goldfish game the opponent's hand is only its held answers
    // (the interactive goldfish); with none, nothing is taken.
    names: ['Grief'],
    evokeExilesBlackCardFromHand: true,
    onEnter(game) {
      const target = game.targetOpponentFor('Grief', 0);
      if (target === null) return;
      const taken = game.opponentDiscardsCardWeChoose(
        target,
        (card) => card.land === null,
        'Grief',
      );
      if (taken) game.say('Grief makes opponent discard', taken);
    },
  },
  {
    names: ['Bitterblossom'],
    onUpkeep(game) {
      game.loseLife(BITTERBLOSSOM_LIFE_LOSS);
      game.createTokens(FLYING_FAERIE_ROGUE, 1);
    },
  },
];
