/**
 * A piece of the loop in our graveyard (binned by Scion of Halaster, Entomb or Intuition): with Gale out, a sorcery cast
 * from hand lets us cast that instant. Gale's trigger resolves before the sorcery does.
 */
import { CardDef } from '../../../engine/cards/cards';
import { WHEELS } from './cards';
import type { GaleFloodcallerMillGame } from './game';

export const cardInHand = (game: GaleFloodcallerMillGame, name: string) =>
  game.hand.find((card) => card.name === name);

/** The cheapest sorcery in hand that lets Gale cast this instant from our graveyard, both paid, or undefined. */
function sorceryForGale(
  game: GaleFloodcallerMillGame,
  instant: CardDef,
): CardDef | undefined {
  const instantCost = game.effectiveCost(instant, null, true);
  return game.hand
    .filter(
      (card) =>
        card.isSorcery &&
        !WHEELS.includes(card.name) &&
        game.canPay(game.effectiveCost(card).plus(instantCost), true),
    )
    .sort(
      (first, second) =>
        game.effectiveCost(first).manaValue -
        game.effectiveCost(second).manaValue,
    )[0];
}

const instantInGraveyard = (game: GaleFloodcallerMillGame, name: string) =>
  game.isGaleOut()
    ? game.graveyard.find((card) => card.name === name)
    : undefined;

/** Could we cast this instant now: from hand, or from our graveyard through Gale? (Its mana from hand is not
 *  checked.) */
export function isInstantAtHand(
  game: GaleFloodcallerMillGame,
  name: string,
): boolean {
  if (cardInHand(game, name)) return true;
  const instant = instantInGraveyard(game, name);
  return !!instant && !!sorceryForGale(game, instant);
}

/** Casts the instant from hand, or a sorcery for which Gale casts it from the graveyard. False when we can't. */
export function castInstantAtHand(
  game: GaleFloodcallerMillGame,
  name: string,
): boolean {
  const inHand = cardInHand(game, name);
  if (inHand) return game.castInstantOrSorcery(inHand);
  const instant = instantInGraveyard(game, name);
  const sorcery = instant && sorceryForGale(game, instant);
  if (!sorcery) return false;
  game.instantGaleMustCast = name;
  try {
    return game.castInstantOrSorcery(sorcery);
  } finally {
    game.instantGaleMustCast = null;
  }
}
