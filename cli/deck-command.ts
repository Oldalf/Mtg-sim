/**
 * `npm run sim -- <deck> [lists...] [options]`: simulates one deck's goldfish games and prints the report the options
 * ask for (kill-turn table, list comparison, settings comparison, --diag, --hands, --rank, --cut, --trace).
 */
import * as path from 'path';
import { Config } from '../engine/game/game-types';
import * as Runner from '../engine/run/runner';
import {
  buildDiagReport,
  buildHandsReport,
  buildKillTurnReport,
  printCompare,
  printDiag,
  printHandsReport,
  printSingle,
  Table,
  table,
} from '../engine/tools/report';
import { cuts, rank } from '../engine/tools/ranking';
import { createGoldfishRunFolder } from '../engine/game-log/logged-runs';
import { Args } from './args';
import type { KillTurnReport } from '../shared/report-types';
import { LogSession } from './log-session';

/** The deck's settings, plus --turns, as the "default" to compare against; and with --set applied on top of that. */
function buildConfigs(
  args: Args,
  deck: Runner.Deck,
): { defaultConfig: Config; configWithSettings: Config } {
  const defaultConfig: Config = { ...deck.config };
  if (args.turns) defaultConfig.max_turn = args.turns;
  const configWithSettings: Config = { ...defaultConfig };
  for (const setting of args.settings) {
    const [key, value] = setting.split('=', 2);
    if (!(key in deck.config))
      throw new Error(
        `unknown setting ${key}; choose from ${Object.keys(deck.config).join(', ')}`,
      );
    configWithSettings[key] =
      typeof deck.config[key] === 'boolean'
        ? ['1', 'true', 'yes', 'on'].includes(value.toLowerCase())
        : Number(value);
  }
  return { defaultConfig, configWithSettings };
}

export async function runDeckCommand(
  args: Args,
  deck: Runner.Deck,
  listFiles: string[],
): Promise<void> {
  const { defaultConfig, configWithSettings } = buildConfigs(args, deck);
  for (const listFile of listFiles) Runner.checkList(listFile);

  const startTime = Date.now();
  const firstList = listFiles[0];
  if (args.trace) {
    Runner.trace(
      deck,
      firstList,
      configWithSettings,
      args.seed,
      args.trace,
      args.mode,
      args.showMoves,
    );
    return;
  }
  // the normal table, list comparisons and --diag are logged; the many small runs of --rank, --cut and --hands are not
  const isLogged = !args.noLog && !args.hands && !args.rank && !args.cutCards;
  const run: DeckRun = {
    args,
    deck,
    listFiles,
    defaultConfig,
    configWithSettings,
    logSession: new LogSession(isLogged),
    startTime,
  };
  const { games, workers } = args;
  if (args.hands) {
    await printHandReport(args, deck, firstList, configWithSettings);
  } else if (args.diag) {
    await printDiagReport(run);
  } else if (args.rank) {
    await rank(deck, firstList, games, configWithSettings, workers);
  } else if (args.cutCards) {
    await cuts(
      deck,
      firstList,
      args.cutCards,
      args.cutReplacement,
      games,
      configWithSettings,
      workers,
    );
  } else if (listFiles.length > 1) {
    await compareLists(run);
  } else if (args.settings.length) {
    await compareSettings(run);
  } else {
    await printOneList(run);
  }
  run.logSession.printGamesWorthALook();
  console.log(`\n(${secondsSince(startTime)}s)`);
}

/** What one `sim` command plays, and where its games are logged. */
interface DeckRun {
  args: Args;
  deck: Runner.Deck;
  listFiles: string[];
  defaultConfig: Config;
  /** The default settings with the --set ones on top. */
  configWithSettings: Config;
  logSession: LogSession;
  startTime: number;
}

const secondsSince = (startTime: number) =>
  ((Date.now() - startTime) / 1000).toFixed(0);

