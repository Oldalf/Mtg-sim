/**
 * Creatures that fill our graveyard or use it: mills, graveyard tutors, the graveyard count, copies of creatures that
 * came back from it. Which card a graveyard tutor takes is the deck's choice (cardToPutInGraveyard); which creatures
 * Protean Hulk fetches too (battlefieldValue).
 */
import { firstMax } from '../util/lists';
import type { CardRules } from './card-rules';
import * as C from '../cards/cards';
import { Cost } from '../cards/cards';
import { DEATHTOUCH_SNAKE, MOBILIZE_WARRIOR } from '../cards/tokens';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { TRIGGER } from '../game/game-types';
import { fetchLand } from '../game/land-search';
import { creatureToSacrifice } from './abilities';

/** +1/+1 for each creature card in our graveyard, for the creature itself (Wight of the Reliquary, Fiend Artisan). */
function bonusPerCreatureCardInGraveyard(
  game: GameCore,
  permanent: Permanent,
  creature: Permanent,
): number {
  return creature === permanent ? game.creaturesInGraveyard() : 0;
}

/** Ophiomancer: a deathtouch Snake if we control no Snake. */
function makeSnakeIfNone(game: GameCore): void {
  const hasSnake = game.battlefield.some((permanent) =>
    C.hasCreatureType(permanent.card, 'Snake'),
  );
  if (!hasSnake) game.createTokens(DEATHTOUCH_SNAKE);
}

