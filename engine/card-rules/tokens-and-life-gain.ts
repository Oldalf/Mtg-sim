/**
 * Tokens, Food and life gain: the cards that add to or replace the tokens we create, trigger on creating, sacrificing
 * (a Food above all) and gaining life, and the creatures that make Food, Treasure or Servos as they enter. Which
 * creature gets a counter, which token to sacrifice or create and whether to pay to draw are the deck's choices
 * (GameCore.creatureForCounter, tokenToSacrificeFor, chooseTokenToCreate, paysToDraw).
 */
import { Cost, hasCreatureType } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import {
  CAT,
  CLUE,
  FOOD,
  GREAT_BIRD,
  HALFLING,
  LIFELINK_SOLDIER,
  SERVO,
  SQUIRREL,
  TREASURE,
} from '../cards/tokens';
import type { Answer } from '../game/answers';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { TRIGGER } from '../game/game-types';
import { fetchLand } from '../game/land-search';
import type { ActivatedAbility, CardRules } from './card-rules';
import { foodsToSacrifice } from './abilities';

/** Pippin's pump sacrifices this many Foods. */
const PIPPIN_PUMP_FOODS = 4;

/** Shire Shirriff's "exile target creature an opponent controls", as the pod's removal. */
const EXILE_CREATURE: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature'],
  how: 'exile',
};

/** The tokens Academy Manufactor turns into one of each. */
const FOOD_CLUE_AND_TREASURE = [FOOD, CLUE, TREASURE];

/** {1}, {T}: create a Food token (Pippin, Nuka-Cola Vending Machine). */
function makeFoodAbility(): ActivatedAbility {
  return {
    name: 'food',
    manaCost: '{1}',
    tapsIt: true,
    resolve(game) {
      game.createTokenGroup([FOOD]);
    },
  };
}

/** Of Herbs and Stewed Rabbit's chapters (its lore counters are its counters). */
const SAGA_LAST_CHAPTER = 3;

