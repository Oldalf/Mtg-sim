/**
 * Sacrifice engines and the spells that feed them (Witherbloom's deck, cEDH): Yawgmoth, Razaketh, Sephiroth, Sprout
 * Swarm, Hoarding Broodlord, Beseech the Queen.
 */
import type { CardRules } from './card-rules';
import { sacrificeAnotherCreature } from './abilities';
import { SAPROLING } from '../cards/tokens';
import { exileAsPlayable } from '../game/playable-exile';
import type { GameCore } from '../game/game-core';

/** Pay `lifeCost` life as part of an activated ability: a creature ability needs the life to pay it. */
function withLifeCost(
  ability: ReturnType<typeof sacrificeAnotherCreature>,
  lifeCost: number,
) {
  return {
    ...ability,
    canActivate: (
      ...parameters: Parameters<NonNullable<typeof ability.canActivate>>
    ) => parameters[0].myLife > lifeCost && ability.canActivate!(...parameters),
  };
}

/** Searches for any card and puts it into our hand (Razaketh). */
function tutorToHand(game: GameCore): void {
  game.searchLibrary(() => {
    const target = game.tutorTarget(() => true, false);
    if (!target || game.opponentTakesFoundCard(target)) return null;
    game.takeCard(target, 'library');
    game.shuffle();
    game.putCard(target, 'hand');
    game.say('tutor ->', target);
    return target;
  });
}

export const SACRIFICE_ENGINES: CardRules[] = [
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: the -1/-1 counter (it has no target here) and the proliferate ability
    // ({B/G}{B/G}, discard) are not modelled.
    names: ['Yawgmoth, Thran Physician'],
    activatedAbilities: [
      withLifeCost(
        sacrificeAnotherCreature('draw', undefined, (game) => {
          game.loseLife(1);
          game.draw(1);
        }),
        1,
      ),
    ],
  },
  {
    names: ['Razaketh, the Foulblooded'],
    activatedAbilities: [
      withLifeCost(
        sacrificeAnotherCreature('tutor', undefined, (game) => {
          game.loseLife(2);
          tutorToHand(game);
        }),
        2,
      ),
    ],
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: the sacrifice and draw when it enters or attacks, and its transformation
    // after the fourth trigger in a turn, are not modelled. The drain targets the opponent closest to death.
    names: ['Sephiroth, Fabled SOLDIER'],
    onOurPermanentDies(game, permanent, dead) {
      if (dead === permanent || !dead.isCreature) return;
      game.targetOpponentLosesLife(1, permanent.card.name);
      game.gainLife(1);
    },
  },
  {
    names: ['Sprout Swarm'],
    // Convoke and buyback are the engine's (convokersFor, castInstantOrSorceryWithBuyback).
    resolve(game) {
      game.createTokens(SAPROLING);
    },
  },
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: cards cast from the exile get convoke only while it is on the battlefield
    // (GameCore.convokersFor).
    names: ['Hoarding Broodlord'],
    onEnter(game, permanent) {
      game.searchLibrary(() => {
        const target = game.tutorTarget(() => true, false);
        if (!target || game.opponentTakesFoundCard(target)) return null;
        game.takeCard(target, 'library');
        game.shuffle();
        exileAsPlayable(game, [target], {
          owner: 'us',
          playableBy: 'us',
          cost: 'normal',
          mayPlayLands: true,
          duration: 'while it stays exiled',
          source: permanent.card.name,
        });
        return target;
      });
    },
  },
  {
    names: ['Beseech the Queen'],
    // the cost ({2/B} three times) is the deck's: effectiveCost reads it as {6}
    resolve(game) {
      const landCount = game.landsOnBattlefield().length;
      game.searchLibrary(() => {
        const target = game.tutorTarget(
          (card) => card.manaValue <= landCount,
          false,
        );
        if (!target || game.opponentTakesFoundCard(target)) return null;
        game.takeCard(target, 'library');
        game.shuffle();
        game.putCard(target, 'hand');
        game.say('tutor ->', target);
        return target;
      });
    },
  },
];
