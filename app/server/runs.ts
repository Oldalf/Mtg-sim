/**
 * The run calls of the API (PLAN.md task 4): start a run, follow it, stop it. One run at a time (decision 4); the
 * last run is kept so the page can read its report. Every run is logged to session-logs/, as on the command line.
 */
import * as path from 'path';
import { DECKS } from '../../decks/index';
import * as C from '../../engine/cards/cards';
import {
  correctGameCount,
  runFolderOf,
  writeRunReport,
} from '../../engine/game-log/game-log-files';
import { finishLoggedRun } from '../../engine/game-log/game-log-run';
import { Config } from '../../engine/game/game-types';
import {
  createGoldfishRunFolder,
  createPodRunFolder,
  createReportRunFolder,
  GoldfishMeasure,
} from '../../engine/game-log/logged-runs';
import * as Pod from '../../engine/pod/pod';
import { buildPodReport } from '../../engine/pod/pod-report';
import { buildPodRankReport, countCardsSeen } from '../../engine/pod/pod-rank';
import { PodSpec } from '../../shared/pod-types';
import {
  POWER_SAVE_BUSY_PERCENT,
  powerSaveWorkers,
  setLowPriority,
  SUPER_ECO_WORKERS,
} from '../../engine/run/power-save';
import { analyzeInWorker } from '../../engine/run/analyze-worker';
import { countLogTurns } from '../../engine/tools/analyze';
import {
  checkAgainstBaseline,
  regressGameCount,
  RegressResults,
  writeBaseline,
} from '../../engine/tools/regress';
import { buildRankReport, writeCutVariants } from '../../engine/tools/ranking';
import {
  buildDiagReport,
  buildHandsReport,
  buildKillTurnReport,
  table,
} from '../../engine/tools/report';
import * as Runner from '../../engine/run/runner';
import { RunControl } from '../../engine/run/worker-pool';
import type {
  AnalyzeRunRequest,
  CurrentRunAnswer,
  CutRunRequest,
  GameIndexRow,
  GoldfishRunRequest,
  HandsRunRequest,
  PodRunRequest,
  PowerMode,
  RankRunRequest,
  RecordBaselineAnswer,
  RegressRunRequest,
  RunReport,
  RunRequest,
  RunState,
  StartRunAnswer,
} from '../api-types';
import { RequestError } from './decks-routes';
import { resolveRealLogFile } from './logs-routes';
import { checkRunRequest } from './run-requests';

/** The run in progress, or the last one. */
interface AppRun {
  state: RunState;
  startTime: number;
  /** Set when the run is over, so its seconds stop counting. */
  endTime?: number;
  stopper: AbortController;
}

/** A run that has been checked and is ready to play. play() resolves with the report, or undefined when stopped. */
interface PreparedRun {
  gamesTotal: number;
  play: (run: AppRun) => Promise<RunReport | undefined>;
}

/** The kill-search effort of the analyzer (--budget's default). */
const ANALYZE_BUDGET = 20000;

let currentRun: AppRun | undefined;
let runsStarted = 0;

// ================================================================ the calls

/** POST /api/runs: checks the request and starts the run; answers before its games are played. */
export function startRun(body: unknown): StartRunAnswer {
  if (currentRun?.state.status === 'running')
    throw new RequestError(409, 'a run is going: wait for it or stop it');
  const request = checkRunRequest(body);
  const prepared = prepareRun(request);
  const run: AppRun = {
    state: {
      runId: String(++runsStarted),
      request,
      status: 'running',
      gamesPlayed: 0,
      gamesTotal: prepared.gamesTotal,
      secondsSoFar: 0,
      runFolders: [],
    },
    startTime: Date.now(),
    stopper: new AbortController(),
  };
  currentRun = run;
  void playRun(run, prepared, request.powerMode);
  return { runId: run.state.runId };
}

/** Is a run playing now (the card data must not change under it)? */
export function isRunGoing(): boolean {
  return currentRun?.state.status === 'running';
}

