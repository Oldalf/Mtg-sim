/**
 * The list-editing calls of the API (PLAN.md U4, B4): a list as text, a check of text being edited, and saving.
 * The file is text and stays text: nothing sorts, regroups or rewrites a line, the text is saved as it is sent.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as C from '../../engine/cards/cards';
import { addMissingCards } from '../../engine/cards/scryfall';
import type {
  DecklistAnswer,
  ListCheckAnswer,
  ListTextAnswer,
} from '../api-types';
import {
  describeDecklist,
  findDeck,
  RequestError,
  resolveListFile,
} from './decks-routes';

/** The lists that are saved only after a confirm: the built deck and the approved swaps. */
const PROTECTED_LISTS = ['decklist.txt', 'lists/proposed.txt'];
/** A new list: lists/<name>.txt. */
const NEW_LIST_PATTERN = /^lists\/[A-Za-z0-9_-]+\.txt$/;

const isProtectedList = (list: string) =>
  PROTECTED_LISTS.includes(list.toLowerCase());

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function textOf(value: unknown): string {
  if (typeof value !== 'string')
    throw new RequestError(400, 'text must be text');
  return value;
}

/** GET /api/decks/<deck>/list-text/<list> */
export function answerListText(
  deckName: string,
  listName: string,
): ListTextAnswer {
  const deck = findDeck(deckName);
  const file = resolveListFile(deck, listName);
  return {
    deck: deck.name,
    list: listName,
    text: fs.readFileSync(file, 'utf-8'),
    needsConfirm: isProtectedList(listName),
  };
}

/** Each name once per card more that `cards` has than `others`: "Island", "2x Island". */
function surplusCards(cards: string[], others: string[]): string[] {
  const countIn = (names: string[]) => {
    const counts = new Map<string, number>();
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    return counts;
  };
  const otherCounts = countIn(others);
  const surplus: string[] = [];
  for (const [name, count] of countIn(cards)) {
    const extra = count - (otherCounts.get(name) ?? 0);
    if (extra > 0) surplus.push(extra > 1 ? `${extra}x ${name}` : name);
  }
  return surplus;
}

/** The first copies of each card that both lists hold, in list order: what the shuffle sees of the shared cards. */
function sharedCardsInOrder(cards: string[], others: string[]): string[] {
  const copiesLeft = new Map<string, number>();
  for (const name of others)
    copiesLeft.set(name, (copiesLeft.get(name) ?? 0) + 1);
  return cards.filter((name) => {
    const left = copiesLeft.get(name) ?? 0;
    copiesLeft.set(name, left - 1);
    return left > 0;
  });
}

/** POST /api/decks/<deck>/list-check */
export function answerListCheck(
  deckName: string,
  body: unknown,
): ListCheckAnswer {
  if (!isObject(body)) throw new RequestError(400, 'the request must be JSON');
  const deck = findDeck(deckName);
  const baseList = textOf(body.baseList);
  const base = C.loadDecklist(resolveListFile(deck, baseList));
  const edited = C.parseDecklistText(textOf(body.text));
  const baseCards = [...base.commanders, ...base.library];
  const editedCards = [...edited.commanders, ...edited.library];
  const sharedInBase = sharedCardsInOrder(base.library, edited.library);
  const sharedInEdited = sharedCardsInOrder(edited.library, base.library);
  return {
    decklist: describeDecklist(deck, baseList, edited),
    cardsOut: surplusCards(baseCards, editedCards),
    cardsIn: surplusCards(editedCards, baseCards),
    isOrderChanged: sharedInBase.join('\n') !== sharedInEdited.join('\n'),
  };
}

/** The file a save writes to: an existing list, or lists/<name>.txt for a new one. */
function fileToSave(
  deckName: string,
  list: string,
  replaceExisting: boolean,
): string {
  const deck = findDeck(deckName);
  if (list.toLowerCase().startsWith('lists/cuts/'))
    throw new RequestError(400, 'lists/cuts/ is written by the cut test only');
  const file = path.join(deck.dir, list);
  if (fs.existsSync(file)) {
    const existing = resolveListFile(deck, list);
    if (!replaceExisting)
      throw new RequestError(409, `${list} exists: choose another name`);
    return existing;
  }
  if (!NEW_LIST_PATTERN.test(list))
    throw new RequestError(
      400,
      `a new list is lists/<name>.txt with letters, digits, - and _ in the name, not ${list}`,
    );
  return file;
}

/** POST /api/decks/<deck>/list-save */
export async function saveList(
  deckName: string,
  body: unknown,
): Promise<DecklistAnswer> {
  if (!isObject(body)) throw new RequestError(400, 'the request must be JSON');
  const list = textOf(body.list);
  const file = fileToSave(deckName, list, body.replaceExisting === true);
  if (isProtectedList(list) && body.confirmedProtected !== true)
    throw new RequestError(
      409,
      `${list} is ${list.toLowerCase() === 'decklist.txt' ? 'the built deck' : 'where the approved swaps are'}: it is saved only when confirmed`,
    );
  const text = textOf(body.text).trimEnd();
  if (C.parseDecklistText(text).library.length === 0)
    throw new RequestError(400, 'the list has no cards');
  // an existing file keeps its line ends
  const wasCrlf =
    fs.existsSync(file) && fs.readFileSync(file, 'utf-8').includes('\r\n');
  const lines = text.replace(/\r\n/g, '\n');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    (wasCrlf ? lines.replace(/\n/g, '\r\n') : lines) +
      (wasCrlf ? '\r\n' : '\n'),
  );
  await addMissingCards([file]);
  const deck = findDeck(deckName);
  return describeDecklist(deck, list, C.loadDecklist(file));
}
