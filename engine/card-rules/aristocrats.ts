/**
 * Cards that care about creatures dying (in a pod also other players' creatures, onOtherPlayersCreatureDies) and
 * sacrifices (onOtherPlayerSacrifices): drains, counters, Treasures and Spawn. Which opponent a drain or a ping
 * targets is the game's choice (chooseTargetOpponent); which card Carmen returns is the deck's (battlefieldValue).
 */
import * as C from '../cards/cards';
import { ELDRAZI_SPAWN, LIFELINK_VAMPIRE, TREASURE } from '../cards/tokens';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { TRIGGER } from '../game/game-types';
import { firstMax, firstMin } from '../util/lists';
import type { CardRules } from './card-rules';

export const ARISTOCRATS: CardRules[] = [
  {
    // at the beginning of our end step we may sacrifice a permanent; each opponent may sacrifice one that shares a
    // type, and each who doesn't loses 2 life and we draw a card
    names: ['Braids, Arisen Nightmare'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only a creature token is sacrificed, and an opponent with a creature always
    // sacrifices one.
    onEndStep(game, braids) {
      const token = cheapestCreatureToken(game);
      if (!token) return;
      const opponentsWithoutCreatures = livingOpponentSlots(game).filter(
        (slot) => game.opponentCreatureCount(slot) === 0,
      );
      if (!opponentsWithoutCreatures.length) return;
      game.sacrifice(token);
      for (const slot of livingOpponentSlots(game)) {
        if (game.opponentCreatureCount(slot) > 0) {
          game.opponentSacrificesCreature(slot, braids.card.name);
          continue;
        }
        game.opponentLosesLife(slot, 2);
        game.draw(1, braids.card.name);
      }
    },
  },
  {
    names: ['Morbid Opportunist'],
    onOurPermanentDies(game, permanent, dead) {
      if (dead !== permanent && dead.card.isCreature)
        drawOnceEachTurn(game, permanent);
    },
    onOtherPlayersCreatureDies(game, permanent) {
      drawOnceEachTurn(game, permanent);
    },
  },
  {
    names: ['Syr Konrad, the Grim'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: creature cards put into another player's graveyard from anywhere but the
    // battlefield (their mills and discards) are not seen.
    onOurPermanentDies(game, permanent, dead) {
      if (dead !== permanent && dead.card.isCreature)
        game.dealDamageToEachOpponent(1);
    },
    onOtherPlayersCreatureDies(game) {
      game.dealDamageToEachOpponent(1);
    },
    onCreatureCardToOurGraveyard(game) {
      game.dealDamageToEachOpponent(1);
    },
    onCreatureCardLeavesOurGraveyard(game) {
      game.dealDamageToEachOpponent(1);
    },
    activatedAbilities: [
      {
        // (no log line: Gale's kill lines log it with the libraries)
        name: 'each player mills',
        manaCost: '{1}{B}',
        resolve(game) {
          game.millEachOpponent(1);
          game.millOurselves(1);
        },
      },
    ],
  },
  {
    names: ['Duskmantle Guildmage'],
    // (no log lines: Gale's kill lines log them with the libraries)
    // CHECK WHEN ANOTHER DECK PLAYS IT: only Gale's opponents lose life for the cards put into their graveyards.
    activatedAbilities: [
      {
        name: 'life loss',
        manaCost: '{1}{U}{B}',
        resolve(game) {
          game.lifeLostPerCardToOpponentGraveyardThisTurn += 1;
        },
      },
      {
        name: 'mill two',
        manaCost: '{2}{U}{B}',
        resolve(game) {
          const slot = game.opponentToMill();
          if (slot !== null) game.millOpponent(slot, 2);
        },
      },
    ],
  },
  {
    names: ['Riverchurn Monument'],
    // each opponent is targeted; (no log lines: Gale's kill lines log them with the libraries)
    // CHECK WHEN ANOTHER DECK PLAYS IT: a goldfish opponent's graveyard size is only counted for Gale.
    activatedAbilities: [
      {
        name: 'mill two',
        manaCost: '{1}',
        tapsIt: true,
        resolve(game) {
          game.millEachOpponent(2);
        },
      },
      {
        name: 'mill their graveyards',
        manaCost: '{2}{U}{U}',
        tapsIt: true,
        isExhaust: true,
        resolve(game) {
          game.millEachOpponentTheirGraveyard();
        },
      },
    ],
  },
  {
    names: ['Spinner of Souls'],
    onOurPermanentDies(game, permanent, dead) {
      // another nontoken creature of ours died: the first creature card from the top to our hand
      if (!isAnotherCreature(permanent, dead) || dead.token) return;
      const creature = game.revealUntilCreature();
      if (creature) game.putCard(creature, 'hand');
    },
  },
  {
    names: ['Dictate of Erebos'],
    onOurPermanentDies(game, permanent, dead) {
      if (isAnotherCreature(permanent, dead)) game.podEdict(false);
    },
  },
  {
    names: ['Sangromancer'],
    onOtherPlayersCreatureDies(game) {
      game.gainLife(3);
    },
    onOpponentDiscards(game, _permanent, count) {
      game.gainLife(3 * count);
    },
  },
  {
    names: ['Harvester of Souls'],
    onOurPermanentDies(game, permanent, dead) {
      if (isAnotherCreature(permanent, dead) && !dead.token) game.draw(1);
    },
    onOtherPlayersCreatureDies(game, _permanent, dead) {
      if (!dead.token) game.draw(1);
    },
  },
  {
    names: ['Ob Nixilis, Unshackled', 'Venomcrawler'],
    onOurPermanentDies(game, permanent, dead) {
      if (isAnotherCreature(permanent, dead)) game.addCounters(permanent, 1);
    },
    onOtherPlayersCreatureDies(game, permanent) {
      game.addCounters(permanent, 1);
    },
    // Ob Nixilis only: "that player sacrifices a creature of their choice and loses 10 life"
    onOpponentSearchesLibrary(game, permanent, searcherSlot) {
      if (permanent.card.name !== 'Ob Nixilis, Unshackled') return;
      game.opponentSacrificesCreature(searcherSlot, permanent.card.name);
      game.opponentLosesLife(searcherSlot, 10);
    },
  },
  {
    names: ["Taborax, Hope's Demise"],
    // lifelink while it has five or more +1/+1 counters; a dead Cleric: may draw for 1 life (wantsToPayLifeForCard)
    keywordsItGivesTo(_game, permanent, creature) {
      return creature === permanent && permanent.counters >= 5
        ? ['lifelink']
        : [];
    },
    onOurPermanentDies(game, permanent, dead) {
      if (!isAnotherCreature(permanent, dead) || dead.token) return;
      game.addCounters(permanent, 1);
      if (
        C.hasCreatureType(dead.card, 'Cleric') &&
        game.wantsToPayLifeForCard(permanent.card)
      ) {
        game.draw(1);
        game.loseLife(1);
      }
    },
  },
  {
    names: ['Blood Artist'],
    onOurPermanentDies(game, permanent, dead) {
      if (dead.card.isCreature) game.drainOne(1, permanent.card.name);
    },
    onOtherPlayersCreatureDies(game, permanent) {
      game.drainOne(1, permanent.card.name);
    },
  },
  {
    names: ['Vengeful Bloodwitch'],
    onOurPermanentDies(game, permanent, dead) {
      if (dead.card.isCreature) game.drainOne(1, permanent.card.name);
    },
  },
  {
    // "Whenever this or another creature or artifact you control dies, target opponent loses 1 life and you gain 1."
    names: ['Susurian Voidborn'],
    onOurPermanentDies(game, permanent, dead) {
      if (dead.card.isCreature || dead.card.types.has('artifact'))
        game.drainOne(1, permanent.card.name);
    },
  },
  {
    names: ['Cruel Celebrant'],
    onOurPermanentDies(game, _permanent, dead) {
      if (dead.card.isCreature || dead.card.types.has('planeswalker'))
        game.drainAllOpponents(1);
    },
  },
  {
    names: ['Cordial Vampire'],
    onOurPermanentDies(game, _permanent, dead) {
      if (dead.card.isCreature) addCounterToEachVampire(game);
    },
    onOtherPlayersCreatureDies(game) {
      addCounterToEachVampire(game);
    },
  },
  {
    names: ['Elenda, the Dusk Rose'],
    onOurPermanentDies(game, permanent, dead) {
      if (permanent !== dead && dead.card.isCreature)
        game.addCounters(permanent, 1);
    },
    onOtherPlayersCreatureDies(game, permanent) {
      game.addCounters(permanent, 1);
    },
    onDies(game, permanent) {
      game.createTokens(LIFELINK_VAMPIRE, game.power(permanent));
    },
  },
  {
    names: ['Pitiless Plunderer'],
    onOurPermanentDies(game, permanent, dead) {
      if (permanent !== dead && dead.card.isCreature)
        game.createTokens(TREASURE);
    },
  },
  {
    names: ['Pawn of Ulamog'],
    onOurPermanentDies(game, _permanent, dead) {
      if (dead.card.isCreature && !dead.token) game.createTokens(ELDRAZI_SPAWN);
    },
  },
  {
    names: ['Carmen, Cruel Skymarcher'],
    // her attack picks by battlefieldValue
    onOurPermanentDies(game, permanent, dead) {
      if (game.isSacrificing && permanent !== dead) {
        game.addCounters(permanent, 1);
        game.gainLife(1);
      }
    },
    onOtherPlayerSacrifices(game, permanent) {
      game.addCounters(permanent, 1);
      game.gainLife(1);
    },
    onAttacks(game, permanent) {
      // return a permanent card with mana value up to her power from the graveyard to the battlefield
      const power = game.power(permanent);
      const options = game.graveyard.filter(
        (card) =>
          card.land === null &&
          !card.isInstantOrSorcery &&
          card.manaValue <= power,
      );
      if (!options.length) return;
      const best = firstMax(options, (card) => game.battlefieldValue(card));
      game.takeCardIfThere(best, 'graveyard');
      game.enter(best, 'graveyard');
      game.say('  Carmen returns', best);
    },
  },
  {
    names: ['Butcher of Malakir'],
    onOurPermanentDies(game, _permanent, dead) {
      // each opponent sacrifices a creature (a pod: a goldfish opponent has none)
      if (dead.card.isCreature) game.podEdict(false);
    },
  },
  {
    names: ['Meren of Clan Nel Toth'],
    onOurPermanentDies(game, permanent, dead) {
      if (permanent !== dead && dead.card.isCreature) game.gainExperience();
    },
    // which card is the deck's choice (creatureCardForMerenToReturn)
    onEndStep(game) {
      const creature = game.creatureCardForMerenToReturn();
      if (!creature) return;
      if (creature.manaValue <= game.experienceCounters) {
        game.say(
          `Meren (${game.experienceCounters} experience) returns`,
          creature,
        );
        game.reanimate(creature);
      } else {
        game.say(
          `Meren (${game.experienceCounters} experience) returns to hand`,
          creature,
        );
        game.takeCard(creature, 'graveyard');
        game.putCard(creature, 'hand');
      }
    },
  },
  {
    names: ['Grim Haruspex'],
    onOurPermanentDies(game, permanent, dead) {
      if (permanent !== dead && dead.card.isCreature && !dead.token)
        game.draw(1, 'Grim Haruspex');
    },
  },
  {
    names: ['Zulaport Cutthroat'],
    onOurPermanentDies(game, _permanent, dead) {
      if (dead.card.isCreature) game.drainAllOpponents(1);
    },
  },
  {
    names: ['Mayhem Devil'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: it always pings the opponent closest to dead (never a creature)
    onOurPermanentDies(game) {
      // "whenever a player sacrifices a permanent": 1 damage to any target
      if (game.isSacrificing) pingOpponentClosestToDead(game);
    },
    onOtherPlayerSacrifices(game) {
      pingOpponentClosestToDead(game);
    },
  },
];

/** 1 damage to the opponent closest to dead (Mayhem Devil). */
function pingOpponentClosestToDead(game: GameCore): void {
  const target = game.targetOpponentFor('Mayhem Devil', 1);
  if (target !== null) game.damageOpponent(target, 1);
}

/** Put a +1/+1 counter on each Vampire we control. */
export function addCounterToEachVampire(game: GameCore): void {
  for (const vampire of vampiresOf(game)) game.addCounters(vampire, 1);
}

function vampiresOf(game: GameCore): Permanent[] {
  return game
    .creatures()
    .filter((permanent) => C.hasCreatureType(permanent.card, 'Vampire'));
}

/** "Whenever another creature dies": the dead one is a creature and not this permanent. */
function isAnotherCreature(permanent: Permanent, dead: Permanent): boolean {
  return dead !== permanent && dead.card.isCreature;
}

/** "Draw a card; this ability triggers only once each turn" (Morbid Opportunist). */
function drawOnceEachTurn(game: GameCore, permanent: Permanent): void {
  if (permanent.useLimitedAbility(TRIGGER)) game.draw(1, permanent.card.name);
}

/** Our creature token with the lowest power, or null. */
function cheapestCreatureToken(game: GameCore): Permanent | null {
  const tokens = game.creatures().filter((creature) => creature.token);
  return tokens.length ? firstMin(tokens, (token) => game.power(token)) : null;
}

function livingOpponentSlots(game: GameCore): number[] {
  return game.life
    .map((_life, slot) => slot)
    .filter((slot) => game.isOpponentAlive(slot));
}