/** GET /api/runs/current */
export function answerCurrentRun(): CurrentRunAnswer {
  if (!currentRun) return null;
  const endTime = currentRun.endTime ?? Date.now();
  const seconds = (endTime - currentRun.startTime) / 1000;
  return { ...currentRun.state, secondsSoFar: Math.round(seconds * 10) / 10 };
}

/** POST /api/runs/current/stop: asks the run to stop (it ends within moments) and answers its state. */
export function stopCurrentRun(): CurrentRunAnswer {
  if (currentRun?.state.status === 'running') currentRun.stopper.abort();
  return answerCurrentRun();
}

// ================================================================ playing a run

function prepareRun(request: RunRequest): PreparedRun {
  switch (request.mode) {
    case 'goldfish':
      return prepareGoldfishRun(request);
    case 'pod':
      return preparePodRun(request);
    case 'rank':
      return prepareRankRun(request);
    case 'hands':
      return prepareHandsRun(request);
    case 'cut':
      return prepareCutRun(request);
    case 'analyze':
      return prepareAnalyzeRun(request);
    case 'regress':
      return prepareRegressRun(request);
  }
}

/** Workers and their busy share: all but one core, or what the command line's --eco and --super-eco use. */
export function machineUse(powerMode: PowerMode): {
  workers: number;
  busyPercent: number;
} {
  switch (powerMode) {
    case 'regular':
      return { workers: Runner.defaultWorkers(), busyPercent: 100 };
    case 'eco':
      return {
        workers: powerSaveWorkers(),
        busyPercent: POWER_SAVE_BUSY_PERCENT,
      };
    case 'super-eco':
      return {
        workers: SUPER_ECO_WORKERS,
        busyPercent: POWER_SAVE_BUSY_PERCENT,
      };
  }
}

async function playRun(
  run: AppRun,
  prepared: PreparedRun,
  powerMode: PowerMode,
): Promise<void> {
  setLowPriority(powerMode !== 'regular');
  try {
    const report = await prepared.play(run);
    if (report) saveReport(run, report);
    run.state.report = report;
    run.state.status = report ? 'done' : 'stopped';
  } catch (error) {
    run.state.status = 'failed';
    run.state.error = error instanceof Error ? error.message : String(error);
    console.error(error);
  } finally {
    setLowPriority(false);
    Runner.setDuty(100);
    run.endTime = Date.now();
  }
}

/** Saves the report in every run folder of the run, so the page shows it later with the games. */
function saveReport(run: AppRun, report: RunReport): void {
  for (const runFolder of run.state.runFolders)
    writeRunReport(runFolderOf(runFolder), report);
}

/** Progress of one part of a run (a list), counted on top of the games its earlier parts played. */
function controlOf(run: AppRun): RunControl {
  const gamesBefore = run.state.gamesPlayed;
  return {
    stopSignal: run.stopper.signal,
    onProgress: (gamesPlayed) => {
      run.state.gamesPlayed = gamesBefore + gamesPlayed;
    },
  };
}

/** Tags and indexes the games of a run folder; a stopped one says in run.json how many games it holds. */
function finishRunFolder(
  runFolder: string,
  rows: GameIndexRow[],
  wasStopped: boolean,
): void {
  finishLoggedRun(runFolder, rows);
  if (wasStopped) correctGameCount(runFolder, rows.length);
}

// ================================================================ goldfish

/** One list played with one set of settings: a row of the report. */
interface ListPlay {
  listFile: string;
  label: string;
  config: Config;
  /** Added to the run folder's name ("-default", "-changed"). */
  folderSuffix: string;
}

/** The lists to play, as the command line plays them: with one list and changed settings, default against changed. */
function planListPlays(
  request: GoldfishRunRequest,
  deck: Runner.Deck,
  defaultConfig: Config,
): ListPlay[] {
  const configWithSettings = { ...defaultConfig, ...request.settings };
  const changedSettings = Object.entries(request.settings).filter(
    ([name, value]) => defaultConfig[name] !== value,
  );
  const listFiles = request.lists.map((list) => Runner.resolveList(deck, list));
  if (!request.diag && listFiles.length === 1 && changedSettings.length)
    return [
      {
        listFile: listFiles[0],
        label: 'default',
        config: defaultConfig,
        folderSuffix: '-default',
      },
      {
        listFile: listFiles[0],
        label: changedSettings
          .map(([name, value]) => `${name}=${value}`)
          .join(' '),
        config: configWithSettings,
        folderSuffix: '-changed',
      },
    ];
  return listFiles.map((listFile) => ({
    listFile,
    label: path.basename(listFile),
    config: configWithSettings,
    folderSuffix: '',
  }));
}

