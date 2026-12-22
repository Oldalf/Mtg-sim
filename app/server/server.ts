/**
 * The app's web server (PLAN.md, roadmap step 4): Node's own `http` module, listening on 127.0.0.1 only.
 * It answers the API calls of the route table below with JSON, and every other path with a file of the built page.
 */
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import type { ErrorAnswer, HealthAnswer } from '../api-types';
import {
  answerCardFacts,
  answerImageUpdate,
  findCardImageFile,
  findTokenArtFile,
  readTokenFace,
  startImageUpdate,
} from './cards-routes';
import { answerDecklist, answerDecks, RequestError } from './decks-routes';
import {
  answerCardPrints,
  answerDeckPrints,
  setDeckPrint,
} from './prints-routes';
import { answerListCheck, answerListText, saveList } from './list-edit-routes';
import {
  answerGame,
  answerGames,
  answerLogs,
  answerRealLog,
  answerRealLogs,
  answerMergedPodRank,
  answerPodRankRuns,
  answerRunReport,
} from './logs-routes';
import {
  answerCardData,
  startCardDataRefresh,
  startCardDataUpdate,
} from './card-data-routes';
import {
  answerCurrentRun,
  recordBaseline,
  startRun,
  stopCurrentRun,
} from './runs';

/** The built page (`ng build` in app/web/ writes it here). */
export const WEB_FOLDER = path.join('dist', 'web');

/** An answer to an API call: a status and the JSON body. */
interface ApiAnswer {
  status: number;
  body: unknown;
}

/** One API call: its method, its path (named parts as regex groups), and the function that answers it. */
interface Route {
  method: 'GET' | 'POST';
  path: RegExp;
  answer: (
    pathParts: Record<string, string>,
    url: URL,
    request: http.IncomingMessage,
  ) => Promise<ApiAnswer> | ApiAnswer;
}

