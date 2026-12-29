/**
 * Checks of the run calls (PLAN.md task 4) through a real server on a free port: a small goldfish run and a small pod
 * run play to the end and give their report and run folder; a second start during a run gets 409; a run can be
 * stopped; wrong requests get 400. The run folders the tests write are removed afterwards.
 */
import * as fs from 'fs';
import type { AddressInfo } from 'net';
import * as path from 'path';
import { DECKS } from '../../decks/index';
import * as C from '../../engine/cards/cards';
import {
  readIndex,
  readRunInfo,
  readRunReport,
  runFolderOf,
} from '../../engine/game-log/game-log-files';
import type {
  CurrentRunAnswer,
  ErrorAnswer,
  PodRankReport,
  PodRankRunSummary,
  RecordBaselineAnswer,
  RecordBaselineRequest,
  RunRequest,
  RunState,
  StartRunAnswer,
} from '../api-types';
import { machineUse } from './runs';
import { startServer } from './server';

const POLL_MILLISECONDS = 200;
const RUN_TIMEOUT_MILLISECONDS = 300_000;

function check(label: string, isGood: boolean): boolean {
  console.log(`${isGood ? 'OK ' : 'BAD'} ${label}`);
  return isGood;
}

/** Calls the API of the server on this port: a GET, or a POST with a JSON body. */
async function callApi<Body>(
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

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Asks for the current run until isWanted holds for it (or the timeout passes). */
async function pollRunUntil(
  port: number,
  isWanted: (state: RunState) => boolean,
): Promise<RunState> {
  const giveUpTime = Date.now() + RUN_TIMEOUT_MILLISECONDS;
  for (;;) {
    const { body: state } = await callApi<CurrentRunAnswer>(
      port,
      '/api/runs/current',
    );
    if (state && (isWanted(state) || Date.now() > giveUpTime)) return state;
    await wait(POLL_MILLISECONDS);
  }
}

const isOver = (state: RunState) => state.status !== 'running';

function goldfishRequest(games: number, lists: string[]): RunRequest {
  return {
    mode: 'goldfish',
    deck: 'meren',
    lists,
    games,
    settings: {},
    diag: false,
    powerMode: 'regular',
  };
}

/** A goldfish run of two lists; a second start while it plays is refused. */
async function checkGoldfishRun(
  port: number,
  runFolders: string[],
): Promise<boolean> {
  const games = 60;
  const lists = [DECKS.meren.defaultList, DECKS.meren.defaultList];
  const started = await callApi<StartRunAnswer>(
    port,
    '/api/runs',
    goldfishRequest(games, lists),
  );
  const secondStart = await callApi(
    port,
    '/api/runs',
    goldfishRequest(games, lists),
  );
  const state = await pollRunUntil(port, isOver);
  runFolders.push(...state.runFolders);
  const report = state.report;
  const isEveryFolderIndexed = state.runFolders.every(
    (runName) => readIndex(runFolderOf(runName)).length === games,
  );
  return [
    check(
      'goldfish: POST /api/runs answers a run id',
      started.status === 200 && started.body.runId === state.runId,
    ),
    check('a second POST during a run gets 409', secondStart.status === 409),
    check(
      `goldfish: done with ${state.gamesPlayed} of ${state.gamesTotal} games in ${state.secondsSoFar}s`,
      state.status === 'done' &&
        state.gamesPlayed === 2 * games &&
        state.gamesTotal === 2 * games,
    ),
    check(
      'goldfish: the report has a kill-turn row per list, each with its run folder',
      report?.kind === 'kill-turns' &&
        report.rows.length === 2 &&
        report.rows.every(
          (row, index) => row.runFolder === state.runFolders[index],
        ),
    ),
    check(
      `goldfish: each run folder holds its ${games} games`,
      state.runFolders.length === 2 && isEveryFolderIndexed,
    ),
  ].every(Boolean);
}

async function checkPodRun(
  port: number,
  runFolders: string[],
): Promise<boolean> {
  const games = 40;
  const podDecks = ['gale', 'meren', 'samfrodo', 'aesi'];
  await callApi<StartRunAnswer>(port, '/api/runs', {
    mode: 'pod',
    decks: podDecks.map((deck) => ({ deck, list: DECKS[deck].defaultList })),
    games,
    rounds: 17,
    settings: {},
    powerMode: 'regular',
  } satisfies RunRequest);
  const state = await pollRunUntil(port, isOver);
  runFolders.push(...state.runFolders);
  const report = state.report;
  return check(
    `pod: done with ${state.gamesPlayed} games, a report of ${podDecks.length} decks and its run folder`,
    state.status === 'done' &&
      state.gamesPlayed === games &&
      report?.kind === 'pod' &&
      report.decks.length === podDecks.length &&
      report.runFolder === state.runFolders[0] &&
      readIndex(runFolderOf(state.runFolders[0])).length === games,
  );
}

/** Two pod runs that rank the first seat's cards: each report keeps its counts, the runs of that deck are listed,
 *  and merging them adds the games up. */
async function checkPodRankRuns(
  port: number,
  runFolders: string[],
): Promise<boolean> {
  const games = 30;
  const podDecks = ['meren', 'gale', 'samfrodo'];
  const runWithoutRank = runFolders.at(-1)!; // checkPodRun's
  const ranks: PodRankReport[] = [];
  for (let run = 0; run < 2; run++) {
    await callApi<StartRunAnswer>(port, '/api/runs', {
      mode: 'pod',
      decks: podDecks.map((deck) => ({ deck, list: DECKS[deck].defaultList })),
      games,
      rounds: 17,
      settings: {},
      rank: true,
      powerMode: 'regular',
    } satisfies RunRequest);
    const state = await pollRunUntil(port, isOver);
    runFolders.push(...state.runFolders);
    if (state.report?.kind === 'pod' && state.report.rank)
      ranks.push(state.report.rank);
  }
  const runsOfMeren = (
    await callApi<PodRankRunSummary[]>(port, '/api/pod-rank/runs?deck=meren')
  ).body.map((summary) => summary.runFolder);
  const lastTwo = runFolders.slice(-2);
  const merged = await callApi<PodRankReport>(
    port,
    `/api/pod-rank?runs=${lastTwo.join(',')}`,
  );
  const unranked = await callApi<ErrorAnswer>(
    port,
    `/api/pod-rank?runs=${lastTwo[0]},${runWithoutRank}`,
  );
  return check(
    'pod --rank: each run keeps its counts, the runs of the deck are listed, two merged add up their games, a run without a ranking is refused',
    ranks.length === 2 &&
      ranks.every(
        (rank) =>
          rank.deck === 'meren' &&
          rank.gameCount === games &&
          rank.counts.length > 0,
      ) &&
      lastTwo.every((runFolder) => runsOfMeren.includes(runFolder)) &&
      merged.status === 200 &&
      merged.body.gameCount === 2 * games &&
      merged.body.mergedRuns?.join(',') === lastTwo.join(',') &&
      unranked.status === 400,
  );
}

/** A regress check of Meren: IDENTICAL to its baseline. Recording it then writes the same file again (it is only
 *  recorded when identical, so the test can't change a baseline). A deck never checked can't be recorded. */
async function checkRegressRun(port: number): Promise<boolean> {
  const notChecked = await callApi<ErrorAnswer>(port, '/api/regress/record', {
    deck: 'gale',
  } satisfies RecordBaselineRequest);
  const podOnly = await callApi<ErrorAnswer>(port, '/api/runs', {
    mode: 'regress',
    deck: 'kefka',
    powerMode: 'regular',
  } satisfies RunRequest);
  await callApi<StartRunAnswer>(port, '/api/runs', {
    mode: 'regress',
    deck: 'meren',
    powerMode: 'regular',
  } satisfies RunRequest);
  const state = await pollRunUntil(port, isOver);
  const report = state.report;
  const isIdentical = report?.kind === 'regress' && report.isIdentical;
  const baselineFile = path.join(C.ROOT, 'regress_baseline', 'meren.json');
  const baselineBefore = fs.readFileSync(baselineFile, 'utf-8');
  const recorded = isIdentical
    ? await callApi<RecordBaselineAnswer>(port, '/api/regress/record', {
        deck: 'meren',
      } satisfies RecordBaselineRequest)
    : undefined;
  return check(
    `regress: meren is IDENTICAL over ${state.gamesTotal} games, recording it writes the same baseline; a deck not checked (${notChecked.status}) or pod-only (${podOnly.status}) is refused`,
    state.status === 'done' &&
      report?.kind === 'regress' &&
      report.hasBaseline &&
      isIdentical &&
      recorded?.status === 200 &&
      fs.readFileSync(baselineFile, 'utf-8') === baselineBefore &&
      notChecked.status === 409 &&
      podOnly.status === 400,
  );
}

/** A big run is stopped once it has played some games: it ends as stopped, with run.json matching its index. */
async function checkStoppedRun(
  port: number,
  runFolders: string[],
): Promise<boolean> {
  const games = 20_000;
  await callApi(
    port,
    '/api/runs',
    goldfishRequest(games, [DECKS.meren.defaultList]),
  );
  await pollRunUntil(port, (state) => state.gamesPlayed > 0 || isOver(state));
  await callApi(port, '/api/runs/current/stop', {});
  const state = await pollRunUntil(port, isOver);
  runFolders.push(...state.runFolders);
  const runFolder = runFolderOf(state.runFolders[0]);
  const gamesLogged = readIndex(runFolder).length;
  return check(
    `stop: stopped with ${state.gamesPlayed} of ${games} games, ${gamesLogged} logged`,
    state.status === 'stopped' &&
      state.report === undefined &&
      state.gamesPlayed > 0 &&
      state.gamesPlayed < games &&
      gamesLogged === state.gamesPlayed &&
      readRunInfo(runFolder).gameCount === gamesLogged,
  );
}

/** Wrong requests are refused with 400 and start nothing. */
async function checkWrongRequests(port: number): Promise<boolean> {
  const goodRequest = goldfishRequest(10, [DECKS.meren.defaultList]);
  const wrongRequests: [string, unknown][] = [
    ['an unknown deck', { ...goodRequest, deck: 'nosuchdeck' }],
    ['0 games', { ...goodRequest, games: 0 }],
    ['too many games', { ...goodRequest, games: 50_001 }],
    ['a list outside the deck', { ...goodRequest, lists: ['../gale/x.txt'] }],
    ['an unknown setting', { ...goodRequest, settings: { nosuch: 1 } }],
    [
      'a setting of the wrong type',
      { ...goodRequest, settings: { max_turn: true } },
    ],
    ['an unknown mode', { ...goodRequest, mode: 'solitaire' }],
    [
      'a pod of two',
      {
        mode: 'pod',
        decks: [
          { deck: 'gale', list: DECKS.gale.defaultList },
          { deck: 'meren', list: DECKS.meren.defaultList },
        ],
        games: 10,
        rounds: 17,
        settings: {},
        powerMode: 'regular',
      },
    ],
    [
      'a goldfish-only setting in a pod',
      {
        mode: 'pod',
        decks: ['gale', 'meren', 'aesi'].map((deck) => ({
          deck,
          list: DECKS[deck].defaultList,
        })),
        games: 10,
        rounds: 17,
        settings: { opponents: 5 },
        powerMode: 'regular',
      },
    ],
    [
      'a rank run without a list',
      {
        mode: 'rank',
        deck: 'meren',
        games: 10,
        settings: {},
        powerMode: 'regular',
      },
    ],
  ];
  const cutRequest = {
    mode: 'cut',
    deck: 'meren',
    list: DECKS.meren.defaultList,
    games: 10,
    settings: {},
    powerMode: 'regular',
    cards: ['Sol Ring'],
    replacement: 'Swamp',
  };
  const analyzeRequest = {
    mode: 'analyze',
    deck: 'meren',
    logFile: 'game1_t9_gray_merchant.txt',
    list: DECKS.meren.defaultList,
    aiRuns: 20,
    powerMode: 'regular',
  };
  wrongRequests.push(
    [
      'an unknown power mode',
      { ...goldfishRequest(10, [DECKS.meren.defaultList]), powerMode: 'turbo' },
    ],
    [
      'an analysis of a file outside the logs',
      { ...analyzeRequest, logFile: '../PLAN.md' },
    ],
    ['an analysis with no AI runs', { ...analyzeRequest, aiRuns: 0 }],
    ['a cut of no cards', { ...cutRequest, cards: [] }],
    ['a card cut twice', { ...cutRequest, cards: ['Sol Ring', 'Sol Ring'] }],
    ['a cut card not in the list', { ...cutRequest, cards: ['Dispel'] }],
    ['cutting a land', { ...cutRequest, cards: ['Swamp'] }],
    [
      'a replacement that is no basic',
      { ...cutRequest, replacement: 'Sol Ring' },
    ],
  );
  const runBefore = await callApi<CurrentRunAnswer>(port, '/api/runs/current');
  let allRefused = true;
  for (const [what, request] of wrongRequests) {
    const answer = await callApi<{ error?: string }>(
      port,
      '/api/runs',
      request,
    );
    allRefused &&= check(
      `${what} is refused (${answer.status}: ${answer.body.error})`,
      answer.status === 400,
    );
  }
  const runAfter = await callApi<CurrentRunAnswer>(port, '/api/runs/current');
  return (
    check(
      'a refused request starts no run',
      runAfter.body?.runId === runBefore.body?.runId,
    ) && allRefused
  );
}

/** --rank and --hands: they log no games, but their report is kept in a run folder of its own. */
async function checkRankAndHandsRuns(
  port: number,
  runFolders: string[],
): Promise<boolean> {
  const games = 200;
  const results: boolean[] = [];
  for (const mode of ['rank', 'hands'] as const) {
    await callApi(port, '/api/runs', {
      mode,
      deck: 'meren',
      list: DECKS.meren.defaultList,
      games,
      settings: {},
      powerMode: 'regular',
    });
    const state = await pollRunUntil(port, isOver);
    runFolders.push(...state.runFolders);
    const gamesPlayed = mode === 'hands' ? 2 * games : games;
    const savedReport = readRunReport(runFolderOf(state.runFolders[0] ?? ''));
    results.push(
      check(
        `${mode}: done with ${state.gamesPlayed} of ${state.gamesTotal} games`,
        state.status === 'done' &&
          state.gamesPlayed === gamesPlayed &&
          state.gamesTotal === gamesPlayed,
      ),
      check(
        `${mode}: gives its report`,
        (state.report?.kind === 'rank' && state.report.rows.length > 0) ||
          (state.report?.kind === 'hands' &&
            state.report.byLandCount.length === 9),
      ),
      check(
        `${mode}: keeps the report in a run folder without games`,
        state.runFolders.length === 1 &&
          savedReport?.kind === mode &&
          readIndex(runFolderOf(state.runFolders[0])).length === 0,
      ),
    );
  }
  return results.every(Boolean);
}

/** --cut: the list and one variant per card, compared; a double-faced card is cut by its front face. */
async function checkCutRun(
  port: number,
  runFolders: string[],
): Promise<boolean> {
  const games = 40;
  const cards = ['Sol Ring', 'Grave Researcher'];
  const cutFolder = path.join(DECKS.meren.dir, 'lists', 'cuts');
  const hadCutFolder = fs.existsSync(cutFolder);
  const variantFiles = ['cut_Sol_Ring.txt', 'cut_Grave_Researcher.txt'].map(
    (name) => path.join(cutFolder, name),
  );
  // a variant a cut test of the user wrote is left in place
  const newVariantFiles = variantFiles.filter((file) => !fs.existsSync(file));
  try {
    await callApi(port, '/api/runs', {
      mode: 'cut',
      deck: 'meren',
      list: DECKS.meren.defaultList,
      games,
      settings: {},
      powerMode: 'regular',
      cards,
      replacement: 'Swamp',
    });
    const state = await pollRunUntil(port, isOver);
    runFolders.push(...state.runFolders);
    const report = state.report;
    return [
      check(
        `cut: done with ${state.gamesPlayed} of ${state.gamesTotal} games`,
        state.status === 'done' &&
          state.gamesPlayed === 3 * games &&
          state.gamesTotal === 3 * games,
      ),
      check(
        'cut: compares the list with a variant per card',
        report?.kind === 'kill-turns' &&
          report.cutReplacement === 'Swamp' &&
          report.rows.map((row) => row.label).join() ===
            ['decklist.txt', 'cut Sol Ring', 'cut Grave Researcher'].join(),
      ),
      check(
        'cut: writes the variants and keeps the report without games',
        variantFiles.every((file) => fs.existsSync(file)) &&
          readRunReport(runFolderOf(state.runFolders[0] ?? ''))?.kind ===
            'kill-turns' &&
          readIndex(runFolderOf(state.runFolders[0] ?? '')).length === 0,
      ),
    ].every(Boolean);
  } finally {
    for (const file of newVariantFiles) fs.rmSync(file, { force: true });
    if (!hadCutFolder && fs.existsSync(cutFolder)) fs.rmdirSync(cutFolder);
  }
}

/** --analyze of a real log: runs in a worker, reports the turns and the AI replay, can be stopped. */
async function checkAnalyzeRuns(
  port: number,
  runFolders: string[],
): Promise<boolean> {
  const logFile = 'game3_t4_silence_codie_ad_teferi.txt';
  const request = {
    mode: 'analyze',
    deck: 'codie',
    logFile,
    list: DECKS.codie.defaultList,
    aiRuns: 20,
    powerMode: 'regular',
  };
  await callApi(port, '/api/runs', request);
  const state = await pollRunUntil(port, isOver);
  runFolders.push(...state.runFolders);
  const report = state.report?.kind === 'analyze' ? state.report : undefined;
  const checks = report?.turns.flatMap((turn) => turn.checks) ?? [];
  const eventCount = fs
    .readFileSync(path.join(DECKS.codie.dir, 'logs', logFile), 'utf-8')
    .split('\n')
    .filter((line) => /^T\d+;/.test(line.trim())).length;
  const results = [
    check(
      `analyze: done with ${state.gamesPlayed} of ${state.gamesTotal} steps`,
      state.status === 'done' &&
        state.gamesPlayed === state.gamesTotal &&
        state.gamesTotal === (report?.turns.length ?? -1) + 20,
    ),
    check(
      'analyze: reports every turn and an AI replay',
      !!report &&
        report.turns.length === report.lastTurn &&
        report.aiReplay?.runs === 20 &&
        report.aiReplay.killByTurnPercent.length === 7,
    ),
    check(
      'analyze: each check stands at an event of the log',
      checks.length > 0 &&
        checks.every(
          (kill) => kill.eventIndex >= 0 && kill.eventIndex < eventCount,
        ),
    ),
    check(
      'analyze: keeps the report in a run folder without games',
      state.runFolders.length === 1 &&
        readRunReport(runFolderOf(state.runFolders[0]))?.kind === 'analyze' &&
        readIndex(runFolderOf(state.runFolders[0])).length === 0,
    ),
  ];
  // Stop ends the worker: the run is over at once, long before 2000 replays
  await callApi(port, '/api/runs', { ...request, aiRuns: 2000 });
  await pollRunUntil(port, (run) => run.gamesPlayed > 0);
  await callApi(port, '/api/runs/current/stop', {});
  const stopped = await pollRunUntil(port, isOver);
  runFolders.push(...stopped.runFolders);
  results.push(
    check(
      'analyze: can be stopped',
      stopped.status === 'stopped' && stopped.report === undefined,
    ),
  );
  return results.every(Boolean);
}

function checkPowerModes(): boolean {
  const regular = machineUse('regular');
  const eco = machineUse('eco');
  const superEco = machineUse('super-eco');
  return check(
    `power modes: ${regular.workers}, ${eco.workers} and ${superEco.workers} workers, the eco modes with rests`,
    regular.busyPercent === 100 &&
      eco.workers <= regular.workers &&
      eco.busyPercent < 100 &&
      superEco.workers === 1 &&
      superEco.busyPercent < 100,
  );
}

export async function runRunsTests(): Promise<boolean> {
  const server = await startServer(0);
  const port = (server.address() as AddressInfo).port;
  const runFolders: string[] = [];
  try {
    const results = [
      checkPowerModes(),
      await checkGoldfishRun(port, runFolders),
      await checkPodRun(port, runFolders),
      await checkPodRankRuns(port, runFolders),
      await checkRegressRun(port),
      await checkStoppedRun(port, runFolders),
      await checkRankAndHandsRuns(port, runFolders),
      await checkCutRun(port, runFolders),
      await checkAnalyzeRuns(port, runFolders),
      await checkWrongRequests(port),
    ];
    return results.every(Boolean);
  } finally {
    server.close();
    for (const runName of runFolders)
      fs.rmSync(runFolderOf(runName), { recursive: true, force: true });
  }
}
