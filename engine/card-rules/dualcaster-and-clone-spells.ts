/**
 * The red sorceries that make a hasty token copy of a creature until the end step (Twinflame, Molten Duplication, Heat
 * Shimmer, Electroduplicate, Kindle the Inner Flame), and Dualcaster Mage, which copies one of them onto itself.
 *
 * The loop: cast a clone spell on a creature of ours, flash in Dualcaster Mage in response: its enter trigger copies
 * the spell, and the copy targets Dualcaster Mage. The hasty token copy enters, copies the spell (still on the stack)
 * again, and so on: endless hasty 2/2s. It is not played step by step: dualcasterLoop says it can be done, and a deck
 * declares what it wins with it (an attack, so before combat).
 */
import { CardDef, Cost, makeTokenCopy } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent } from '../game/game-types';
import { firstMax } from '../util/lists';
import type { CardRules } from './card-rules';

export const DUALCASTER_MAGE = 'Dualcaster Mage';
export const HASTY_CLONE_SPELLS = [
  'Twinflame',
  'Molten Duplication',
  'Heat Shimmer',
  'Electroduplicate',
  'Kindle the Inner Flame',
];

/** The creature a clone spell copies: the deck's pick (permanentChosenForSpell), else the one of ours we want most
 *  on the battlefield. */
function creatureToCopy(game: GameCore): Permanent | null {
  const chosen = game.permanentChosenForSpell;
  if (chosen && game.battlefield.includes(chosen) && chosen.isCreature)
    return chosen;
  const creatures = game.creatures();
  return creatures.length
    ? firstMax(creatures, (creature) => game.battlefieldValue(creature.card))
    : null;
}

/** The pieces of the Dualcaster loop in hand, if the loop can be done now: Dualcaster Mage, a clone spell (the
 *  cheapest), a creature of ours for its first target, and the mana for both. Null otherwise. */
export function dualcasterLoop(
  game: GameCore,
): { dualcaster: CardDef; cloneSpell: CardDef; cost: Cost } | null {
  const dualcaster = game.hand.find((card) => card.name === DUALCASTER_MAGE);
  if (!dualcaster || !game.creatures().length) return null;
  const cloneSpells = game.hand
    .filter((card) => HASTY_CLONE_SPELLS.includes(card.name))
    .sort((first, second) => first.manaValue - second.manaValue);
  for (const cloneSpell of cloneSpells) {
    const cost = game
      .effectiveCost(cloneSpell)
      .plus(game.effectiveCost(dualcaster));
    if (game.canPay(cost, true)) return { dualcaster, cloneSpell, cost };
  }
  return null;
}

export const DUALCASTER_AND_CLONE_SPELLS: CardRules[] = [
  {
    names: HASTY_CLONE_SPELLS,
    // CHECK WHEN ANOTHER DECK PLAYS IT: one target only (Twinflame's strive), Heat Shimmer on our own creatures only,
    // the flashbacks of Electroduplicate and Kindle the Inner Flame, and Molten Duplication on an artifact are not
    // modelled; the token leaves at the end step without dying (Molten Duplication, Electroduplicate and Kindle
    // sacrifice it: no death triggers).
    resolve(game, spell) {
      const target = creatureToCopy(game);
      if (!target) return;
      const copy = makeTokenCopy(target.card, {
        power: target.card.power,
        toughness: target.card.toughness,
      });
      game.say(spell, 'makes a hasty token copy of', target.card);
      const tokens = game.createTokens(copy);
      if (copy.types.has('legendary')) {
        // its enter trigger has run; the legend rule puts the copy away, and we keep the original
        game.say('  the legend rule: the copy of', target.card, 'goes');
        for (const token of tokens) game.takeFromBattlefieldIfThere(token);
        return;
      }
      for (const token of tokens)
        game.giveUntilEndOfTurn(token, { keywords: ['haste'] });
      game.atBeginningOfNextEndStep(spell, copy);
    },
    atNextEndStep(game, copy) {
      for (const token of game.battlefield.filter(
        (permanent) => permanent.card === copy,
      ))
        game.takeFromBattlefieldIfThere(token);
    },
  },
];