const ROUTES: Route[] = [
  {
    method: 'GET',
    path: /^\/api\/health$/,
    answer: () => ok<HealthAnswer>({ status: 'ok' }),
  },
  {
    method: 'GET',
    path: /^\/api\/decks$/,
    answer: (_pathParts, url) => ok(answerDecks()),
  },
  {
    // the list name may hold slashes (lists/proposed.txt)
    method: 'GET',
    path: /^\/api\/decks\/(?<deck>[^/]+)\/lists\/(?<list>.+)$/,
    answer: async (pathParts) =>
      ok(
        await answerDecklist(
          decodeURIComponent(pathParts.deck),
          decodeURIComponent(pathParts.list),
        ),
      ),
  },
  {
    method: 'GET',
    path: /^\/api\/decks\/(?<deck>[^/]+)\/list-text\/(?<list>.+)$/,
    answer: (pathParts) =>
      ok(
        answerListText(
          decodeURIComponent(pathParts.deck),
          decodeURIComponent(pathParts.list),
        ),
      ),
  },
  {
    method: 'POST',
    path: /^\/api\/decks\/(?<deck>[^/]+)\/list-check$/,
    answer: async (pathParts, _url, request) =>
      ok(
        answerListCheck(
          decodeURIComponent(pathParts.deck),
          await readJsonBody(request),
        ),
      ),
  },
  {
    method: 'POST',
    path: /^\/api\/decks\/(?<deck>[^/]+)\/list-save$/,
    answer: async (pathParts, _url, request) =>
      ok(
        await saveList(
          decodeURIComponent(pathParts.deck),
          await readJsonBody(request),
        ),
      ),
  },
  {
    method: 'GET',
    path: /^\/api\/pod-rank\/runs$/,
    answer: (_pathParts, url) =>
      ok(answerPodRankRuns(url.searchParams.get('deck'))),
  },
  {
    method: 'GET',
    path: /^\/api\/pod-rank$/,
    answer: (_pathParts, url) =>
      ok(answerMergedPodRank(url.searchParams.get('runs'))),
  },
  {
    method: 'GET',
    path: /^\/api\/cards\/prints$/,
    answer: async (_pathParts, url) =>
      ok(await answerCardPrints(url.searchParams.get('name'))),
  },
  {
    method: 'GET',
    path: /^\/api\/decks\/(?<deck>[^/]+)\/prints$/,
    answer: async (pathParts) =>
      ok(await answerDeckPrints(decodeURIComponent(pathParts.deck))),
  },
  {
    method: 'POST',
    path: /^\/api\/decks\/(?<deck>[^/]+)\/prints$/,
    answer: async (pathParts, _url, request) =>
      ok(
        await setDeckPrint(
          decodeURIComponent(pathParts.deck),
          await readJsonBody(request),
        ),
      ),
  },
  {
    method: 'GET',
    path: /^\/api\/cards\/images\/update$/,
    answer: () => ok(answerImageUpdate()),
  },
  {
    method: 'POST',
    path: /^\/api\/cards\/images\/update$/,
    answer: () => ok(startImageUpdate()),
  },
  {
    method: 'POST',
    path: /^\/api\/cards\/facts$/,
    answer: async (_pathParts, _url, request) =>
      ok(answerCardFacts(await readJsonBody(request))),
  },
  {
    method: 'GET',
    path: /^\/api\/logs$/,
    answer: () => ok(answerLogs()),
  },
  {
    method: 'GET',
    path: /^\/api\/logs\/(?<run>[^/]+)\/games$/,
    answer: (pathParts, url) =>
      ok(
        answerGames(decodeURIComponent(pathParts.run), {
          tag: url.searchParams.get('tag'),
          winner: url.searchParams.get('winner'),
          from: url.searchParams.get('from'),
          count: url.searchParams.get('count'),
        }),
      ),
  },
  {
    method: 'GET',
    path: /^\/api\/logs\/(?<run>[^/]+)\/report$/,
    answer: (pathParts) =>
      ok(answerRunReport(decodeURIComponent(pathParts.run))),
  },
  {
    method: 'GET',
    path: /^\/api\/logs\/(?<run>[^/]+)\/games\/(?<seed>[^/]+)$/,
    answer: (pathParts) =>
      ok(
        answerGame(
          decodeURIComponent(pathParts.run),
          decodeURIComponent(pathParts.seed),
        ),
      ),
  },
  {
    method: 'GET',
    path: /^\/api\/decks\/(?<deck>[^/]+)\/logs$/,
    answer: (pathParts) =>
      ok(answerRealLogs(decodeURIComponent(pathParts.deck))),
  },
  {
    method: 'GET',
    path: /^\/api\/decks\/(?<deck>[^/]+)\/logs\/(?<file>.+)$/,
    answer: (pathParts) =>
      ok(
        answerRealLog(
          decodeURIComponent(pathParts.deck),
          decodeURIComponent(pathParts.file),
        ),
      ),
  },
  {
    method: 'POST',
    path: /^\/api\/runs$/,
    answer: async (_pathParts, _url, request) =>
      ok(startRun(await readJsonBody(request))),
  },
  {
    method: 'GET',
    path: /^\/api\/runs\/current$/,
    answer: () => ok(answerCurrentRun()),
  },
  {
    method: 'POST',
    path: /^\/api\/runs\/current\/stop$/,
    answer: () => ok(stopCurrentRun()),
  },
  {
    method: 'GET',
    path: /^\/api\/card-data$/,
    answer: () => ok(answerCardData()),
  },
  {
    method: 'POST',
    path: /^\/api\/card-data\/update$/,
    answer: () => ok(startCardDataUpdate()),
  },
  {
    method: 'POST',
    path: /^\/api\/card-data\/refresh$/,
    answer: () => ok(startCardDataRefresh()),
  },
  {
    method: 'POST',
    path: /^\/api\/regress\/record$/,
    answer: async (_pathParts, _url, request) =>
      ok(recordBaseline(await readJsonBody(request))),
  },
];

/** A request body is small JSON (a run request); anything bigger is refused. */
const MAX_BODY_BYTES = 100_000;

/** The JSON body of a request; a 400 answer when it is not JSON. */
async function readJsonBody(request: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let byteCount = 0;
  for await (const chunk of request) {
    byteCount += (chunk as Buffer).length;
    if (byteCount > MAX_BODY_BYTES)
      throw new RequestError(413, 'the request body is too big');
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf-8'));
  } catch {
    throw new RequestError(400, 'the request body is not JSON');
  }
}

/** A 200 answer. The type parameter names the shape in api-types.ts the body must have. */
function ok<Body>(body: Body): ApiAnswer {
  return { status: 200, body };
}

/** An error answer (4xx: the request was wrong, 5xx: the server failed). */
export function errorAnswer(status: number, message: string): ApiAnswer {
  const body: ErrorAnswer = { error: message };
  return { status, body };
}

const FILE_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(response: http.ServerResponse, answer: ApiAnswer): void {
  response.writeHead(answer.status, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(answer.body));
}

