/**
 * Black mana that needs more than a tap: Urborg makes every land a Swamp, Cabal Coffers turns {2} into {B} for each
 * Swamp (a ritual on the battlefield: the planner tries it, planner.ts), and Master of Dark Rites makes {B}{B}{B} for
 * a Vampire, Cleric or Demon spell by sacrificing another creature (spell-only mana: the deck casts with it,
 * engine/game/spell-only-mana.ts). Black Market grows with every creature that dies and adds its {B} in our first main
 * phase.
 */
import type { CardDef } from '../cards/cards';
import { hasCreatureType } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { ManaPool, Permanent } from '../game/game-types';
import type { CardRules } from './card-rules';

/** The mana Master of Dark Rites makes. */
const MASTER_OF_DARK_RITES_MANA = 3;

/** The Swamps we control (with Urborg, every land). */
export function swampCount(game: GameCore): number {
  return game.battlefield.filter((permanent) => game.swampTyped(permanent))
    .length;
}

function addToPool(game: GameCore, mana: Partial<ManaPool>): void {
  for (const manaType of Object.keys(mana) as (keyof ManaPool)[])
    game.pool[manaType] += mana[manaType] ?? 0;
}

const isVampireClericOrDemonSpell = (spell: CardDef) =>
  ['Vampire', 'Cleric', 'Demon'].some((creatureType) =>
    hasCreatureType(spell, creatureType),
  );

/** The other creature Master of Dark Rites is sacrificed for: the deck's pick (creatureToSacrificeFor). */
const creatureToSacrificeForMaster = (game: GameCore, master: Permanent) =>
  game.creatureToSacrificeFor(master);

export const BLACK_MANA: CardRules[] = [
  {
    names: ['Urborg, Tomb of Yawgmoth'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: "each land" means every player's: an opponent's Urborg doesn't make our lands
    // Swamps in a pod, and ours doesn't change theirs. A deck without black doesn't get the {B}.
    makesEveryLandASwamp: true,
  },
  {
    names: ['Cabal Coffers'],
    // (its LANDS entry makes no mana; with Urborg out it is a Swamp, so it taps for {B} too)
    activatedAbilities: [
      {
        name: 'mana',
        manaCost: '{2}',
        tapsIt: true,
        manaMade: (game) => ({ B: swampCount(game) }),
        resolve(game, coffers) {
          const swamps = swampCount(game);
          addToPool(game, { B: swamps });
          game.say(coffers.card, `adds ${swamps} {B}`);
        },
      },
    ],
  },
  {
    names: ['Master of Dark Rites'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the mana goes to one spell, and what it doesn't need is lost (it could pay for
    // a second Vampire, Cleric or Demon spell); a Cleric or Demon only by its printed type line.
    spellOnlyMana: (game, master, spell) =>
      isVampireClericOrDemonSpell(spell) &&
      creatureToSacrificeForMaster(game, master) !== null
        ? MASTER_OF_DARK_RITES_MANA
        : 0,
    spellOnlyManaColour: 'B',
    paySpellOnlyManaCost(game, master) {
      const creature = creatureToSacrificeForMaster(game, master);
      if (creature) game.sacrifice(creature);
    },
  },
  {
    names: ['Black Market'],
    // a charge counter (Permanent.otherCounters) whenever any creature dies; {B} for each as our first main phase begins
    onOurPermanentDies(game, market, dead) {
      if (dead.card.isCreature) game.addOtherCounters(market, 1);
    },
    onOtherPlayersCreatureDies(game, market) {
      game.addOtherCounters(market, 1);
    },
    onOurFirstMainPhase(game, market) {
      const chargeCounters = market.otherCounters ?? 0;
      if (chargeCounters === 0) return;
      game.pool.B += chargeCounters;
      game.say(market.card, `adds ${chargeCounters} {B}`);
    },
  },
];
