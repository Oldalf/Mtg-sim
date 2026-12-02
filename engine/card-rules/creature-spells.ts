/**
 * Spells on a creature of ours: Eldritch Evolution (sacrificed to find a bigger one), Saw in Half, Victimize and the
 * "sacrifice a creature" cost (Village Rites). The deck passes the creature (GameCore.castInstantOrSorceryChoosing).
 */
import { makeTokenCopy } from '../cards/cards';
import { firstMin } from '../util/lists';
import type { GameCore } from '../game/game-core';
import type { AdditionalCost, CardRules } from './card-rules';

/** The creature sacrificed for the spell: the deck's pick, else the one we'd miss least; null when we have none. */
function creatureToSacrificeForSpell(game: GameCore) {
  const chosen = game.permanentChosenForSpell;
  if (chosen) return chosen.isCreature ? chosen : null;
  const creatures = game.creatures();
  return creatures.length
    ? firstMin(creatures, (creature) => game.battlefieldValue(creature.card))
    : null;
}

/** "As an additional cost to cast this spell, sacrifice a creature" (Village Rites): after the mana, so it may be
 *  tapped for it first. */
export const SACRIFICE_A_CREATURE: AdditionalCost = {
  isPaidAfterMana: true,
  canPay: (game) => creatureToSacrificeForSpell(game) !== null,
  pay(game) {
    game.sacrifice(creatureToSacrificeForSpell(game)!);
  },
};

export const CREATURE_SPELLS: CardRules[] = [
  {
    names: ['Victimize'],
    // two creature cards of our graveyard are targeted, then we sacrifice a creature (as it resolves) and they return
    // tapped: the one sacrificed now can't be one of them
    resolve(game) {
      const first = game.bestCreatureInGraveyard();
      const second = game.bestCreatureInGraveyard((card) => card !== first);
      const creature = creatureToSacrificeForSpell(game);
      if (!creature) return;
      game.sacrifice(creature);
      for (const target of [first, second])
        if (target && game.graveyard.includes(target))
          game.reanimate(target, { tapped: true });
    },
  },
  {
    names: ['Eldritch Evolution'],
    // (exiled as it resolves: EXILES_ITSELF)
    additionalCost: {
      isPaidAfterMana: true,
      canPay: (game) => creatureToSacrificeForSpell(game) !== null,
      pay(game) {
        const creature = creatureToSacrificeForSpell(game)!;
        game.manaValueSacrificedForSpell = creature.card.manaValue;
        game.sacrifice(creature);
      },
    },
    resolve(game) {
      // a creature card with mana value up to the sacrificed one's plus 2, onto the battlefield (tutorTarget)
      const maximumManaValue = game.manaValueSacrificedForSpell + 2;
      game.say(`  search: mana value ${maximumManaValue} or less`);
      game.searchLibrary(() => {
        const cards = game.library.filter(
          (card) => card.isCreature && card.manaValue <= maximumManaValue,
        );
        if (!cards.length) return;
        const chosen =
          game.tutorTarget((card) => cards.includes(card), false) ?? cards[0];
        game.takeCardIfThere(chosen, 'library');
        game.shuffle();
        game.enter(chosen, 'library');
      });
    },
  },
  {
    names: ['Saw in Half'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only a creature of ours the deck picks (without one it does nothing); an
    // opponent's creature isn't modelled; a token's copy takes the printed card of its name.
    resolve(game) {
      const target = game.permanentChosenForSpell;
      if (!target || !game.battlefield.includes(target)) return;
      // two token copies with half its power and half its toughness, rounded up
      const copy = makeTokenCopy(target.card, {
        power: Math.ceil(game.power(target) / 2),
        toughness: Math.ceil(game.toughness(target) / 2),
      });
      game.dies(target);
      game.createTokens(copy, 2);
    },
  },
];