export const TOKENS_AND_LIFE_GAIN: CardRules[] = [
  // ---------------------------------------------------------------- creating tokens
  {
    names: ['Peregrin Took'],
    extraTokensWhenWeCreate() {
      return [FOOD];
    },
    activatedAbilities: [
      {
        name: 'draw',
        canActivate: (game, _peregrin, chosen) =>
          foodsToSacrifice(game, 3, chosen) !== null,
        resolve(game, _peregrin, chosen) {
          for (const food of foodsToSacrifice(game, 3, chosen)!)
            game.sacrifice(food);
          game.draw(1);
        },
      },
    ],
  },
  {
    names: ['Sam, Loyal Attendant'],
    onBeginningOfCombat(game) {
      game.createTokenGroup([FOOD]);
    },
    reducesAbilityCostOf(_game, _sam, abilityPermanent) {
      return abilityPermanent.card === FOOD ? 1 : 0;
    },
  },
  {
    names: ['Tippy-Toe, Terrific Partner'],
    // (as Peregrin Took: one more Food each time we create tokens)
    extraTokensWhenWeCreate() {
      return [FOOD];
    },
    onEndStep(game) {
      if (game.lifeGainedThisTurn > 0) game.draw(1);
    },
  },
  {
    names: ['Academy Manufactor'],
    replacesTokenWeCreate(_game, _permanent, token) {
      return FOOD_CLUE_AND_TREASURE.includes(token)
        ? FOOD_CLUE_AND_TREASURE
        : null;
    },
  },
  {
    names: ['Mirkwood Bats'],
    onWeCreateToken(game) {
      game.drainEach(1);
    },
    onWeSacrifice(game, _permanent, sacrificed) {
      if (sacrificed.token) game.drainEach(1);
    },
  },
  {
    names: ['Rosie Cotton of South Lane'],
    onEnter(game) {
      game.createTokens(FOOD);
    },
    onWeCreateToken(game, permanent) {
      const creature = game.creatureForCounter(permanent);
      if (creature) game.addCounters(creature, 1);
    },
  },
  {
    names: ['Second Harvest'],
    resolve(game) {
      game.createTokenGroup(
        game.battlefield
          .filter((permanent) => permanent.token)
          .map((permanent) => permanent.card),
      );
    },
  },
  // ---------------------------------------------------------------- gaining life
  {
    names: ['Cat Collector'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "the first time during each of your turns": also the first time since our
    // turn began, on another player's turn.
    onEnter(game) {
      game.createTokens(FOOD);
    },
    onWeGainLife(game, permanent, amount) {
      if (
        game.lifeGainedThisTurn === amount &&
        game.battlefield.includes(permanent)
      )
        game.createTokens(CAT);
    },
  },
  {
    names: ['Sanguine Bond'],
    onWeGainLife(game, permanent, amount) {
      game.targetOpponentLosesLife(amount, permanent.card.name);
    },
  },
  {
    names: ['Prize Pig'],
    // its ribbon counters (Permanent.otherCounters)
    onWeGainLife(game, permanent, amount) {
      game.addOtherCounters(permanent, amount);
      if (permanent.otherCounters! >= 3) {
        permanent.otherCounters = 0;
        permanent.tapped = false;
      }
    },
  },
  {
    names: ['Dawn of Hope'],
    activatedAbilities: [
      {
        name: 'soldier',
        manaCost: '{3}{W}',
        resolve(game) {
          game.createTokenGroup([LIFELINK_SOLDIER]);
        },
      },
    ],
    onWeGainLife(game, permanent) {
      if (game.paysToDraw(permanent.card.name) && game.pay(new Cost(2))) {
        game.say('Dawn of Hope: pay 2, draw');
        game.draw(1);
      }
    },
  },
  {
    names: ['Well of Lost Dreams'],
    onWeGainLife(game, permanent, amount) {
      if (!game.paysToDraw(permanent.card.name)) return;
      let payableAmount = 0;
      while (payableAmount < amount && game.canPay(new Cost(payableAmount + 1)))
        payableAmount++;
      if (payableAmount > 0 && game.pay(new Cost(payableAmount))) {
        game.say(`Well of Lost Dreams: draw ${payableAmount}`);
        game.draw(payableAmount);
      }
    },
  },
  {
    names: ['Cauldron Familiar'],
    onEnter(game) {
      game.drainEach(1);
      game.gainLife(1);
    },
    graveyardAbilities: [
      {
        name: 'return',
        canActivate: (game, _card, chosen) =>
          (chosen[0] ?? game.foodsOnBattlefield()[0]) !== undefined,
        resolve(game, card, chosen) {
          game.sacrifice(chosen[0] ?? game.foodsOnBattlefield()[0]);
          game.takeCard(card, 'graveyard');
          game.say('Cauldron Familiar returns');
          game.enter(card, 'graveyard');
        },
      },
    ],
  },
  {
    names: ['Prosperous Innkeeper'],
    onEnter(game) {
      game.createTokens(TREASURE);
    },
    onAnotherOfOursEnters(game, _permanent, entered) {
      if (entered.card.isCreature) game.gainLife(1);
    },
  },
  {
    // "If one or more tokens would be created under your control, those tokens plus that many 1/1 green Squirrel
    // creature tokens are created instead."
    // CHECK WHEN ANOTHER DECK PLAYS IT: its {B}, sacrifice X Squirrels: +X/-X is not used.
    names: ['Chatterfang, Squirrel General'],
    replacesTokenWeCreate(_game, _permanent, token) {
      return [token, SQUIRREL];
    },
  },
  {
    // whenever another creature or planeswalker of ours enters, gain 1 life
    // CHECK WHEN ANOTHER DECK PLAYS IT: its {1},{T}, discard: hexproof is not used.
    names: ['Liliana the Faultless'],
    onAnotherOfOursEnters(game, _permanent, entered) {
      if (entered.card.isCreature || entered.card.types.has('planeswalker'))
        game.gainLife(1);
    },
  },
  {
    names: ['The Gaffer'],
    onEndStep(game) {
      if (game.lifeGainedThisTurn >= 3) game.draw(1);
    },
  },
  {
    names: ['Gwaihir, Greatest of the Eagles'],
    onEndStep(game) {
      if (game.lifeGainedThisTurn >= 3) game.createTokens(GREAT_BIRD);
    },
  },
  // ---------------------------------------------------------------- sacrificing, Food
  {
    names: ['Popular Egotist'],
    // CHECK: the life is gained even when the drain is countered (Siren Stormtamer) or no opponent is left
    onWeSacrifice(game, permanent) {
      game.targetOpponentLosesLife(1, permanent.card.name);
      game.gainLife(1);
    },
  },
  {
    names: ['Nuka-Cola Vending Machine'],
    activatedAbilities: [makeFoodAbility()],
    onWeSacrificeFood(game) {
      game.createTokens(TREASURE, 1, { tapped: true });
    },
  },
  {
    names: ['Rapacious Guest'],
    onOurCreaturesDealCombatDamage(game) {
      game.createTokenGroup([FOOD]);
    },
    onWeSacrificeFood(game, permanent) {
      game.addCounters(permanent, 1);
    },
    // "When this creature leaves the battlefield": dying, exiled or bounced
    onLeaves(game, permanent) {
      game.targetOpponentLosesLife(game.power(permanent), permanent.card.name);
    },
  },
  {
    names: ['Unlucky Cabbage Merchant'],
    onEnter(game) {
      game.createTokens(FOOD);
    },
    onWeSacrificeFood(game, permanent) {
      if (
        !game.wantsLandFor(permanent.card.name) ||
        !game.battlefield.includes(permanent)
      )
        return;
      if (fetchLand(game, 'basic', true)) {
        game.takeFromBattlefieldIfThere(permanent);
        game.putCard(permanent.card, 'library');
      }
    },
  },
  {
    names: ['Elanor Gardner'],
    onEnter(game) {
      game.createTokens(FOOD);
    },
    onEndStep(game) {
      if (game.foodsSacrificedThisTurn > 0) fetchLand(game, 'basic', true);
    },
  },
  {
    names: ['Gilded Goose'],
    onEnter(game) {
      game.createTokens(FOOD);
    },
    // {T}, sacrifice a Food: one mana of any colour
    manaSourceKind(game) {
      return game.foodsOnBattlefield().length ? 'A' : null;
    },
    onTappedForMana(game) {
      const food = game.foodsOnBattlefield()[0];
      if (food) game.sacrifice(food);
    },
    activatedAbilities: [{ ...makeFoodAbility(), manaCost: '{1}{G}' }],
  },
  {
    names: ['Of Herbs and Stewed Rabbit'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its next chapter comes at our upkeep (the card: after the draw step).
    onEnter(game, permanent) {
      permanent.counters = 1;
      const creature = game.creatureForCounter();
      if (creature) game.addCounters(creature, 1);
      game.createTokens(FOOD);
    },
    onUpkeep(game, permanent) {
      permanent.counters += 1;
      if (permanent.counters === 2) {
        game.draw(1);
        game.createTokens(FOOD);
      } else if (permanent.counters >= SAGA_LAST_CHAPTER) {
        const foods = game.battlefield.filter(
          (other) => other.card === FOOD,
        ).length;
        game.createTokenGroup(new Array(foods).fill(HALFLING));
        game.sacrifice(permanent);
      }
    },
  },
  // ---------------------------------------------------------------- creatures entering
  {
    names: ['Merry, Warden of Isengard'],
    onEnter(game, permanent) {
      tutorPartner(game, permanent, 'Pippin, Warden of Isengard');
    },
    onAnotherOfOursEnters(game, permanent, entered) {
      if (
        entered.card.types.has('artifact') &&
        permanent.useLimitedAbility(TRIGGER)
      )
        game.createTokens(LIFELINK_SOLDIER);
    },
  },
  {
    names: ['Pippin, Warden of Isengard'],
    activatedAbilities: [
      makeFoodAbility(),
      {
        // "activate only as a sorcery" is left to the deck (it uses it in its combat)
        name: 'pump',
        tapsIt: true,
        canActivate: (game, _pippin, chosen) =>
          foodsToSacrifice(game, PIPPIN_PUMP_FOODS, chosen) !== null,
        resolve(game, pippin, chosen) {
          const foods = foodsToSacrifice(game, PIPPIN_PUMP_FOODS, chosen)!;
          for (const food of foods) game.sacrifice(food);
          game.say('Pippin: other creatures get +3/+3 and haste');
          for (const creature of game.creatures())
            if (creature !== pippin)
              game.giveUntilEndOfTurn(creature, {
                power: 3,
                toughness: 3,
                keywords: ['haste'],
              });
        },
      },
    ],
    onEnter(game, permanent) {
      tutorPartner(game, permanent, 'Merry, Warden of Isengard');
    },
  },
  {
    names: ['Belladonna Took'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the modes come in a fixed order (life, a card, counters), one each turn.
    onAnotherOfOursEnters(game, belladonna, entered) {
      if (!entered.token) return;
      if (belladonna.useLimitedAbility('life')) game.gainLife(1);
      else if (belladonna.useLimitedAbility('draw')) game.draw(1);
      else if (belladonna.useLimitedAbility('counters'))
        for (const creature of game.creatures()) game.addCounters(creature, 1);
    },
  },
  {
    names: ['Mentor of the Meek'],
    onAnotherOfOursEnters(game, permanent, entered) {
      if (
        entered.card.isCreature &&
        game.power(entered) <= 2 &&
        game.paysToDraw(permanent.card.name) &&
        game.pay(new Cost(1))
      )
        game.draw(1);
    },
  },
  {
    names: ['Marionette Apprentice'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: fabricate 1 is always a Servo (the deck doesn't choose).
    onEnter(game) {
      game.createTokens(SERVO);
    },
    onOurPermanentDies(game, permanent, dead) {
      if (dead !== permanent && isArtifactOrCreature(dead.card))
        game.drainEach(1);
    },
  },
  {
    names: ['Marionette Master'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: fabricate 3 is always the counters (the deck doesn't choose).
    onEnter(game, permanent) {
      game.addCounters(permanent, 3);
    },
    onOurPermanentDies(game, permanent, dead) {
      if (dead.card.types.has('artifact'))
        game.targetOpponentLosesLife(
          game.power(permanent),
          permanent.card.name,
        );
    },
  },
  {
    names: ['Agent of the Iron Throne'],
    // each of our commanders on the battlefield has the drain
    onOurPermanentDies(game, _permanent, dead) {
      if (!isArtifactOrCreature(dead.card)) return;
      const commanders = game.battlefield.filter((permanent) =>
        game.commanderNames.includes(permanent.card.name),
      ).length;
      if (commanders > 0) game.drainEach(commanders);
    },
  },
  {
    names: ['Farmer Cotton'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: X is 0 when it enters without being cast (a reanimation, a blink).
    onEnter(game) {
      const x = game.xOfSpellBeingCast;
      if (x > 0)
        game.createTokenGroup([
          ...new Array(x).fill(HALFLING),
          ...new Array(x).fill(FOOD),
        ]);
    },
  },
  {
    names: ['The Notary Hobbits'],
    // {T}: {C} for each Halfling we control
    manaSourceKind(game) {
      const halflingCount = game
        .creatures()
        .filter((creature) =>
          hasCreatureType(creature.card, 'Halfling'),
        ).length;
      return halflingCount > 0 ? `C${halflingCount}` : null;
    },
    onEnter(game, permanent) {
      if (!permanent.token)
        game.createTokenGroup([permanent.card, permanent.card]);
    },
  },
  {
    names: ['Shire Shirriff'],
    // (the exiled creature stays exiled when it leaves)
    onEnter(game, permanent) {
      const token = game.tokenToSacrificeFor(permanent.card.name);
      if (!token) return;
      game.sacrifice(token);
      game.podSnipe(EXILE_CREATURE, permanent.card.name);
    },
  },
];

function isArtifactOrCreature(card: CardDef): boolean {
  return card.isCreature || card.types.has('artifact');
}

/** Partner with: the partner comes from the library to hand (a token doesn't fetch it). */
function tutorPartner(
  game: GameCore,
  permanent: Permanent,
  partnerName: string,
): void {
  if (permanent.token) return;
  game.searchLibrary(() => {
    const card = game.library.find(
      (candidate) => candidate.name === partnerName,
    );
    if (!card) return;
    game.takeCardIfThere(card, 'library');
    game.shuffle();
    game.putCard(card, 'hand');
    game.say('partner: tutor', card);
  });
}