/** Plays a list's games; with the log on, every game goes to a new run folder in session-logs/. */
async function simulateLogged(
  run: DeckRun,
  listFile: string,
  config: Config,
  what: 'kills' | 'diag',
  labelSuffix = '',
): Promise<Runner.JobResult> {
  const { args, deck, logSession } = run;
  const runFolder = logSession.startRun(() =>
    createGoldfishRunFolder(
      deck,
      listFile,
      args.games,
      config,
      what,
      labelSuffix,
    ),
  );
  const result = await Runner.simulate(
    deck,
    listFile,
    args.games,
    config,
    args.workers,
    what,
    7,
    runFolder,
  );
  logSession.finishRun(runFolder, result.logRows);
  return result;
}

/** The kill-turn table of a list played with the given settings. */
async function killTable(
  run: DeckRun,
  listFile: string,
  config: Config,
  labelSuffix = '',
): Promise<Table> {
  const result = await simulateLogged(
    run,
    listFile,
    config,
    'kills',
    labelSuffix,
  );
  return table(result.kills!, run.defaultConfig.max_turn as number);
}

/** The report of one or more kill-turn tables, saved with the logs. */
function saveKillTurnReport(
  run: DeckRun,
  labels: string[],
  tables: Table[],
): KillTurnReport {
  const report = buildKillTurnReport(
    labels,
    tables,
    run.defaultConfig,
    run.args.games,
    run.deck.metrics,
    run.deck.compareTurns,
  );
  run.logSession.saveReport(report);
  return report;
}

/** --diag: the deck's own measures for each list. */
async function printDiagReport(run: DeckRun): Promise<void> {
  const rowsPerList: Runner.DiagRow[][] = [];
  for (const listFile of run.listFiles) {
    const result = await simulateLogged(
      run,
      listFile,
      run.configWithSettings,
      'diag',
    );
    rowsPerList.push(result.diag!);
  }
  const report = buildDiagReport(
    run.deck,
    run.listFiles.map((listFile) => path.basename(listFile)),
    rowsPerList,
    run.args.games,
  );
  run.logSession.saveReport(report);
  printDiag(report);
}

/** One list with the default settings, against the same list with the --set ones. */
async function compareSettings(run: DeckRun): Promise<void> {
  const [listFile] = run.listFiles;
  const tables = [
    await killTable(run, listFile, run.defaultConfig, '-default'),
    await killTable(run, listFile, run.configWithSettings, '-changed'),
  ];
  const labels = ['default', run.args.settings.join(' ')];
  printCompare(saveKillTurnReport(run, labels, tables));
}

async function printOneList(run: DeckRun): Promise<void> {
  const { deck, defaultConfig } = run;
  const [listFile] = run.listFiles;
  const killTurns = await killTable(run, listFile, run.configWithSettings);
  const listName = path.relative(deck.dir, listFile) || listFile;
  saveKillTurnReport(run, [listName], [killTurns]);
  printSingle(listName, killTurns, defaultConfig, run.args.games, deck.metrics);
}

async function compareLists(run: DeckRun): Promise<void> {
  const tables: Table[] = [];
  for (const listFile of run.listFiles) {
    tables.push(await killTable(run, listFile, run.configWithSettings));
    console.log(
      `  done: ${path.basename(listFile)} (${secondsSince(run.startTime)}s)`,
    );
  }
  printCompare(saveKillTurnReport(run, run.listFiles, tables));
}

/** --hands: how opening hands of seven and of six do. */
async function printHandReport(
  args: Args,
  deck: Runner.Deck,
  listFile: string,
  config: Config,
): Promise<void> {
  const handsOfSeven = (
    await Runner.simulate(
      deck,
      listFile,
      args.games,
      config,
      args.workers,
      'hands',
      7,
    )
  ).hands!;
  const handsOfSix = (
    await Runner.simulate(
      deck,
      listFile,
      args.games,
      config,
      args.workers,
      'hands',
      6,
    )
  ).hands!;
  printHandsReport(buildHandsReport(deck, handsOfSeven, handsOfSix, config));
}
