/**
 * The goldfish opponents' libraries as real cards, for an effect that exiles from them and lets us cast what it finds
 * (Etali). A goldfish game only counts how many cards each opponent's library holds (opponentLibrarySizes). A deck
 * that needs the cards names the decklists its opponents play (GameCore.goldfishOpponentDecklistFiles). The first time
 * an effect looks, each opponent gets one of those decks (a different one each while there are enough, picked with the
 * game's rng), shuffled with the rng, so a seed always gives the same cards. Nothing is built in a game that never
 * looks, so other decks' games and their random numbers stay the same.
 *
 * The size stays the truth: an opponent's library is the last `size` cards of its shuffled deck (the cards before them
 * were drawn), so its draws and mills need nothing here, and the shuffled decks never change (a copy of the game may
 * share them).
 */
import * as C from '../cards/cards';
import { CardDef, loadDecklist } from '../cards/cards';
import type { GameCore } from './game-core';

/** Each decklist file's library (no commander, no sideboard), read once. */
const libraryOfFile = new Map<string, readonly CardDef[]>();

function libraryOfDecklist(file: string): readonly CardDef[] {
  let library = libraryOfFile.get(file);
  if (library === undefined) {
    library = loadDecklist(file).library.map((cardName) => C.get(cardName));
    libraryOfFile.set(file, library);
  }
  return library;
}

/** Each opponent's deck in its shuffled order, built the first time it is needed; null when the deck names no
 *  decklists for its opponents. */
function goldfishOpponentLibraries(
  game: GameCore<unknown>,
): readonly (readonly CardDef[])[] | null {
  if (game.goldfishOpponentLibraries) return game.goldfishOpponentLibraries;
  const decklistFiles = game.goldfishOpponentDecklistFiles();
  if (!decklistFiles.length) return null;
  const filesInOrder = decklistFiles.slice();
  game.rng.shuffle(filesInOrder);
  game.goldfishOpponentLibraries = game.life.map((_, slot) => {
    const library = libraryOfDecklist(
      filesInOrder[slot % filesInOrder.length],
    ).slice();
    game.rng.shuffle(library);
    return library;
  });
  return game.goldfishOpponentLibraries;
}

/** Goldfish opponent `slot` exiles cards from the top of its library until it exiles a nonland card: the library
 *  shrinks by that many, and the card is returned (null when the library ran out first). With no decklists named, one
 *  card is counted off and nothing is found. */
export function exileFromGoldfishLibraryUntilNonland(
  game: GameCore<unknown>,
  slot: number,
): CardDef | null {
  const deckInOrder = goldfishOpponentLibraries(game)?.[slot];
  if (!deckInOrder) {
    game.millOpponent(slot, 1);
    return null;
  }
  const topOfLibrary = Math.max(
    0,
    deckInOrder.length - game.opponentLibrarySizes[slot],
  );
  let exiledCount = 0;
  let nonlandCard: CardDef | null = null;
  for (
    let index = topOfLibrary;
    index < deckInOrder.length && nonlandCard === null;
    index++
  ) {
    exiledCount++;
    if (deckInOrder[index].land === null) nonlandCard = deckInOrder[index];
  }
  // (a goldfish game counts only the library's size: millOpponent lowers it, and an opponent left with none is out)
  game.millOpponent(slot, exiledCount);
  return nonlandCard;
}
