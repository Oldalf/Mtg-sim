/** Places the cards on A4 sheets: alphabetical, with the two sides of a card next to each other in one row. */
import type { Picture } from './pictures';

export const COLUMNS = 3;
export const ROWS = 3;

/** A place on the sheet; null stays empty. */
export type Place = Picture | null;

/** The sides of each card together, front first, sorted by card name. */
function groupByCard(pictures: Picture[]): Picture[][] {
  const picturesOfCard = new Map<string, Picture[]>();
  for (const picture of pictures)
    picturesOfCard.set(picture.cardName, [
      ...(picturesOfCard.get(picture.cardName) ?? []),
      picture,
    ]);
  return [...picturesOfCard.values()]
    .map((cardPictures) =>
      cardPictures.sort((one, other) => (one.side ?? 1) - (other.side ?? 1)),
    )
    .sort(([one], [other]) => one.cardName.localeCompare(other.cardName, 'en'));
}

/** Fills the rows from left to right. When both sides of a card don't fit in the row any more, the next one-sided card
 *  goes first; without one the last place stays empty. */
export function placeOnSheets(pictures: Picture[]): Place[][] {
  const cardsToPlace = groupByCard(pictures);
  const places: Place[] = [];
  while (cardsToPlace.length > 0) {
    const roomInRow = COLUMNS - (places.length % COLUMNS);
    const nextCard = cardsToPlace.findIndex((card) => card.length <= roomInRow);
    if (nextCard === -1) places.push(null);
    else places.push(...cardsToPlace.splice(nextCard, 1)[0]);
  }
  const sheets: Place[][] = [];
  for (let i = 0; i < places.length; i += COLUMNS * ROWS)
    sheets.push(places.slice(i, i + COLUMNS * ROWS));
  return sheets;
}