function prepareGoldfishRun(request: GoldfishRunRequest): PreparedRun {
  const deck = DECKS[request.deck];
  const defaultConfig: Config = { ...deck.config };
  if (request.turns) defaultConfig.max_turn = request.turns;
  const plays = planListPlays(request, deck, defaultConfig);
  const measure: GoldfishMeasure = request.diag ? 'diag' : 'kills';
  return {
    gamesTotal: plays.length * request.games,
    play: async (run) => {
      const { workers, busyPercent } = machineUse(request.powerMode);
      Runner.setDuty(busyPercent);
      const results: Runner.JobResult[] = [];
      for (const listPlay of plays) {
        const result = await playList(
          run,
          deck,
          listPlay,
          request.games,
          measure,
          workers,
        );
        if (result.wasStopped) return undefined;
        results.push(result);
      }
      return goldfishReport(
        request,
        deck,
        defaultConfig,
        plays.map((listPlay) => listPlay.label),
        results,
        run.state.runFolders,
      );
    },
  };
}

/** Plays the games of one list into a new run folder. */
async function playList(
  run: AppRun,
  deck: Runner.Deck,
  listPlay: ListPlay,
  gameCount: number,
  measure: GoldfishMeasure,
  workers: number,
): Promise<Runner.JobResult> {
  const runFolder = createGoldfishRunFolder(
    deck,
    listPlay.listFile,
    gameCount,
    listPlay.config,
    measure,
    listPlay.folderSuffix,
  );
  run.state.runFolders.push(path.basename(runFolder));
  const result = await Runner.simulate(
    deck,
    listPlay.listFile,
    gameCount,
    listPlay.config,
    workers,
    measure,
    7,
    runFolder,
    controlOf(run),
  );
  finishRunFolder(runFolder, result.logRows ?? [], result.wasStopped === true);
  return result;
}

/** The kill-turn table of each list (or the --diag measures), each row with its run folder. */
function goldfishReport(
  request: GoldfishRunRequest,
  deck: Runner.Deck,
  defaultConfig: Config,
  labels: string[],
  results: Runner.JobResult[],
  runFolders: string[],
): RunReport {
  if (request.diag) {
    const report = buildDiagReport(
      deck,
      labels,
      results.map((result) => result.diag!),
      request.games,
    );
    report.rows.forEach((row, index) => (row.runFolder = runFolders[index]));
    return report;
  }
  const maxTurn = defaultConfig.max_turn as number;
  const report = buildKillTurnReport(
    labels,
    results.map((result) => table(result.kills!, maxTurn)),
    defaultConfig,
    request.games,
    deck.metrics,
    deck.compareTurns,
  );
  report.rows.forEach((row, index) => (row.runFolder = runFolders[index]));
  return report;
}

// ================================================================ rank, hands and cut

/** A run of one list that logs no games and keeps only its report. */
type OneListRequest = RankRunRequest | HandsRunRequest | CutRunRequest;

/** The deck's settings with the turns and changed settings of the request. */
function configOfOneListRun(
  deck: Runner.Deck,
  request: OneListRequest,
): Config {
  const config: Config = { ...deck.config, ...request.settings };
  if (request.turns) config.max_turn = request.turns;
  return config;
}

/** Plays games without logging them (they are not kept, only the report is). */
async function playUnlogged(
  run: AppRun,
  request: OneListRequest,
  listFile: string,
  what: 'kills' | 'seen4' | 'hands',
  handSize = 7,
): Promise<Runner.JobResult> {
  const deck = DECKS[request.deck];
  const { workers, busyPercent } = machineUse(request.powerMode);
  Runner.setDuty(busyPercent);
  return Runner.simulate(
    deck,
    listFile,
    request.games,
    configOfOneListRun(deck, request),
    workers,
    what,
    handSize,
    undefined,
    controlOf(run),
  );
}

