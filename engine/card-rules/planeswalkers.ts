/**
 * Planeswalkers: their starting loyalty and loyalty abilities (rule 606; engine/game/activated-abilities.ts uses
 * them once a turn in our main phases). Each card's chooseLoyaltyAbility is its sensible default; a deck overrides
 * GameCore.chooseLoyaltyAbility.
 */
import type { CardRules } from './card-rules';
import type { Answer } from '../game/answers';
import { hasCreatureType } from '../cards/cards';
import { GRIST_INSECT } from '../cards/tokens';
import { creatureToSacrifice } from './abilities';

/** Professor Dellian Fel's -3: destroy target creature (in a pod the biggest threat's best creature). */
const DESTROY_TARGET_CREATURE: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature'],
  how: 'destroy',
};

/** Grist's -2: destroy target creature or planeswalker. */
const DESTROY_CREATURE_OR_PLANESWALKER: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature', 'planeswalker'],
  how: 'destroy',
};

export const PLANESWALKERS: CardRules[] = [
  {
    names: ['Teferi, Time Raveler'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its +1 and -3 are not modelled, and in a pod the other players still respond.
    opponentsCastOnlyAsSorceries: true,
  },
  {
    names: ['Grist, the Hunger Tide'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: it isn't a creature card in other zones, and the other players don't attack
    // or damage planeswalkers.
    startingLoyalty: 3,
    activatedAbilities: [
      {
        name: '+1',
        loyalty: 1,
        resolve(game, grist) {
          // an Insect, mill a card; an Insect card milled: a loyalty counter, and again
          for (;;) {
            game.createTokens(GRIST_INSECT);
            const [milled] = game.millOurselves(1);
            if (!milled || !hasCreatureType(milled, 'Insect')) return;
            grist.loyalty! += 1;
          }
        },
      },
      {
        name: '-2',
        loyalty: -2,
        canActivate: (game, grist, chosen) =>
          creatureToSacrifice(game, grist, chosen) !== null,
        resolve(game, grist, chosen) {
          game.sacrifice(creatureToSacrifice(game, grist, chosen)!);
          game.podSnipe(DESTROY_CREATURE_OR_PLANESWALKER, grist.card.name);
        },
      },
      {
        name: '-5',
        loyalty: -5,
        resolve(game) {
          const loss = game.creaturesInGraveyard();
          for (let i = 0; i < game.life.length; i++)
            if (game.isOpponentAlive(i)) game.opponentLosesLife(i, loss);
          game.say(
            `Grist -5: each opponent loses ${loss}, ${game.describeOpponentLife()}`,
          );
        },
      },
    ],
    chooseLoyaltyAbility: (game, grist) =>
      grist.loyalty! >= 5 && game.creaturesInGraveyard() >= 6 ? '-5' : '+1',
  },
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
