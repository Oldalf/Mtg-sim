/**
 * Checks of the list-editing calls (PLAN.md U4, B4) through a real server on a free port: a list as text, the check
 * of edited text, and saving (a new list, replacing one, the lists that need a confirm, names that are refused).
 * The one list the test writes is removed afterwards.
 */
import * as fs from 'fs';
import type { AddressInfo } from 'net';
import * as path from 'path';
import { DECKS } from '../../decks/index';
import type {
  DecklistAnswer,
  ListCheckAnswer,
  ListTextAnswer,
} from '../api-types';
import { startServer } from './server';

const TEST_LIST = 'lists/zz-edit-test.txt';

function check(label: string, isGood: boolean): boolean {
  console.log(`${isGood ? 'OK ' : 'BAD'} ${label}`);
  return isGood;
}

async function call<Body>(
  port: number,
  apiPath: string,
  postBody?: unknown,
): Promise<{ status: number; body: Body }> {
  const response = await fetch(`http://127.0.0.1:${port}${apiPath}`, {
    method: postBody === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: postBody === undefined ? undefined : JSON.stringify(postBody),
  });
  return { status: response.status, body: (await response.json()) as Body };
}

export async function runListEditRoutesTests(): Promise<boolean> {
  const server = await startServer(0);
  const port = (server.address() as AddressInfo).port;
  const testFile = path.join(DECKS.meren.dir, TEST_LIST);
  const results: boolean[] = [];
  try {
    const decklist = await call<ListTextAnswer>(
      port,
      '/api/decks/meren/list-text/decklist.txt',
    );
    const text = decklist.body.text;
    const proposed = await call<ListTextAnswer>(
      port,
      '/api/decks/meren/list-text/lists/proposed.txt',
    );
    results.push(
      check(
        'the text of a list is the file, and decklist.txt and proposed.txt need a confirm',
        decklist.body.needsConfirm &&
          proposed.body.needsConfirm &&
          text ===
            fs.readFileSync(
              path.join(DECKS.meren.dir, 'decklist.txt'),
              'utf-8',
            ),
      ),
    );

    const same = await call<ListCheckAnswer>(
      port,
      '/api/decks/meren/list-check',
      { text, baseList: 'decklist.txt' },
    );
    results.push(
      check(
        'the unchanged text has no cards in or out and the same order',
        same.body.cardsOut.length === 0 &&
          same.body.cardsIn.length === 0 &&
          !same.body.isOrderChanged &&
          same.body.decklist.cardCount === 100,
      ),
    );
    const swapped = await call<ListCheckAnswer>(
      port,
      '/api/decks/meren/list-check',
      {
        text: text.replace(/^1x Sol Ring$/m, '1x Island'),
        baseList: 'decklist.txt',
      },
    );
    results.push(
      check(
        'a swapped card is out and in',
        swapped.body.cardsOut.join() === 'Sol Ring' &&
          swapped.body.cardsIn.join() === 'Island',
      ),
    );
    const moved = await call<ListCheckAnswer>(
      port,
      '/api/decks/meren/list-check',
      {
        text: text.replace(/^1x Sol Ring\r?\n/m, '') + '\n1x Sol Ring\n',
        baseList: 'decklist.txt',
      },
    );
    results.push(
      check(
        'the same cards in another order are reported',
        moved.body.cardsOut.length === 0 && moved.body.isOrderChanged,
      ),
    );

    const newList = {
      list: TEST_LIST,
      text,
      replaceExisting: false,
      confirmedProtected: false,
    };
    const saved = await call<DecklistAnswer>(
      port,
      '/api/decks/meren/list-save',
      newList,
    );
    results.push(
      check(
        'a new list is saved as sent',
        saved.status === 200 &&
          saved.body.cardCount === 100 &&
          fs.readFileSync(testFile, 'utf-8').trimEnd() === text.trimEnd(),
      ),
    );
    const again = await call(port, '/api/decks/meren/list-save', newList);
    results.push(
      check(
        'a list that exists is not replaced unasked (409)',
        again.status === 409,
      ),
    );
    const replaced = await call<DecklistAnswer>(
      port,
      '/api/decks/meren/list-save',
      {
        ...newList,
        text: text.replace(/^1x Sol Ring$/m, '1x Island'),
        replaceExisting: true,
      },
    );
    results.push(
      check(
        'a list is replaced when asked',
        replaced.status === 200 &&
          fs.readFileSync(testFile, 'utf-8').includes('1x Island'),
      ),
    );
    const decklistBefore = fs.readFileSync(
      path.join(DECKS.meren.dir, 'decklist.txt'),
      'utf-8',
    );
    for (const list of ['decklist.txt', 'lists/proposed.txt']) {
      const refused = await call(port, '/api/decks/meren/list-save', {
        list,
        text,
        replaceExisting: true,
        confirmedProtected: false,
      });
      results.push(
        check(
          `${list} is not saved without the confirm (409)`,
          refused.status === 409,
        ),
      );
    }
    results.push(
      check(
        'decklist.txt is untouched',
        fs.readFileSync(path.join(DECKS.meren.dir, 'decklist.txt'), 'utf-8') ===
          decklistBefore,
      ),
    );
    for (const [what, list] of [
      ['a name with a slash', 'lists/a/b.txt'],
      ['a name that leaves the folder', '../x.txt'],
      ['a name without .txt', 'lists/new'],
      ['the cuts folder', 'lists/cuts/x.txt'],
    ]) {
      const refused = await call(port, '/api/decks/meren/list-save', {
        ...newList,
        list,
      });
      results.push(check(`${what} is refused (400)`, refused.status === 400));
    }
    const empty = await call(port, '/api/decks/meren/list-save', {
      ...newList,
      list: 'lists/zz-empty.txt',
      text: 'Commander\n',
    });
    results.push(
      check(
        'a list with no cards is refused (400)',
        empty.status === 400 &&
          !fs.existsSync(path.join(DECKS.meren.dir, 'lists/zz-empty.txt')),
      ),
    );
  } finally {
    server.close();
    fs.rmSync(testFile, { force: true });
  }
  return results.every(Boolean);
}
