/**
 * Spells cast for another cost than their mana cost (GameCore.effectiveCost takes the cheaper; additional costs such
 * as the commander tax still apply): World War Hulk's free red or green creature spell (a turn-long effect on
 * GameCore: isNextRedOrGreenCreatureSpellFree) and Hunting Velociraptor's prowl for Dinosaur spells (the hook
 * alternativeCost). Added for Etali (task 4 of step 13).
 */
import { Cost, hasCreatureType } from '../cards/cards';
import type { CardRules } from './card-rules';

const PROWL_COST = Cost.parse('{2}{R}');
const WORLD_WAR_HULK_COUNTERS = 3;
const SAGA_LAST_CHAPTER = 3;

export const ALTERNATIVE_COSTS: CardRules[] = [
  {
    names: ['World War Hulk'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the next lore counter comes at our upkeep (the card: after the draw step), as
    // for Azusa's Many Journeys; chapters II and III target our creature the deck would put counters on, and our
    // biggest.
    onEnter(game, saga) {
      saga.counters = 1; // chapter I
      game.isNextRedOrGreenCreatureSpellFree = true;
    },
    onUpkeep(game, saga) {
      saga.counters += 1;
      if (saga.counters === 2) {
        const creature = game.creatureForCounter();
        if (creature) game.addCounters(creature, WORLD_WAR_HULK_COUNTERS);
        return;
      }
      const biggest = game.biggestCreature();
      if (biggest)
        game.giveUntilEndOfTurn(biggest, {
          power: game.power(biggest),
          toughness: game.toughness(biggest),
          keywords: ['trample'],
        });
      if (saga.counters >= SAGA_LAST_CHAPTER) game.sacrifice(saga);
    },
  },
  {
    names: ['Hunting Velociraptor'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: a Dinosaur's combat damage counts only while the Velociraptor is on the
    // battlefield (the card: any time this turn).
    alternativeCost: (game, _velociraptor, spell) =>
      game.hasDinosaurDealtCombatDamageThisTurn &&
      hasCreatureType(spell, 'Dinosaur')
        ? PROWL_COST
        : null,
    onOurCreaturesDealCombatDamage(game, _velociraptor, connected) {
      if (
        connected.some((creature) => hasCreatureType(creature.card, 'Dinosaur'))
      )
        game.hasDinosaurDealtCombatDamageThisTurn = true;
    },
  },
];
