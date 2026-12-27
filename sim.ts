/**
 * Goldfish simulator for Commander decks. One command for every deck in decks/.
 *
 *   npm run sim -- gale                                  kill-turn table for decks/gale/decklist.txt
 *   npm run sim -- gale -n 20000                         more games = less noise
 *   npm run sim -- gale decklist.txt lists/proposed.txt  compare lists on the same seeds (first = base)
 *   npm run sim -- gale --set planner=0                  same list, changed setting vs default
 *   npm run sim -- gale --trace 5                        play-by-play of 5 games
 *   npm run sim -- gale --rank                           rank cards by how much seeing them early helps
 *   npm run sim -- gale --cut "Card A" "Card B"          cut each card for a basic land and compare
 *   npm run sim -- gale --analyze logs/game6.txt         check a real game (Archidekt log) for missed kills
 *   npm run cards -- update                              download Scryfall's bulk data (only when new sets are out); cards a list
 *                                                         needs are then added to data/cards.json automatically
 *   npm run sim -- gale --eco                             power-save mode: runs in the background without loading the machine
 *   npm run sim -- gale --super-eco                       the same with one worker: the lowest, most even load
 *                                                         (below-normal priority, a quarter of the cores, resting between chunks;
 *                                                         --duty N sets the busy percentage, -w N the worker count)
 *   npm run sim -- aesi lists/proposed.txt --diag        the deck's own consistency measures per list (same seeds)
 *   npm run sim -- aesi lists/proposed.txt --hands -n 8000 how opening hands do (by land count and contents), for mulligan advice
 *   npm run logs                                         read the games of the last run (see cli/logs-command.ts);
 *                                                        every run writes its games to session-logs/ unless --no-log is given
 *   npm run app                                          the app: a local server and a page in the browser
 *                                                        (see app/server/app-command.ts)
 *   npm run sim -- gale --test                           the deck's kill-finder tests (--no-kill-misses skips the
 *                                                        300-seed kill-miss check, which --regress check also does)
 *   npm run sim -- gale --regress check                  after a refactor: results must be IDENTICAL
 *                                                        (--regress record saves a new baseline; -n 100 checks seeds 1-100 only)
 *
 * Lists and logs are looked up as given, then inside the deck's folder.
 */
import { isMainThread, parentPort, workerData } from 'worker_threads';
import * as Runner from './engine/run/runner';
import { regress } from './engine/tools/regress';
import {
  runBoardTests,
  runGoldfishLogChecks,
  runTagTests,
} from './engine/game-log/game-log.test';
import { runTokenTests } from './engine/game-log/game-log-tokens.test';
import { runKillMissTests } from './engine/game/kill-line.test';
import * as Pod from './engine/pod/pod';
import { PodJob } from './shared/pod-types';
import { AnalyzeJob, runAnalyzeJob } from './engine/run/analyze-worker';
import { Args, parseArgs, wantsEcoMode } from './cli/args';
import { runDeckCommand } from './cli/deck-command';
import { enableEcoMode, reportCpuUseAtExit } from './cli/eco';
import { runCardsCommand } from './cli/cards-command';
import { runPodCommand } from './cli/pod-command';
import { runLogsCommand } from './cli/logs-command';
import { runAppCommand } from './app/server/app-command';
import { addMissingCards } from './engine/cards/scryfall';
import * as path from 'path';
import { ROOT } from './engine/cards/cards';
import { DECKS } from './decks/index';

