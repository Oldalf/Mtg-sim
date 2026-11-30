/**
 * Cards that cast a copy of a card without paying its mana cost (GameCore.castCopyWithoutPaying, spell-copies.ts):
 * Arcane Bombardment, Mysterious Stranger, Torrential Gearhulk. What each picks is in its rule.
 */
import type { CardDef } from '../cards/cards';
import { ANSWERS } from '../game/answers';
import type { GameCore } from '../game/game-core';
import { firstMax } from '../util/lists';
import type { CardRules } from './card-rules';

export const FREE_CASTS: CardRules[] = [
  {
    names: ['Arcane Bombardment'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: the first instant or sorcery of another player's turn isn't counted.
    onWeCastSpell(game, bombardment, spell) {
      // our first instant or sorcery each turn: exile an instant or sorcery card from our graveyard at random, then
      // cast a copy of each card exiled with it, free
      if (!spell.isInstantOrSorcery || !game.isOurTurn() || game.isCast !== 1)
        return;
      const exiled = randomInstantOrSorceryInGraveyard(game);
      if (exiled) {
        game.moveCard(exiled, 'graveyard', 'exile');
        bombardment.cardsExiledWithIt = [
          ...(bombardment.cardsExiledWithIt ?? []),
          exiled,
        ];
      }
      for (const card of bombardment.cardsExiledWithIt ?? [])
        game.castCopyWithoutPaying(card, bombardment.card.name);
    },
  },
  {
    names: ['Mysterious Stranger'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: only our graveyard is seen. In a pod another graveyard almost always has an
    // instant or sorcery too (the copy needs two exiled), so ours is cast; in a goldfish game nothing is.
    onEnter(game, stranger) {
      if (!game.inArena()) return;
      const card = randomInstantOrSorceryInGraveyard(game);
      if (!card) return;
      game.moveCard(card, 'graveyard', 'exile');
      game.castCopyWithoutPaying(card, stranger.card.name);
    },
  },
  {
    names: ['Torrential Gearhulk'],
    // CHECK WHEN ANOTHER DECK PLAYS IT: an answer (a counterspell, removal) is never cast: there is nothing to answer
    // as it enters.
    onEnter(game, gearhulk) {
      // the best instant card in our graveyard, cast free, then exiled
      const instants = game.graveyard.filter(
        (card) => card.isInstant && !ANSWERS[card.name],
      );
      if (!instants.length) return;
      const card = firstMax(instants, (instant) => game.cardValue(instant));
      game.moveCard(card, 'graveyard', 'exile');
      game.castCopyWithoutPaying(card, gearhulk.card.name);
    },
  },
];

function randomInstantOrSorceryInGraveyard(game: GameCore): CardDef | null {
  const spells = game.graveyard.filter((card) => card.isInstantOrSorcery);
  if (!spells.length) return null;
  return spells[Math.floor(game.rng.random() * spells.length)];
}
