/** What a cut test can pick from a decklist: the cards to cut and the basic land that replaces them. */
import type { DecklistAnswer, DecklistCard } from '../../../../../api-types';

/** A land by its front face: a double-faced spell with a land on its back can still be cut. */
function isLand(card: DecklistCard): boolean {
  return card.typeLine?.split(' // ')[0].includes('Land') ?? false;
}

function libraryOf(decklist: DecklistAnswer): DecklistCard[] {
  return decklist.sections.flatMap((section) => section.cards);
}

/** The nonland cards of the list (commanders apart), in the order of the list. */
export function cuttableCards(decklist: DecklistAnswer): string[] {
  return libraryOf(decklist)
    .filter((card) => !isLand(card))
    .map((card) => card.name);
}

/** The list's basic lands, the one with the most copies first. */
export function basicLands(decklist: DecklistAnswer): string[] {
  return libraryOf(decklist)
    .filter((card) => card.typeLine?.startsWith('Basic') && isLand(card))
    .sort((first, second) => second.count - first.count)
    .map((card) => card.name);
}
