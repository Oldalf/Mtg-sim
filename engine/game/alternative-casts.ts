/**
 * Casting a creature for another cost than its mana cost: evoke (rule 702.74: Shriekmaw) from hand, and escape (rule
 * 702.138: Woe Strider) from the graveyard. When to do either is the deck's choice.
 */
import { Cost } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import { permanentSpellCastTriggers, rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';

/** Casts the card from hand for its evoke cost: it enters, then it is sacrificed. False when it can't. */
export function castWithEvoke(game: GameCore, card: CardDef): boolean {
  const evokeCost = rulesOf(card)?.evokeCost;
  if (!evokeCost || !game.canCastSpells() || !game.hand.includes(card))
    return false;
  const cost = game.effectiveCost(card, Cost.parse(evokeCost));
  if (!game.pay(cost)) return false;
  game.takeCard(card, 'hand');
  countCreatureSpell(game);
  game.sayEvent('cast', 'evoke', card);
  game.weCastSpellSpending(card, cost.manaValue);
  if (game.podCounters(card)) {
    game.putCard(card, 'graveyard');
    return true;
  }
  const permanent = game.enter(card);
  permanentSpellCastTriggers(game, card, cost.manaValue);
  if (game.battlefield.includes(permanent)) game.sacrifice(permanent);
  return true;
}

/** Casts the card from our graveyard with escape: the deck picks the cards exiled (cardsToExileForEscape). False
 *  when it can't. */
export function castWithEscape(game: GameCore, card: CardDef): boolean {
  const escape = rulesOf(card)?.escape;
  if (!escape || !game.canCastSpells() || !game.graveyard.includes(card))
    return false;
  const exiled = game.cardsToExileForEscape(card, escape.cardsToExile);
  if (!exiled) return false;
  const cost = game.effectiveCost(card, Cost.parse(escape.manaCost));
  if (!game.pay(cost)) return false;
  for (const exiledCard of exiled) {
    game.takeCard(exiledCard, 'graveyard');
    game.putCard(exiledCard, 'exile');
  }
  game.takeCard(card, 'graveyard');
  countCreatureSpell(game);
  game.sayEvent('cast', 'cast with escape', card);
  game.weCastSpellSpending(card, cost.manaValue);
  if (game.podCounters(card)) {
    game.putCard(card, 'graveyard');
    return true;
  }
  const permanent = game.enter(card, 'graveyard');
  game.addCounters(permanent, escape.counters);
  permanentSpellCastTriggers(game, card, cost.manaValue);
  return true;
}

function countCreatureSpell(game: GameCore): void {
  game.spellsCast += 1;
  game.creatureSpellsCastThisTurn += 1;
}
