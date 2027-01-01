/**
 * The prints of a card (its art and set), from Scryfall's search, kept in data/scryfall/prints.json (not in git).
 * A decklist line names a print as Archidekt writes it, "1x Sol Ring (c21) 263" (set code, collector number); the
 * cache says which Scryfall id that is, so an image can be shown. Nothing here runs in a game: only the app asks.
 * Offline, the cache and the card data's default print are what show. Same pause and client name as card-images.ts.
 */
import * as fs from 'fs';
import * as path from 'path';
import type { CardPrint, CardPrintRef } from '../../shared/card-types';
import { waitForTurn } from './card-images';
import * as C from './cards';

const PRINTS_FILE = path.join(C.ROOT, 'data', 'scryfall', 'prints.json');
const SEARCH_URL = 'https://api.scryfall.com/cards/search';
const REQUEST_HEADERS = {
  'User-Agent': 'MtgGoldfishSim/1.0',
  Accept: 'application/json',
};

/** Scryfall could not be reached or failed (not "no such card": that is an empty list of prints). */
export class PrintsUnavailableError extends Error {}

type PrintCache = Record<string, CardPrint[]>;
let cache: PrintCache | undefined;

function readCache(): PrintCache {
  if (!cache)
    cache = fs.existsSync(PRINTS_FILE)
      ? (JSON.parse(fs.readFileSync(PRINTS_FILE, 'utf-8')) as PrintCache)
      : {};
  return cache;
}

function saveCache(): void {
  fs.mkdirSync(path.dirname(PRINTS_FILE), { recursive: true });
  // written under another name first, so a half-written file is never read
  const temporaryFile = PRINTS_FILE + '.part';
  fs.writeFileSync(temporaryFile, JSON.stringify(readCache()));
  fs.renameSync(temporaryFile, PRINTS_FILE);
}

/** Puts prints in the cache (the tests do; so does every search). */
export function rememberPrints(cardName: string, prints: CardPrint[]): void {
  readCache()[cardName] = prints;
  saveCache();
}

/** The cached prints of a card, or undefined when it has not been asked for. */
export function cachedPrintsOf(cardName: string): CardPrint[] | undefined {
  return readCache()[cardName];
}

/** The Scryfall id of the print a decklist names; undefined while the cache does not know it. */
export function printIdOf(
  cardName: string,
  print: CardPrintRef,
): string | undefined {
  return cachedPrintsOf(cardName)?.find(
    (candidate) =>
      candidate.set === print.set &&
      candidate.collectorNumber === print.collectorNumber,
  )?.scryfallId;
}

interface ScryfallSearchPage {
  data: {
    id: string;
    set: string;
    collector_number: string;
    set_name: string;
    released_at: string;
  }[];
  has_more: boolean;
  next_page?: string;
}

/** Every print of the card, newest first, from Scryfall (and remembered). An unknown name has none. */
export async function fetchPrints(cardName: string): Promise<CardPrint[]> {
  const frontFace = cardName.split(' // ')[0].trim();
  const query = new URLSearchParams({
    q: `!"${frontFace}"`,
    unique: 'prints',
    order: 'released',
    dir: 'desc',
  });
  const prints: CardPrint[] = [];
  let url: string | undefined = `${SEARCH_URL}?${query.toString()}`;
  while (url) {
    await waitForTurn();
    let response: Response;
    try {
      response = await fetch(url, { headers: REQUEST_HEADERS });
    } catch {
      throw new PrintsUnavailableError('Scryfall could not be reached');
    }
    if (response.status === 404) return []; // Scryfall's "no card matches"
    if (!response.ok)
      throw new PrintsUnavailableError(`Scryfall answered ${response.status}`);
    const page = (await response.json()) as ScryfallSearchPage;
    for (const entry of page.data)
      prints.push({
        scryfallId: entry.id,
        set: entry.set.toLowerCase(),
        collectorNumber: entry.collector_number,
        setName: entry.set_name,
        releasedAt: entry.released_at,
      });
    url = page.has_more ? page.next_page : undefined;
  }
  rememberPrints(cardName, prints);
  return prints;
}

/** The prints of a card: from the cache, else from Scryfall. */
export async function printsOf(cardName: string): Promise<CardPrint[]> {
  return cachedPrintsOf(cardName) ?? fetchPrints(cardName);
}

/** Asks Scryfall about every card whose named print the cache does not know yet; offline it leaves them. */
export async function learnNamedPrints(
  prints: Record<string, CardPrintRef>,
): Promise<void> {
  for (const [cardName, print] of Object.entries(prints)) {
    if (printIdOf(cardName, print) !== undefined) continue;
    try {
      await fetchPrints(cardName);
    } catch (error) {
      if (!(error instanceof PrintsUnavailableError)) throw error;
      return; // offline: the default prints show
    }
  }
}

/** Takes a card out of the cache (the tests put their own prints in and remove them again). */
export function forgetPrints(cardName: string): void {
  delete readCache()[cardName];
  saveCache();
}
