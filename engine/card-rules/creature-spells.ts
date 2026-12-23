/**
 * Spells that use a permanent of ours: Eldritch Evolution (a creature sacrificed to find a bigger one), Saw in Half,
 * Victimize, the "sacrifice a creature" cost (Village Rites, Corrupted Conviction, Diabolic Intent) and Beseech the
 * Mirror's bargain. The deck passes the permanent (GameCore.castInstantOrSorceryChoosing).
 */
import { CardDef, makeTokenCopy } from '../cards/cards';
import { castCardWithoutPaying } from '../game/spell-copies';
import { permanentSpellCastTriggers, rulesOf } from './card-rules';
import type { GameCore } from '../game/game-core';
import type { AdditionalCost, CardRules } from './card-rules';

/** The creature sacrificed for the spell: the deck's pick, else the deck's choice (GameCore.creatureToSacrificeForSpell);
 *  null when we have none. */
function creatureToSacrificeForSpell(game: GameCore, spell: CardDef) {
  const chosen = game.permanentChosenForSpell;
  // (a pick that was sacrificed for the spell's mana, an Eldrazi Spawn, is gone: another one pays)
  if (chosen && game.battlefield.includes(chosen))
    return chosen.isCreature ? chosen : null;
  return game.creatureToSacrificeForSpell(spell);
}

/** "As an additional cost to cast this spell, sacrifice a creature" (Village Rites): after the mana, so it may be
 *  tapped for it first. */
export const SACRIFICE_A_CREATURE: AdditionalCost = {
  isPaidAfterMana: true,
  canPay: (game, spell) => creatureToSacrificeForSpell(game, spell) !== null,
  pay(game, spell) {
    const creature = creatureToSacrificeForSpell(game, spell);
    if (creature) game.sacrifice(creature);
  },
};

/** The mana value up to which a bargained Beseech the Mirror casts the card it found for free. */
const BESEECH_FREE_CAST_MANA_VALUE = 4;

/** Casts the card itself from exile without paying its mana cost: it is cast, so the cast triggers fire. */
function castExiledCardForFree(
  game: GameCore,
  card: CardDef,
  source: string,
): void {
  if (card.isInstantOrSorcery) {
    castCardWithoutPaying(game, card, source);
    return;
  }
  game.say('  cast for free', card);
  game.spellsCast += 1;
  if (card.isCreature) game.creatureSpellsCastThisTurn += 1;
  game.weCastSpellSpending(card, 0);
  permanentSpellCastTriggers(game, card, 0);
  if (game.podCounters(card)) game.putCard(card, 'graveyard');
  else game.enter(card, 'exile');
}

export const CREATURE_SPELLS: CardRules[] = [
  {
    names: ['Corrupted Conviction'],
    additionalCost: SACRIFICE_A_CREATURE,
    resolve(game, spell) {
      game.draw(2, spell.name);
    },
  },
  {
    names: ['Diabolic Intent'],
    additionalCost: SACRIFICE_A_CREATURE,
    resolve(game) {
      game.doTutor(() => true, false);
    },
  },
  {
    names: ['Beseech the Mirror'],
    // bargain: an artifact, enchantment or token of ours may be sacrificed as it is cast (the deck passes it, or casts
    // the spell without one)
    additionalCost: {
      isPaidAfterMana: true,
      canPay(game) {
        const chosen = game.permanentChosenForSpell;
        return (
          chosen === null ||
          chosen.token ||
          chosen.card.types.has('artifact') ||
          chosen.card.types.has('enchantment')
        );
      },
      pay(game) {
        const chosen = game.permanentChosenForSpell;
        if (chosen) game.sacrifice(chosen);
      },
    },
    resolve(game) {
      const isBargained = game.permanentChosenForSpell !== null;
      game.permanentChosenForSpell = null; // not the pick of the spell cast for free
      const found = game.searchLibrary(() => {
        const target = game.tutorTarget(() => true, false);
        if (target && game.opponentTakesFoundCard(target)) return null;
        if (target) {
          game.takeCard(target, 'library');
          game.shuffle();
        }
        return target;
      });
      if (!found) return;
      const additionalCost = rulesOf(found)?.additionalCost;
      if (
        isBargained &&
        found.manaValue <= BESEECH_FREE_CAST_MANA_VALUE &&
        found.land === null &&
        (!additionalCost || additionalCost.canPay(game, found))
      ) {
        additionalCost?.pay(game, found); // cast for free, but not without this
        castExiledCardForFree(game, found, 'Beseech the Mirror');
      } else game.putCard(found, 'hand');
    },
  },
  {
    names: ['Victimize'],
    // two creature cards of our graveyard are targeted, then we sacrifice a creature (as it resolves) and they return
    // tapped: the one sacrificed now can't be one of them
    resolve(game, spell) {
      const first = game.bestCreatureInGraveyard();
      const second = game.bestCreatureInGraveyard((card) => card !== first);
      const creature = creatureToSacrificeForSpell(game, spell);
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
      canPay: (game, spell) =>
        creatureToSacrificeForSpell(game, spell) !== null,
      pay(game, spell) {
        const creature = creatureToSacrificeForSpell(game, spell)!;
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
        if (game.opponentTakesFoundCard(chosen)) return;
        game.takeCardIfThere(chosen, 'library');
        game.shuffle();
        game.enter(chosen, 'library');
      });
    },
  },
  {
    names: ['Saw in Half'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only a creature of ours the deck picks (without one it does nothing); on an
    // opponent's creature it is pod removal (answers.ts, 'half-copies'); a token's copy takes the printed card of its
    // name.
    resolve(game) {
      const target = game.permanentChosenForSpell;
      if (!target || !game.battlefield.includes(target)) return;
      // two token copies with half its power and half its toughness, rounded up
      const copy = makeTokenCopy(target.card, {
        power: Math.ceil(game.power(target) / 2),
        toughness: Math.ceil(game.toughness(target) / 2),
      });
      // (the spell is still on the stack: the copies' enter triggers wait until it is in the graveyard)
      game.afterSpellResolves.push(() => {
        game.dies(target);
        game.createTokens(copy, 2);
      });
    },
  },
];
