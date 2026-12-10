/**
 * Offering (rule 702.48): "Moonfolk offering" lets Patron of the Moon be cast by sacrificing a Moonfolk and paying the
 * difference in mana costs, colour included. Which creature to sacrifice, and when, is the deck's choice.
 */
import { Cost, hasCreatureType } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import { permanentSpellCastTriggers, rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';
import type { Permanent } from './game-types';

/** What casting the card by sacrificing this creature costs: its mana cost less the creature's, pip by pip. */
export function offeringCost(card: CardDef, sacrificed: Permanent): Cost {
  const cost = card.cost;
  const sacrificedCost = sacrificed.card.cost;
  const difference = (mana: number, sacrificedMana: number) =>
    Math.max(0, mana - sacrificedMana);
  const sacrificedHybrid = [...sacrificedCost.hybrid];
  const hybridLeft = cost.hybrid.filter((pip) => {
    const match = sacrificedHybrid.indexOf(pip);
    if (match < 0) return true;
    sacrificedHybrid.splice(match, 1);
    return false;
  });
  return new Cost(
    difference(cost.generic, sacrificedCost.generic),
    difference(cost.blue, sacrificedCost.blue),
    difference(cost.black, sacrificedCost.black),
    hybridLeft,
    difference(cost.white, sacrificedCost.white),
    difference(cost.red, sacrificedCost.red),
    difference(cost.green, sacrificedCost.green),
  );
}

/** Can the card in hand be cast by sacrificing this creature of ours (it has the card's offering type)? */
export function canCastWithOffering(
  game: GameCore,
  card: CardDef,
  sacrificed: Permanent,
): boolean {
  const offeringType = rulesOf(card)?.offeringType;
  return (
    offeringType !== undefined &&
    game.canCastSpells() &&
    game.hand.includes(card) &&
    game.battlefield.includes(sacrificed) &&
    hasCreatureType(sacrificed.card, offeringType)
  );
}

/** Casts the card from hand by sacrificing the creature and paying the difference. False when it can't. */
export function castWithOffering(
  game: GameCore,
  card: CardDef,
  sacrificed: Permanent,
): boolean {
  if (!canCastWithOffering(game, card, sacrificed)) return false;
  const cost = offeringCost(card, sacrificed);
  if (!game.pay(cost)) return false;
  game.say(
    `${rulesOf(card)!.offeringType!.toLowerCase()} offering: sacrifice ${sacrificed.card.name} for ${card.name}`,
  );
  game.sacrifice(sacrificed);
  game.takeCard(card, 'hand');
  game.spellsCast += 1;
  if (card.isCreature) game.creatureSpellsCastThisTurn += 1;
  game.weCastSpellSpending(card, cost.manaValue);
  if (game.podCounters(card)) {
    game.putCard(card, 'graveyard');
    return true;
  }
  game.enter(card);
  permanentSpellCastTriggers(game, card, cost.manaValue);
  return true;
}
