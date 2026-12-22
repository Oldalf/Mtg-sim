/**
 * Casting a card for another cost than its mana cost: evoke (rule 702.74: Shriekmaw) from hand, and escape (rule
 * 702.138: Woe Strider) from the graveyard, also the escape Underworld Breach gives every nonland card in our
 * graveyard. When to do any of them is the deck's choice.
 */
import { Cost } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import { permanentSpellCastTriggers, rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';
import { castAndResolveInstantOrSorcery, castPermanentSpell } from './casting';

export const UNDERWORLD_BREACH = 'Underworld Breach';
/** Underworld Breach's escape: the card's mana cost and this many other cards of our graveyard exiled. */
const BREACH_CARDS_TO_EXILE = 3;

/** The black card of our hand that Grief's evoke exiles (the deck chooses: cardToExileToEvoke), or null. */
function blackCardToExileToEvoke(
  game: GameCore,
  card: CardDef,
): CardDef | null {
  const candidates = game.hand.filter(
    (inHand) => inHand !== card && inHand.isBlack,
  );
  return candidates.length ? game.cardToExileToEvoke(candidates) : null;
}

/** Casts the card from hand for its evoke cost (mana, or Grief's exiled black card): it enters, then it is
 *  sacrificed. False when it can't. */
export function castWithEvoke(game: GameCore, card: CardDef): boolean {
  const rules = rulesOf(card);
  if (!game.canCastSpells() || !game.hand.includes(card)) return false;
  const exiledForCost = rules?.evokeExilesBlackCardFromHand
    ? blackCardToExileToEvoke(game, card)
    : null;
  if (rules?.evokeExilesBlackCardFromHand ? !exiledForCost : !rules?.evokeCost)
    return false;
  const evokeCost = Cost.parse(rules?.evokeCost ?? '');
  const cost = game.effectiveCost(card, evokeCost);
  if (!game.isSpellAllowedByStax(card, cost, true) || !game.pay(cost))
    return false;
  if (exiledForCost) {
    game.takeCard(exiledForCost, 'hand');
    game.putCard(exiledForCost, 'exile');
  }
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

/** Casts an instant or sorcery of our graveyard that Snapcaster Mage gave flashback this turn (its mana cost); it is
 *  exiled after. False when it can't. */
export function castWithGrantedFlashback(
  game: GameCore,
  card: CardDef,
): boolean {
  if (
    !game.cardsWithGrantedFlashback.includes(card) ||
    !game.graveyard.includes(card) ||
    !game.canCastSpells()
  )
    return false;
  const wasCast = castAndResolveInstantOrSorcery(
    game,
    card,
    'graveyard',
    null,
    null,
    {},
  );
  if (wasCast)
    game.cardsWithGrantedFlashback.splice(
      game.cardsWithGrantedFlashback.indexOf(card),
      1,
    );
  return wasCast;
}

/** Casts the instant or sorcery from hand for its other cost (CardRules.otherCost: Gush's two Islands) and not its mana
 *  cost. False when it can't. */
export function castWithOtherCost(game: GameCore, card: CardDef): boolean {
  const otherCost = rulesOf(card)?.otherCost;
  if (!otherCost || !game.hand.includes(card) || !game.canCastSpells())
    return false;
  const noMana = new Cost();
  if (
    !otherCost.canPay(game, card) ||
    !game.isSpellAllowedByStax(card, game.effectiveCost(card, noMana), true)
  )
    return false;
  otherCost.pay(game, card);
  return game.castInstantOrSorcery(card, false, noMana);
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
  if (!game.isSpellAllowedByStax(card, cost, false) || !game.pay(cost))
    return false;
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

/** Can this card of our graveyard be cast with Underworld Breach's escape now (Breach out, a nonland card, three other
 *  cards to exile, the mana)? */
export function canEscapeWithBreach(game: GameCore, card: CardDef): boolean {
  return (
    game.isOnBattlefield(UNDERWORLD_BREACH) &&
    card.land === null &&
    game.graveyard.includes(card) &&
    game.graveyard.length > BREACH_CARDS_TO_EXILE &&
    game.canCastSpells() &&
    game.isSpellAllowedByStax(
      card,
      game.effectiveCost(card, null, true),
      false,
    ) &&
    game.canPay(game.effectiveCost(card, null, true), card.isInstantOrSorcery)
  );
}

/** Casts the card from our graveyard with Underworld Breach's escape: its mana cost, and three other cards of our
 *  graveyard exiled (the deck picks them: cardsToExileForEscape). An instant or sorcery goes back to the graveyard
 *  after (escape does not exile it); a permanent enters. False when it can't. */
export function castWithBreachEscape(game: GameCore, card: CardDef): boolean {
  if (!canEscapeWithBreach(game, card)) return false;
  const exiled = game.cardsToExileForEscape(card, BREACH_CARDS_TO_EXILE);
  if (!exiled) return false;
  for (const exiledCard of exiled) {
    game.takeCard(exiledCard, 'graveyard');
    game.putCard(exiledCard, 'exile');
  }
  if (card.isInstantOrSorcery)
    return castAndResolveInstantOrSorcery(game, card, 'escape', null, null, {});
  const manaSpent = game.effectiveCost(card).manaValue;
  if (!castPermanentSpell(game, card, 'graveyard')) return false;
  permanentSpellCastTriggers(game, card, manaSpent);
  return true;
}
