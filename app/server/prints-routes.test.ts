/**
 * Checks of the print calls and the decklist lines that carry a print (PLAN.md U4, B5). Nothing here reaches
 * Scryfall: the cache gets two made-up prints of Sol Ring for the test and its old entry is put back afterwards, and
 * no list file is written (the only write path tried is the one that must refuse and write nothing).
 */
import * as fs from 'fs';
import type { AddressInfo } from 'net';
import * as os from 'os';
import * as path from 'path';
import { DECKS } from '../../decks/index';
import {
  cachedPrintsOf,
  forgetPrints,
  rememberPrints,
} from '../../engine/cards/card-prints';
import * as C from '../../engine/cards/cards';
import { cutVariant } from '../../engine/tools/ranking';
import type { CardPrint, DecklistAnswer } from '../api-types';
import { describeDecklist } from './decks-routes';
import { setPrintInText } from './prints-routes';
import { startServer } from './server';

const SOL_RING_PRINTS: CardPrint[] = [
  {
    scryfallId: '11111111-1111-4111-8111-111111111111',
    set: 'c21',
    collectorNumber: '263',
    setName: 'Commander 2021',
    releasedAt: '2021-04-23',
  },
  {
    scryfallId: '22222222-2222-4222-8222-222222222222',
    set: 'lea',
    collectorNumber: '269',
    setName: 'Limited Edition Alpha',
    releasedAt: '1993-08-05',
  },
];

function check(label: string, isGood: boolean): boolean {
  console.log(`${isGood ? 'OK ' : 'BAD'} ${label}`);
  return isGood;
}

/** The decklist line: the print is part of it, and the card is still the card. */
function checkLines(): boolean[] {
  const printed = C.parseDecklistLine('1x Sol Ring (C21) 263');
  const plain = C.parseDecklistLine('2 Island');
  const doubleFaced = C.parseDecklistLine(
    '1x Fable of the Mirror-Breaker // Reflection of Kiki-Jiki (neo) 141',
  );
  const sample = 'Commander\r\n1x Sol Ring (c21) 263\r\n2x Island\r\n';
  return [
    check(
      'a line with a print names the card and the print (set in lower case)',
      printed?.name === 'Sol Ring' &&
        printed.print?.set === 'c21' &&
        printed.print.collectorNumber === '263' &&
        printed.count === 1,
    ),
    check(
      'a line without a print has none',
      plain?.name === 'Island' && plain.print === undefined,
    ),
    check(
      'a double-faced card is its front face, with its print',
      doubleFaced?.name === 'Fable of the Mirror-Breaker' &&
        doubleFaced.print?.collectorNumber === '141',
    ),
    check(
      'a heading and a comment are not card lines',
      C.parseDecklistLine('Ramp') === null &&
        C.parseDecklistLine('# note') === null,
    ),
    check(
      'a decklist keeps the first print named for a card',
      JSON.stringify(
        C.parseDecklistText(
          'Cards\n1x Sol Ring (c21) 263\n1x Sol Ring (lea) 269',
        ).prints,
      ) ===
        JSON.stringify({ 'Sol Ring': { set: 'c21', collectorNumber: '263' } }),
    ),
    check(
      'setting a print changes that card line only, and keeps line ends',
      setPrintInText(sample, 'Island', {
        set: 'm21',
        collectorNumber: '262',
      }) === 'Commander\r\n1x Sol Ring (c21) 263\r\n2x Island (m21) 262\r\n' &&
        setPrintInText(sample, 'Sol Ring', {
          set: 'lea',
          collectorNumber: '269',
        }) === 'Commander\r\n1x Sol Ring (lea) 269\r\n2x Island\r\n' &&
        setPrintInText(sample, 'Sol Ring', null) ===
          'Commander\r\n1x Sol Ring\r\n2x Island\r\n',
    ),
  ];
}

/** A cut keeps the print of the line it lowers. */
function checkCutKeepsPrint(): boolean {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cut-print-'));
  try {
    const base = path.join(folder, 'base.txt');
    const out = path.join(folder, 'out.txt');
    fs.writeFileSync(
      base,
      'Cards\n2x Sol Ring (c21) 263\n3x Island (m21) 262\n',
    );
    cutVariant(base, 'Sol Ring', 'Island', out);
    return check(
      'a cut lowers the count and keeps the print',
      fs.readFileSync(out, 'utf-8') ===
        'Cards\n1x Sol Ring (c21) 263\n4x Island (m21) 262\n',
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** The deck page shows the print a list names. */
function checkDecklistShowsPrint(): boolean {
  const decklist = C.parseDecklistText('Cards\n1x Sol Ring (lea) 269\n');
  const answer: DecklistAnswer = describeDecklist(
    DECKS.meren,
    'decklist.txt',
    decklist,
  );
  const card = answer.sections[0].cards[0];
  return check(
    'a decklist answer carries the named print and its Scryfall id',
    card.print?.set === 'lea' &&
      card.scryfallId === SOL_RING_PRINTS[1].scryfallId,
  );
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

export async function runPrintsRoutesTests(): Promise<boolean> {
  const oldEntry = cachedPrintsOf('Sol Ring');
  rememberPrints('Sol Ring', SOL_RING_PRINTS);
  const server = await startServer(0);
  const port = (server.address() as AddressInfo).port;
  const listFiles = ['decklist.txt', 'lists/proposed.txt'].map((file) =>
    path.join(DECKS.meren.dir, file),
  );
  const listsBefore = listFiles.map((file) => fs.readFileSync(file, 'utf-8'));
  const results: boolean[] = [...checkLines(), checkCutKeepsPrint()];
  try {
    results.push(checkDecklistShowsPrint());
    const prints = await call<CardPrint[]>(
      port,
      '/api/cards/prints?name=Sol%20Ring',
    );
    results.push(
      check(
        "a card's prints come from the cache, newest first",
        prints.status === 200 &&
          prints.body.map((print) => print.set).join() === 'c21,lea',
      ),
    );
    const noName = await call(port, '/api/cards/prints');
    results.push(
      check('prints without a name are refused (400)', noName.status === 400),
    );
    const request = {
      card: 'Sol Ring',
      print: { set: 'c21', collectorNumber: '263' },
    };
    const unconfirmed = await call(port, '/api/decks/meren/prints', {
      ...request,
      confirmedProtected: false,
    });
    results.push(
      check(
        'a print in decklist.txt is not set without the confirm (409)',
        unconfirmed.status === 409,
      ),
    );
    const unknownPrint = await call(port, '/api/decks/meren/prints', {
      card: 'Sol Ring',
      print: { set: 'zzz', collectorNumber: '1' },
      confirmedProtected: true,
    });
    results.push(
      check(
        'a print the card does not have is refused (400)',
        unknownPrint.status === 400,
      ),
    );
    results.push(
      check(
        'the refused calls wrote nothing',
        listFiles.every(
          (file, index) =>
            fs.readFileSync(file, 'utf-8') === listsBefore[index],
        ),
      ),
    );
    const deckPrints = await call<Record<string, string>>(
      port,
      '/api/decks/meren/prints',
    );
    results.push(
      check(
        "the deck's prints answer (none named yet)",
        deckPrints.status === 200,
      ),
    );
  } finally {
    server.close();
    if (oldEntry) rememberPrints('Sol Ring', oldEntry);
    else forgetPrints('Sol Ring');
  }
  return results.every(Boolean);
}
