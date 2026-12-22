/**
 * Doomsday: the pile is the deck's choice (GameCore.doomsdayPile), the card checks it and does the rest.
 */
import type { CardDef } from '../cards/cards';
import type { CardRules } from './card-rules';

const PILE_SIZE = 5;

/** The pile as the card allows it: only cards we have in the library or graveyard (each used once), at most five,
 *  filled up from the candidates in order when the deck chose fewer than it could. */
function validPile(candidates: CardDef[], wanted: CardDef[]): CardDef[] {
  const available = candidates.slice();
  const pile: CardDef[] = [];
  for (const card of [...wanted, ...candidates]) {
    if (pile.length === PILE_SIZE) break;
    const index = available.indexOf(card);
    if (index < 0) continue;
    available.splice(index, 1);
    pile.push(card);
  }
  return pile;
}

export const DOOMSDAY: CardRules[] = [
  {
    // Search the library and graveyard for five cards, exile the rest, put the five on top in any order; lose half our
    // life rounded up. The five are fewer when we have fewer cards.
    names: ['Doomsday'],
    resolve(game) {
      game.podAnnounceLibrarySearch();
      const candidates = [...game.library, ...game.graveyard];
      const pile = validPile(candidates, game.doomsdayPile(candidates.slice()));
      for (const card of pile)
        game.takeCard(
          card,
          game.library.includes(card) ? 'library' : 'graveyard',
        );
      const exiledFromLibrary = game.takeTopCardsOfLibrary(game.library.length);
      game.putCards(exiledFromLibrary, 'exile');
      for (const card of game.graveyard.slice())
        game.moveCard(card, 'graveyard', 'exile');
      game.putCardsOnTopOfLibrary(pile);
      game.say(
        `Doomsday pile (top first): ${pile.map((card) => card.name).join(', ')}`,
      );
      game.loseLife(Math.ceil(game.myLife / 2));
    },
  },
];