/** Makes a run folder with no games, so the report (saved by playRun) shows on the Games page. */
function addReportFolder(
  run: AppRun,
  deck: Runner.Deck,
  listFile: string,
  gameCount: number,
  config: Config,
  measureName: 'rank' | 'hands' | 'cut' | 'analyze',
): void {
  const runFolder = createReportRunFolder(
    deck,
    listFile,
    gameCount,
    config,
    measureName,
  );
  run.state.runFolders.push(path.basename(runFolder));
}

/** The report folder of a rank, hands or cut run. */
function addOneListReportFolder(run: AppRun, request: OneListRequest): void {
  const deck = DECKS[request.deck];
  addReportFolder(
    run,
    deck,
    Runner.resolveList(deck, request.list),
    request.games,
    configOfOneListRun(deck, request),
    request.mode,
  );
}

function prepareRankRun(request: RankRunRequest): PreparedRun {
  const deck = DECKS[request.deck];
  const listFile = Runner.resolveList(deck, request.list);
  return {
    gamesTotal: request.games,
    play: async (run) => {
      const result = await playUnlogged(run, request, listFile, 'seen4');
      if (result.wasStopped) return undefined;
      addOneListReportFolder(run, request);
      return buildRankReport(
        deck,
        C.loadDecklist(listFile),
        result.seen4!,
        configOfOneListRun(deck, request),
      );
    },
  };
}

/** Plays the opening sevens, then the mulligans to six. */
function prepareHandsRun(request: HandsRunRequest): PreparedRun {
  const deck = DECKS[request.deck];
  const listFile = Runner.resolveList(deck, request.list);
  return {
    gamesTotal: 2 * request.games,
    play: async (run) => {
      const sevens = await playUnlogged(run, request, listFile, 'hands', 7);
      if (sevens.wasStopped) return undefined;
      const sixes = await playUnlogged(run, request, listFile, 'hands', 6);
      if (sixes.wasStopped) return undefined;
      addOneListReportFolder(run, request);
      return buildHandsReport(
        deck,
        sevens.hands!,
        sixes.hands!,
        configOfOneListRun(deck, request),
      );
    },
  };
}

/** Plays the list as it is, then each variant with one card replaced by the land (as --cut). */
function prepareCutRun(request: CutRunRequest): PreparedRun {
  const deck = DECKS[request.deck];
  const listFile = Runner.resolveList(deck, request.list);
  return {
    gamesTotal: (1 + request.cards.length) * request.games,
    play: async (run) => {
      const variantFiles = writeCutVariants(
        deck,
        listFile,
        request.cards,
        request.replacement,
      );
      const config = configOfOneListRun(deck, request);
      const tables = [];
      for (const file of [listFile, ...variantFiles]) {
        const result = await playUnlogged(run, request, file, 'kills');
        if (result.wasStopped) return undefined;
        tables.push(table(result.kills!, config.max_turn as number));
      }
      addOneListReportFolder(run, request);
      const report = buildKillTurnReport(
        [
          path.basename(listFile),
          ...request.cards.map((card) => `cut ${card}`),
        ],
        tables,
        config,
        request.games,
        deck.metrics,
        deck.compareTurns,
      );
      return { ...report, cutReplacement: request.replacement };
    },
  };
}

// ================================================================ analyze

/** Checks a real log in a worker (it takes up to half a minute); progress counts checked turns, then AI replays. */
function prepareAnalyzeRun(request: AnalyzeRunRequest): PreparedRun {
  const deck = DECKS[request.deck];
  const logFile = resolveRealLogFile(request.deck, request.logFile);
  const listFile = Runner.resolveList(deck, request.list);
  const gamesTotal = countLogTurns(logFile) + request.aiRuns;
  return {
    gamesTotal,
    play: async (run) => {
      const report = await analyzeInWorker(
        {
          analyze: {
            deck: request.deck,
            logFile,
            listFile,
            aiRuns: request.aiRuns,
            budget: ANALYZE_BUDGET,
          },
        },
        {
          stopSignal: run.stopper.signal,
          onProgress: (stepsDone) => (run.state.gamesPlayed = stepsDone),
        },
      );
      if (!report) return undefined;
      run.state.gamesPlayed = gamesTotal; // a log that drew cards outside the list has no AI replays
      addReportFolder(
        run,
        deck,
        listFile,
        request.aiRuns,
        { ...deck.config, max_turn: 10 },
        'analyze',
      );
      return report;
    },
  };
}

