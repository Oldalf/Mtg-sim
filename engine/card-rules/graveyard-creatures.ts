/**
 * Creatures that fill our graveyard or use it: mills, graveyard tutors, the graveyard count, copies of creatures that
 * came back from it. Which card a graveyard tutor takes is the deck's choice (cardToPutInGraveyard); which creatures
 * Protean Hulk fetches too (battlefieldValue).
 */
import { firstMax } from '../util/lists';
import type { CardRules } from './card-rules';

export const GRAVEYARD_CREATURES: CardRules[] = [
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
    onAnotherOfOursEnters(game, permanent, entered, from) {
      // a creature of ours entered from a graveyard: a token copy of it (once each turn)
      if (from !== 'graveyard' || !entered.card.isCreature) return;
      if (!game.useOnceEachTurn('Twilight Diviner')) return;
      game.say('  Twilight Diviner copies', entered.card);
      game.enter(entered.card, 'token', { token: true });
    },
    // CHECK WHEN ANOTHER DECK PLAYS IT: a creature cast from a graveyard (not put onto the battlefield from it) does not count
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
      for (const card of top)
        if (card === land) game.putCard(card, 'hand');
        else game.toGraveyard(card, true);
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
    onEnter(game) {
      // 1 damage to target opponent for each creature card in our graveyard
      const target = game.chooseTargetOpponent();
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