export const GRAVEYARD_CREATURES: CardRules[] = [
  {
    names: ['Avenger of the Fallen'],
    // mobilize X (creature cards in our graveyard): tapped and attacking 1/1 Warriors, sacrificed at the next end step
    onAttacks(game, permanent) {
      const warriors = game.createTokens(
        MOBILIZE_WARRIOR,
        game.creaturesInGraveyard(),
        { tapped: true },
      );
      if (warriors.length)
        game.atBeginningOfNextEndStep(permanent.card, MOBILIZE_WARRIOR);
      return warriors;
    },
    atNextEndStep(game, warrior) {
      for (const token of game.battlefield.filter(
        (permanent) => permanent.card === warrior,
      ))
        game.sacrifice(token);
    },
  },
  {
    names: ['Fiend Artisan'],
    powerAndToughnessBonus: bonusPerCreatureCardInGraveyard,
  },
  {
    names: ['Wight of the Reliquary'],
    powerAndToughnessBonus: bonusPerCreatureCardInGraveyard,
    activatedAbilities: [
      {
        // {T}, sacrifice another creature: a land card onto the battlefield tapped
        name: 'land',
        tapsIt: true,
        canActivate: (game, wight, chosen) =>
          creatureToSacrifice(game, wight, chosen) !== null,
        resolve(game, wight, chosen) {
          game.sacrifice(creatureToSacrifice(game, wight, chosen)!);
          game.say('Wight of the Reliquary fetches a land');
          fetchLand(game, 'any', true);
        },
      },
    ],
  },
  {
    names: ['Skull Prophet'],
    activatedAbilities: [
      {
        name: 'mill',
        tapsIt: true,
        resolve(game) {
          game.say('Skull Prophet mills two');
          game.millOurselves(2);
        },
      },
    ],
  },
  {
    names: ['Reassembling Skeleton'],
    graveyardAbilities: [
      {
        // {1}{B}: back from the graveyard, tapped
        name: 'return',
        canActivate: (game) => game.canPay(Cost.parse('{1}{B}')),
        resolve(game, skeleton) {
          if (!game.pay(Cost.parse('{1}{B}'))) return;
          game.reanimate(skeleton, { tapped: true });
        },
      },
    ],
  },
  {
    names: ['Ophiomancer'],
    // "at the beginning of each upkeep"
    onUpkeep: makeSnakeIfNone,
    onOpponentUpkeep: makeSnakeIfNone,
  },
  {
    names: ['Puppeteer Clique'],
    // a goldfish game has a stand-in for the opponent's creature card (stealCreatureCards)
    onEnter(game, clique) {
      for (const stolen of game.stealCreatureCards(Infinity, 1)) {
        stolen.sick = false; // it gains haste
        game.atBeginningOfNextEndStep(clique.card, stolen.card);
      }
    },
    atNextEndStep(game, stolenCard) {
      const stolen = game.battlefield.find(
        (permanent) => permanent.card === stolenCard,
      );
      if (stolen && game.takeFromBattlefieldIfThere(stolen))
        game.say('  Puppeteer Clique exiles', stolenCard);
    },
  },
  {
    names: ['Sepulchral Primordial'],
    onEnter(game) {
      game.stealCreatureCards(1);
    },
  },
  {
    names: ['Muldrotha, the Gravetide'],
    // during each of our turns, play a land and cast a permanent spell of each permanent type from our graveyard
    typesPlayableFromGraveyard: [
      'land',
      'artifact',
      'creature',
      'enchantment',
      'planeswalker',
      'battle',
    ],
  },
  {
    names: ['Crypt Incursion'],
    // exile all creature cards from target player's graveyard: 3 life each (the target: graveyardWithMostCreatureCards)
    resolve(game, spell) {
      const target = game.graveyardWithMostCreatureCards();
      if (target.slot !== null) {
        const exiled = game.exileCreatureCardsFromOpponentGraveyard(
          target.slot,
          spell.name,
        );
        game.gainLife(3 * exiled);
        return;
      }
      const creatureCards = game.graveyard.filter((card) => card.isCreature);
      for (const card of creatureCards) game.takeCard(card, 'graveyard');
      game.putCards(creatureCards, 'exile');
      game.gainLife(3 * creatureCards.length);
    },
  },
  {
    names: ['Avacyn, Angel of Horror'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a card another player owns (stolen) goes to its owner's graveyard and is not
    // returned; the card says "under your control" from any graveyard.
    onOurPermanentDies(game, permanent, dead) {
      // Avacyn or another nontoken creature of ours: back at the beginning of the next end step
      if (dead.token || !dead.card.isCreature) return;
      game.say('  Avacyn returns', dead.card, 'at the next end step');
      game.atBeginningOfNextEndStep(permanent.card, dead.card);
    },
    atNextEndStep(game, card) {
      if (!game.graveyard.includes(card)) return;
      game.say('Avacyn, Angel of Horror returns', card);
      game.reanimate(card);
    },
  },
  {
    names: ['Liliana the Repentant'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: its exhaust returns creature cards only (not planeswalker cards).
    activatedAbilities: [
      {
        name: 'return a creature',
        manaCost: '{5}{B}',
        isExhaust: true,
        canActivate: (game) => game.bestCreatureInGraveyard() !== null,
        resolve(game, liliana) {
          game.reanimate(game.bestCreatureInGraveyard()!);
          game.addCounters(liliana, 1);
        },
      },
    ],
    onAnotherOfOursEnters(game, _permanent, entered) {
      // another creature or planeswalker of ours enters: mill two
      if (entered.card.isCreature || entered.card.types.has('planeswalker'))
        game.millOurselves(2);
    },
  },
  {
    names: ['Twilight Diviner'],
    onEnter(game) {
      game.scry(2, true); // surveil 2
    },
    onAnotherOfOursEnters(game, diviner, entered, from) {
      // a creature of ours entered from a graveyard: a token copy of it (once each turn)
      if (from !== 'graveyard' || !entered.card.isCreature) return;
      if (!diviner.useLimitedAbility(TRIGGER)) return;
      game.say('  Twilight Diviner copies', entered.card);
      game.enter(entered.card, 'token', { token: true });
    },
  },
  {
    names: ["Stitcher's Supplier"],
    onEnter(game) {
      game.millOurselves(3);
    },
    onDies(game) {
      game.millOurselves(3);
    },
  },
  {
    names: ['Satyr Wayfinder'],
    onEnter(game) {
      // the top four: a land to hand, the rest to the graveyard
      const top = game.takeTopCardsOfLibrary(4);
      const land = top.find((card) => card.land !== null);
      if (land) game.putCard(land, 'hand');
      game.cardsFromLibraryToGraveyard(top.filter((card) => card !== land));
    },
  },
  {
    names: ['Vile Entomber'],
    onEnter(game) {
      game.tutorToGraveyard(() => true);
    },
  },
  {
    names: ['Lotleth Giant'],
    onEnter(game, permanent) {
      // 1 damage to target opponent for each creature card in our graveyard
      const target = game.targetOpponentFor(
        permanent.card.name,
        game.creaturesInGraveyard(),
      );
      if (target !== null)
        game.damageOpponent(target, game.creaturesInGraveyard());
      game.say(
        `  Lotleth Giant deals ${game.creaturesInGraveyard()}, ${game.describeOpponentLife()}`,
      );
    },
  },
  {
    names: ['Protean Hulk'],
    onDies(game) {
      // creatures with total mana value 6 or less onto the battlefield
      game.searchLibrary(() => {
        let budget = 6;
        for (;;) {
          const choices = game.library.filter(
            (card) => card.isCreature && card.manaValue <= budget,
          );
          if (!choices.length) break;
          const best = firstMax(choices, (card) => game.battlefieldValue(card));
          game.takeCardIfThere(best, 'library');
          budget -= best.manaValue;
          game.enter(best, 'library');
        }
        game.shuffle();
      });
    },
  },
];
