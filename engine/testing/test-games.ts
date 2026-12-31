/** Small games to test cards in. */
import * as C from '../cards/cards';
import type { GameCore } from '../game/game-core';
import { Permanent } from '../game/game-types';
import type { Deck } from '../run/runner';
import { Rng } from '../util/rng';

/** A goldfish game with an empty hand and these cards in the library, among 40 Islands. */
export function newGame(
  allDecks: Record<string, Deck>,
  library: string[] = [],
) {
  const deck = allDecks.goldfish;
  const game = new deck.Game(
    [],
    [...library, ...new Array(40).fill('Island')],
    new Rng(1),
    { ...deck.config },
    false,
  );
  game.mayHaveStaticEffects = true;
  return game;
}
export type TestGame = ReturnType<typeof newGame>;

/** Puts a card onto the battlefield, ready to attack and tap. Its enter triggers do not run. */
export function putOnBattlefield(
  game: GameCore<unknown>,
  cardName: string,
): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}
