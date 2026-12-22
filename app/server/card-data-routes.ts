/**
 * The card data commands of the app (`npm run cards`): the Scryfall data's date and latest set, an update (download
 * the bulk data, then say which cards differ) and a refresh (write data/cards.json from it). Each goes on in the
 * background; the page asks for the state until it is done.
 */
import { writeTokenArt } from '../../engine/cards/token-art';
import {
  downloadBulkData,
  findOutdatedCards,
  hasBulkData,
  readBulkInfo,
  refreshCardData,
} from '../../engine/cards/scryfall';
import type { CardDataResult, CardDataState } from '../api-types';
import { RequestError } from './decks-routes';
import { isRunGoing } from './runs';

let busyWith: CardDataState['busyWith'] = null;
let lastResult: CardDataResult | undefined;
let lastError: string | undefined;

/** GET /api/card-data */
export function answerCardData(): CardDataState {
  const info = readBulkInfo();
  return {
    bulk: info && {
      downloadedOn: info.downloadedOn,
      cardCount: info.cardCount,
      latestReleasedSet: info.latestReleasedSet,
      latestSet: info.latestSet,
    },
    busyWith,
    ...(lastResult ? { lastResult } : {}),
    ...(lastError ? { error: lastError } : {}),
  };
}

/** POST /api/card-data/update: downloads Scryfall's bulk data (the network), then finds the cards that differ. */
export function startCardDataUpdate(): CardDataState {
  return startInBackground('update', async () => {
    await downloadBulkData(() => {});
    return findOutdatedCards();
  });
}

/** POST /api/card-data/refresh: writes data/cards.json from the downloaded bulk data (409 before a download). */
export function startCardDataRefresh(): CardDataState {
  if (!hasBulkData())
    throw new RequestError(
      409,
      'no Scryfall data downloaded yet: update first',
    );
  return startInBackground('refresh', refreshCardData);
}

/** One at a time, and not while a run plays: a refresh changes the cards the games use. */
function startInBackground(
  action: 'update' | 'refresh',
  work: () => Promise<CardDataResult>,
): CardDataState {
  if (busyWith) throw new RequestError(409, `a card data ${busyWith} is going`);
  if (isRunGoing())
    throw new RequestError(409, 'a run is going: wait until it ends');
  busyWith = action;
  lastError = undefined;
  void work()
    .then(async (result) => {
      lastResult = result;
      // the art of the tokens comes from the bulk data too (npm run cards writes it after both)
      await writeTokenArt();
    })
    .catch((error: unknown) => {
      lastError = error instanceof Error ? error.message : String(error);
    })
    .finally(() => {
      busyWith = null;
    });
  return answerCardData();
}
