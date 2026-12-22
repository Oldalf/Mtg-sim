/**
 * The deck calls of the API (PLAN.md task 3): the decks, their list files and one decklist read as sections.
 */
import * as fs from 'fs';
import * as path from 'path';
import { DECKS } from '../../decks/index';
import * as C from '../../engine/cards/cards';
import type { Deck } from '../../engine/run/runner';
import {
  GOLDFISH_ONLY_SETTINGS,
  SHARED_SETTING_DESCRIPTIONS,
} from '../../engine/run/setting-descriptions';
import { learnNamedPrints, printIdOf } from '../../engine/cards/card-prints';
import type {
  CardPrintRef,
  DecklistAnswer,
  DecklistCard,
  DecklistSection,
  DeckSetting,
  DeckSummary,
  DecksAnswer,
} from '../api-types';

/** Text files in a deck's folder that are not decklists. */
const NOT_DECKLISTS = new Set(['primer.txt', 'swaps.txt']);

/** A request the caller got wrong (the route turns it into a 4xx answer). */
export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function findDeck(deckName: string): Deck {
  const deck = Object.hasOwn(DECKS, deckName) ? DECKS[deckName] : undefined;
  if (!deck) throw new RequestError(404, `no deck ${deckName}`);
  return deck;
}

/** The decklist files of a deck, relative to its folder with forward slashes, sorted. */
export function listFilesOfDeck(deck: Deck): string[] {
  const isDecklist = (fileName: string) =>
    fileName.endsWith('.txt') && !NOT_DECKLISTS.has(fileName.toLowerCase());
  const listFiles: string[] = [];
  for (const entry of fs.readdirSync(deck.dir, { withFileTypes: true }))
    if (entry.isFile() && isDecklist(entry.name)) listFiles.push(entry.name);
  const listsFolder = path.join(deck.dir, 'lists');
  if (fs.existsSync(listsFolder)) {
    for (const entry of fs.readdirSync(listsFolder, { withFileTypes: true }))
      if (entry.isFile() && isDecklist(entry.name))
        listFiles.push(`lists/${entry.name}`);
  }
  return listFiles.sort();
}

/** The lists that are saved only after a confirm: the built deck and the approved swaps. */
export const PROTECTED_LISTS = ['decklist.txt', 'lists/proposed.txt'];

/** The deck's list files in the order its prints are read: decklist.txt, lists/proposed.txt, then the rest by name. */
function listFilesInPrintOrder(deck: Deck): string[] {
  const rank = (file: string) => {
    const place = PROTECTED_LISTS.indexOf(file.toLowerCase());
    return place === -1 ? PROTECTED_LISTS.length : place;
  };
  return [...listFilesOfDeck(deck)].sort(
    (first, second) => rank(first) - rank(second),
  );
}

/** The print each card is named with in the deck's lists (one print per card for the whole deck: the first wins). */
export function printsNamedByDeck(deck: Deck): Record<string, CardPrintRef> {
  const prints: Record<string, CardPrintRef> = {};
  for (const file of listFilesInPrintOrder(deck)) {
    const named = C.loadDecklist(path.join(deck.dir, file)).prints;
    for (const [card, print] of Object.entries(named))
      if (!(card in prints)) prints[card] = print;
  }
  return prints;
}

/** A card with what the card data says about it; `print` is the deck's print of it, if its lists name one. */
function describeCard(
  name: string,
  count: number,
  print: CardPrintRef | undefined,
): DecklistCard {
  const data = C.cardDatabase()[name];
  if (!data) return { name, count };
  const printId = print && printIdOf(name, print);
  return {
    name,
    count,
    typeLine: data.type_line,
    manaCost: data.mana_cost,
    manaValue: C.Cost.parse(data.mana_cost).manaValue,
    scryfallId: printId ?? data.scryfall_id,
    ...(print ? { print } : {}),
  };
}

