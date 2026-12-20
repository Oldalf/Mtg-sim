/**
 * Spells that return a permanent card of any kind from our graveyard to the battlefield.
 *   Sevinne's Reclamation: a permanent card with mana value 3 or less. Cast from the graveyard (flashback, which the
 *   deck pays: castInstantOrSorcery), it is copied once: a second card returns.
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import { firstMax } from '../util/lists';
import type { CardRules } from './card-rules';

const RECLAMATION_MOST_MANA_VALUE = 3;

/** The permanent card of our graveyard with mana value 3 or less that we most want on the battlefield, or null. */
function bestSmallPermanentCardInGraveyard(game: GameCore): CardDef | null {
  const cards = game.graveyard.filter(
    (card) =>
      !card.isInstantOrSorcery && card.manaValue <= RECLAMATION_MOST_MANA_VALUE,
  );
  return cards.length
    ? firstMax(cards, (card) => game.battlefieldValue(card))
    : null;
}

function returnSmallPermanentCard(game: GameCore): void {
  const card = bestSmallPermanentCardInGraveyard(game);
  if (!card) return;
  game.takeCard(card, 'graveyard');
  game.enter(card, 'graveyard');
  game.say('  returned to the battlefield', card);
}

export const GRAVEYARD_RETURNS: CardRules[] = [
  {
    // CHECK WHEN ANOTHER DECK PLAYS IT: only our own graveyard is a target; the copy is always made when the spell was
    // cast from the graveyard (its second target is the next best card).
    names: ["Sevinne's Reclamation"],
    resolve(game, _spell, howCast) {
      returnSmallPermanentCard(game);
      if (howCast.fromGraveyard) returnSmallPermanentCard(game);
    },
  },
];
