/**
 * The print calls of the API (PLAN.md U4, B5): a card's prints from Scryfall, the prints a deck's lists name, and
 * setting a card's print. A deck has one print per card, shared by all its lists: it is written on every line that
 * names the card, in every list of the deck except lists/cuts/. Nothing else in a line or a file changes.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as C from '../../engine/cards/cards';
import {
  learnNamedPrints,
  PrintsUnavailableError,
  printIdOf,
  printsOf,
} from '../../engine/cards/card-prints';
import type {
  CardPrintRef,
  CardPrintsAnswer,
  DeckPrintsAnswer,
} from '../api-types';
import {
  findDeck,
  listFilesOfDeck,
  PROTECTED_LISTS,
  printsNamedByDeck,
  RequestError,
} from './decks-routes';

/** GET /api/cards/prints?name= */
export async function answerCardPrints(
  name: string | null,
): Promise<CardPrintsAnswer> {
  if (!name) throw new RequestError(400, 'name is needed: ?name=<card>');
  try {
    return await printsOf(name);
  } catch (error) {
    if (error instanceof PrintsUnavailableError)
      throw new RequestError(503, error.message);
    throw error;
  }
}

/** Card name -> the Scryfall id of the print named; a print the cache does not know yet is left out. */
export function idsOfPrints(
  prints: Record<string, CardPrintRef>,
): DeckPrintsAnswer {
  const ids: DeckPrintsAnswer = {};
  for (const [card, print] of Object.entries(prints)) {
    const id = printIdOf(card, print);
    if (id) ids[card] = id;
  }
  return ids;
}

/** GET /api/decks/<deck>/prints */
export async function answerDeckPrints(
  deckName: string,
): Promise<DeckPrintsAnswer> {
  const named = printsNamedByDeck(findDeck(deckName));
  await learnNamedPrints(named);
  return idsOfPrints(named);
}

/** Every line that names the card gets the print (or none); returns the new text. */
export function setPrintInText(
  text: string,
  card: string,
  print: CardPrintRef | null,
): string {
  return text
    .split('\n')
    .map((line) =>
      C.parseDecklistLine(line)?.name === card
        ? C.rewritePrintInLine(line, print)
        : line,
    )
    .join('\n');
}

/** POST /api/decks/<deck>/prints */
export async function setDeckPrint(
  deckName: string,
  body: unknown,
): Promise<DeckPrintsAnswer> {
  const request = body as {
    card?: unknown;
    print?: unknown;
    confirmedProtected?: unknown;
  } | null;
  const deck = findDeck(deckName);
  if (typeof request?.card !== 'string')
    throw new RequestError(400, 'card must be a card name');
  const card = request.card;
  const print = readPrintRef(request.print);
  if (print) {
    const known = (await printsOf(card).catch(() => [])).some(
      (candidate) =>
        candidate.set === print.set &&
        candidate.collectorNumber === print.collectorNumber,
    );
    if (!known)
      throw new RequestError(
        400,
        `${card} has no print ${print.set} ${print.collectorNumber}`,
      );
  }
  const changes = listFilesOfDeck(deck)
    .map((file) => {
      const fullPath = path.join(deck.dir, file);
      const text = fs.readFileSync(fullPath, 'utf-8');
      return {
        file,
        fullPath,
        text,
        newText: setPrintInText(text, card, print),
      };
    })
    .filter((change) => change.newText !== change.text);
  const protectedFiles = changes
    .map((change) => change.file)
    .filter((file) => PROTECTED_LISTS.includes(file.toLowerCase()));
  if (protectedFiles.length > 0 && request.confirmedProtected !== true)
    throw new RequestError(
      409,
      `${protectedFiles.join(' and ')} would change: it is saved only when confirmed`,
    );
  for (const change of changes)
    fs.writeFileSync(change.fullPath, change.newText);
  return answerDeckPrints(deckName);
}

function readPrintRef(value: unknown): CardPrintRef | null {
  if (value === null) return null;
  const ref = value as Partial<CardPrintRef> | undefined;
  if (typeof ref?.set !== 'string' || typeof ref.collectorNumber !== 'string')
    throw new RequestError(
      400,
      'print must be { set, collectorNumber } or null',
    );
  return { set: ref.set.toLowerCase(), collectorNumber: ref.collectorNumber };
}