/** The cards of a list of names, each name once with its count, in order of first appearance. */
function countCards(
  names: string[],
  prints: Record<string, CardPrintRef>,
): DecklistCard[] {
  const countOfName = new Map<string, number>();
  for (const name of names)
    countOfName.set(name, (countOfName.get(name) ?? 0) + 1);
  return [...countOfName].map(([name, count]) =>
    describeCard(name, count, prints[name]),
  );
}

/** A deck's settings with their defaults and what they mean (the deck's own description first, then the shared one). */
function settingsOfDeck(deck: Deck): DeckSetting[] {
  return Object.entries(deck.config).map(([name, defaultValue]) => {
    const ownDescription = deck.settingDescriptions?.[name];
    const sharedDescription = SHARED_SETTING_DESCRIPTIONS[name];
    return {
      name,
      defaultValue,
      description: ownDescription ?? sharedDescription ?? '',
      isDeckOwn:
        ownDescription !== undefined || sharedDescription === undefined,
      appliesInPod: !GOLDFISH_ONLY_SETTINGS.includes(name),
    };
  });
}

export function summarizeDeck(deck: Deck): DeckSummary {
  const defaultList = C.loadDecklist(path.join(deck.dir, deck.defaultList));
  return {
    name: deck.name,
    commanders: [...new Set(defaultList.commanders)],
    defaultList: deck.defaultList,
    lists: listFilesOfDeck(deck),
    settings: settingsOfDeck(deck),
    resultNames: deck.metrics
      ? [deck.metrics[0][0], deck.metrics[1][0]]
      : ['Win possible (any)', 'Win possible (with counter backup)'],
    hasDiag: (deck.diagMetrics ?? []).length > 0,
    hasRegress: deck.regress !== undefined,
  };
}

export function answerDecks(): DecksAnswer {
  return Object.values(DECKS).map(summarizeDeck);
}

/** The file of a list of a deck; a name that leaves the deck's folder is refused (400). */
export function resolveListFile(deck: Deck, listName: string): string {
  const deckFolder = path.resolve(deck.dir);
  const file = path.resolve(deckFolder, listName);
  const isInsideDeckFolder = file.startsWith(deckFolder + path.sep);
  if (!isInsideDeckFolder || path.extname(file).toLowerCase() !== '.txt')
    throw new RequestError(400, `not a list of ${deck.name}: ${listName}`);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile())
    throw new RequestError(404, `no list ${listName} in ${deck.name}`);
  return file;
}

export async function answerDecklist(
  deckName: string,
  listName: string,
): Promise<DecklistAnswer> {
  const deck = findDeck(deckName);
  const decklist = C.loadDecklist(resolveListFile(deck, listName));
  // prints the cache has not seen are asked of Scryfall (offline they are left out)
  await learnNamedPrints({ ...printsNamedByDeck(deck), ...decklist.prints });
  return describeDecklist(deck, listName, decklist);
}

/** A decklist (read from a file or from text being edited) as sections of cards with their data. */
export function describeDecklist(
  deck: Deck,
  listName: string,
  decklist: C.Decklist,
): DecklistAnswer {
  // a deck has one print per card, shared by its lists: the deck's, with this text's own on top
  const prints = { ...printsNamedByDeck(deck), ...decklist.prints };
  const namesOfSection = new Map<string, string[]>();
  for (const name of decklist.library) {
    const sectionName = decklist.sections[name] ?? 'cards';
    namesOfSection.set(sectionName, [
      ...(namesOfSection.get(sectionName) ?? []),
      name,
    ]);
  }
  const sections: DecklistSection[] = [...namesOfSection].map(
    ([name, names]) => ({ name, cards: countCards(names, prints) }),
  );
  return {
    deck: deck.name,
    list: listName,
    commanders: countCards(decklist.commanders, prints),
    sections,
    cardCount: decklist.commanders.length + decklist.library.length,
    missing: decklist.missing,
    generic: decklist.generic,
  };
}
