/**
 * Adventures (rule 715): the card's instant or sorcery half is cast from hand (its rule's `adventure`), then the card
 * waits in exile on its adventure (GameCore.cardsOnAdventure), and its permanent half may be cast from there. When to
 * cast either half is the deck's choice. (Promise of Aclazotz's Foul Rebirth, which sacrifices a creature, is in
 * sacrifice-outlets.ts.)
 */
import { Cost } from '../cards/cards';
import type { CardDef } from '../cards/cards';
import { rulesOf } from '../card-rules/card-rules';
import type { GameCore } from './game-core';

/** The adventure's mana cost (before cost changes), or null if the card has no adventure rule. */
export function adventureCost(card: CardDef): Cost | null {
  const adventure = rulesOf(card)?.adventure;
  return adventure ? Cost.parse(adventure.manaCost) : null;
}

/** Casts the card's adventure from hand: it resolves, then the card goes to exile on its adventure. False when it
 *  can't be cast or paid. */
export function castAdventure(game: GameCore, card: CardDef): boolean {
  const adventure = rulesOf(card)?.adventure;
  if (!adventure || !game.canCastSpells() || !game.hand.includes(card))
    return false;
  const cost = game.effectiveCost(card, Cost.parse(adventure.manaCost));
  if (!game.pay(cost, true)) return false;
  game.takeCard(card, 'hand');
  game.sayEvent('cast', `cast ${adventure.name} (adventure of`, card, ')');
  game.spellsCast += 1;
  game.weCastSpell(card);
  adventure.resolve(game);
  game.putCard(card, 'exile');
  game.cardsOnAdventure.push(card);
  return true;
}

/** Cast a card that is on an adventure in exile as its permanent half (Promise of Aclazotz, Beanstalk Giant). */
export function castFromAdventure(game: GameCore, card: CardDef): boolean {
  if (!game.cardsOnAdventure.includes(card) || !game.exile.includes(card))
    return false;
  if (!game.pay(game.effectiveCost(card), false)) return false;
  game.cardsOnAdventure.splice(game.cardsOnAdventure.indexOf(card), 1);
  game.takeCard(card, 'exile');
  game.spellsCast += 1;
  game.sayEvent('cast', 'cast from its adventure', card);
  game.weCastSpell(card);
  game.enter(card, 'exile');
  return true;
}