/** Answers an API call from the route table. */
async function answerApiCall(
  request: http.IncomingMessage,
  url: URL,
): Promise<ApiAnswer> {
  // one path can have several routes (GET and POST), so the method decides
  let isPathKnown = false;
  for (const route of ROUTES) {
    const match = route.path.exec(url.pathname);
    if (!match) continue;
    isPathKnown = true;
    if (route.method === request.method)
      return route.answer(match.groups ?? {}, url, request);
  }
  if (isPathKnown)
    return errorAnswer(405, `${request.method} is not allowed here`);
  return errorAnswer(404, `no API call ${url.pathname}`);
}

/** A file of the built page for a path; null when there is none. Paths outside the page's folder are refused. */
function findPageFile(pathname: string): string | null {
  const webFolder = path.resolve(WEB_FOLDER);
  const file = path.resolve(
    webFolder,
    '.' + path.sep + decodeURIComponent(pathname),
  );
  const isInsideWebFolder = file.startsWith(webFolder + path.sep);
  if (!isInsideWebFolder || !fs.existsSync(file)) return null;
  return fs.statSync(file).isFile() ? file : null;
}

/**
 * Sends a file of the built page. Any other path a browser navigates to (a route of the page, such as
 * /games/01-meren-decklist/412) gets index.html, so that reloading a route or opening a link works.
 * A missing file that is not a navigation (a script, an image) is 404.
 */
function sendPageFile(
  request: http.IncomingMessage,
  response: http.ServerResponse,
  url: URL,
): void {
  const isNavigation = (request.headers.accept ?? '').includes('text/html');
  const requestedPath = url.pathname === '/' ? 'index.html' : url.pathname;
  const file =
    findPageFile(requestedPath) ??
    (isNavigation ? findPageFile('index.html') : null);
  if (!file) {
    const notFound = findPageFile('index.html')
      ? `no file ${url.pathname}`
      : `the page is not built: run "npm run app" (or "ng build" in app/web/)`;
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(notFound);
    return;
  }
  const fileType =
    FILE_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
  response.writeHead(200, { 'Content-Type': fileType });
  fs.createReadStream(file).pipe(response);
}

/** GET /api/cards/<name>/image[?print=<scryfall id>]: a file, not JSON, so it is not in the route table. */
const CARD_IMAGE_PATH = /^\/api\/cards\/([^/]+)\/image$/;
/** GET /api/tokens/<name>/art?power=..&toughness=..&colours=..&keywords=..: a creature token's art crop. */
const TOKEN_ART_PATH = /^\/api\/tokens\/([^/]+)\/art$/;

async function sendCardImage(
  response: http.ServerResponse,
  encodedName: string,
  print: string | null,
): Promise<void> {
  const file = await findCardImageFile(decodeURIComponent(encodedName), print);
  sendImageFile(response, file);
}

async function sendTokenArt(
  response: http.ServerResponse,
  encodedName: string,
  query: URLSearchParams,
): Promise<void> {
  const file = await findTokenArtFile(
    decodeURIComponent(encodedName),
    readTokenFace(query),
  );
  sendImageFile(response, file);
}

function sendImageFile(response: http.ServerResponse, file: string): void {
  response.writeHead(200, {
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'public, max-age=86400',
  });
  fs.createReadStream(file).pipe(response);
}

async function handleRequest(
  request: http.IncomingMessage,
  response: http.ServerResponse,
): Promise<void> {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith('/api/')) {
    sendPageFile(request, response, url);
    return;
  }
  try {
    const imageCall = CARD_IMAGE_PATH.exec(url.pathname);
    if (imageCall && request.method === 'GET') {
      await sendCardImage(
        response,
        imageCall[1],
        url.searchParams.get('print'),
      );
      return;
    }
    const tokenArtCall = TOKEN_ART_PATH.exec(url.pathname);
    if (tokenArtCall && request.method === 'GET') {
      await sendTokenArt(response, tokenArtCall[1], url.searchParams);
      return;
    }
    sendJson(response, await answerApiCall(request, url));
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, errorAnswer(error.status, error.message));
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    sendJson(response, errorAnswer(500, message));
  }
}

/** Starts the server on 127.0.0.1 and resolves once it listens. */
export function startServer(port: number): Promise<http.Server> {
  const server = http.createServer((request, response) => {
    handleRequest(request, response).catch((error) => {
      console.error(error);
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}