// ================================================================ regress

/** The results of each deck's last regress check in this server, kept so that it can be recorded as the baseline
 *  without playing it again (the code can't change while the server runs). */
const lastRegressResults = new Map<string, RegressResults>();

/** --regress check: the games of each regress list (the progress), then the log analyses and the tests. */
function prepareRegressRun(request: RegressRunRequest): PreparedRun {
  const deck = DECKS[request.deck];
  const spec = { ...deck.regress!, tests: deck.tests ?? (() => true) };
  return {
    gamesTotal: regressGameCount(spec),
    play: async (run) => {
      const { workers, busyPercent } = machineUse(request.powerMode);
      Runner.setDuty(busyPercent);
      lastRegressResults.delete(deck.name);
      const checked = await checkAgainstBaseline(deck, spec, workers, {
        say: () => {},
        controlForList: () => controlOf(run),
      });
      if (!checked) return undefined;
      lastRegressResults.set(deck.name, checked.results);
      return checked.report;
    },
  };
}

/** POST /api/regress/record: the deck's last regress check becomes its baseline (409 when there is none, or while a
 *  run is going). */
export function recordBaseline(body: unknown): RecordBaselineAnswer {
  const deckName =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>).deck
      : undefined;
  if (typeof deckName !== 'string' || !DECKS[deckName])
    throw new RequestError(400, 'deck must be the name of a deck');
  if (currentRun?.state.status === 'running')
    throw new RequestError(409, 'a run is going');
  const results = lastRegressResults.get(deckName);
  if (!results)
    throw new RequestError(
      409,
      `no regress check of ${deckName} to record: run one first`,
    );
  const file = writeBaseline(DECKS[deckName], results);
  lastRegressResults.delete(deckName);
  return { baselineFile: path.relative(C.ROOT, file) };
}

// ================================================================ pod

/** The pod as the engine plays it. podSpec's own checks (threat, policy) become a 400 answer. */
function buildPodSpec(request: PodRunRequest): PodSpec {
  try {
    return Pod.podSpec(
      DECKS,
      request.decks.map((seat) => `${seat.deck}:${seat.list}`),
      request.rounds,
      request.settings,
      request.threat,
      request.policy,
    );
  } catch (error) {
    throw new RequestError(
      400,
      error instanceof Error ? error.message : String(error),
    );
  }
}

function preparePodRun(request: PodRunRequest): PreparedRun {
  const podSpec = buildPodSpec(request);
  podSpec.rank = request.rank === true; // the games record what the first seat saw by turn 4
  return {
    gamesTotal: request.games,
    play: async (run) => {
      const { workers, busyPercent } = machineUse(request.powerMode);
      const runFolder = createPodRunFolder(podSpec, request.games);
      run.state.runFolders.push(path.basename(runFolder));
      const result = await Pod.simulatePod(
        podSpec,
        request.games,
        workers,
        busyPercent,
        runFolder,
        controlOf(run),
      );
      finishRunFolder(
        runFolder,
        result.logRows ?? [],
        result.wasStopped === true,
      );
      if (result.wasStopped) return undefined;
      return {
        ...buildPodReport(podSpec, result.games),
        ...(request.rank
          ? {
              rank: buildPodRankReport(
                podSpec.decks[0],
                [podSpec.lists[0]],
                countCardsSeen(
                  result.games,
                  C.loadDecklist(podSpec.lists[0]).library,
                ),
              ),
            }
          : {}),
        runFolder: path.basename(runFolder),
      };
    },
  };
}