async function main(): Promise<void> {
  const [command, ...appArguments] = process.argv.slice(2);
  if (command === 'app') return runAppCommand(appArguments);
  if (command === '--list-decks') return listDecks();
  const args = parseArgs(process.argv.slice(2), Object.keys(DECKS));
  if (args.deck === 'pod') return runPodCommand(args, DECKS);
  if (args.deck === 'cards') return runCardsCommand(args);
  if (args.deck === 'logs') return runLogsCommand(args, DECKS);
  const deck = DECKS[args.deck];
  if (!deck)
    throw new Error(
      `unknown deck ${args.deck}; choose from ${Object.keys(DECKS).join(', ')}`,
    );
  if (wantsEcoMode(args)) {
    const { workers, dutyPercent } = enableEcoMode(args);
    args.workers = workers;
    Runner.setDuty(dutyPercent);
    reportCpuUseAtExit();
  }
  const listFiles = (args.lists.length ? args.lists : [deck.defaultList]).map(
    (list) => Runner.resolveList(deck, list),
  );
  await addMissingCards(listFiles);
  if (await runSpecialCommand(args, deck, listFiles)) return;
  await runDeckCommand(args, deck, listFiles);
}

/** For scripts/verify.mjs: the decks with a regress baseline, and every deck (each has --test). */
function listDecks(): void {
  const decks = Object.values(DECKS);
  console.log(
    JSON.stringify({
      withBaseline: decks
        .filter((deck) => deck.regress)
        .map((deck) => deck.name),
      all: decks.map((deck) => deck.name),
      // each deck's folder, so verify can tell which deck a changed file belongs to (folders may be nested)
      folders: Object.fromEntries(
        decks.map((deck) => [
          deck.name,
          path.relative(ROOT, deck.dir).replace(/\\/g, '/') + '/',
        ]),
      ),
    }),
  );
}

/** The commands that are not a simulation report: tests, regress, the log analyzer.
 *  Returns true if one of them was asked for (and has run). */
async function runSpecialCommand(
  args: Args,
  deck: Runner.Deck,
  listFiles: string[],
): Promise<boolean> {
  if (args.test) {
    const areLogChecksGood = runGoldfishLogChecks(deck);
    const isBoardRight = runBoardTests(deck);
    const areTagsRight = runTagTests();
    const areTokensRight = runTokenTests();
    // verify passes --no-kill-misses when it also runs the deck's regress, which checks more seeds for them
    const areKillLinesPlayable = args.testKillMisses
      ? runKillMissTests(deck)
      : true;
    if (!args.testKillMisses)
      console.log('(kill misses not checked here: --regress check does)');
    // a deck without tests of its own (the goldfish) only gets the log checks above
    const deckTestsPassed = deck.tests ? deck.tests() : true;
    const logTestsPassed =
      areLogChecksGood && isBoardRight && areTagsRight && areTokensRight;
    process.exit(
      logTestsPassed && areKillLinesPlayable && deckTestsPassed ? 0 : 1,
    );
  }
  if (args.regress) {
    if (!deck.regress)
      throw new Error(`${deck.name} has no regress baseline (a pod-only deck)`);
    const identical = await regress(
      deck,
      { ...deck.regress, tests: deck.tests ?? (() => true) },
      args.regress,
      args.workers,
      args.gamesGiven ? args.games : undefined,
    );
    process.exit(identical ? 0 : 1);
  }
  if (args.analyzeLog) {
    const { run: analyzeLog } = await import('./engine/tools/analyze');
    const logFile = Runner.resolveList(deck, args.analyzeLog);
    const listFile = args.analyzeList
      ? Runner.resolveList(deck, args.analyzeList)
      : listFiles[0];
    analyzeLog(deck, logFile, listFile, args.analyzeRuns, args.analyzeBudget);
    return true;
  }
  return false;
}

if (!isMainThread && workerData === 'sim-worker') {
  // a worker thread: play the seeds it is sent
  parentPort!.on('message', (job: Runner.Job | PodJob | AnalyzeJob) => {
    if ('analyze' in job)
      runAnalyzeJob(DECKS, job, (message) => parentPort!.postMessage(message));
    else
      parentPort!.postMessage(
        'pod' in job
          ? Pod.runPodJob(DECKS, job)
          : Runner.runJob(DECKS[job.deck], job),
      );
  });
} else {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
