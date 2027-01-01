/**
 * `npm run pod -- gale meren samfrodo aesi mike -n 1000 [--turns 17] [--trace 1 --seed 5] [--eco] [--set key=value]`
 * Decks play each other (see engine/pod/pod.ts).
 */
import * as path from 'path';
import { Config } from '../engine/game/game-types';
import * as Pod from '../engine/pod/pod';
import { buildPodReport, printPod } from '../engine/pod/pod-report';
import { describePodResult } from '../engine/pod/pod-report';
import { formatGameLog } from '../engine/game-log/game-log-text';
import { PodSpec } from '../shared/pod-types';
import { addMissingCards } from '../engine/cards/scryfall';
import { createPodRunFolder } from '../engine/game-log/logged-runs';
import { Deck } from '../engine/run/runner';
import { runAllEngineTests } from '../engine/testing/all-engine-tests';
import { runAllDeckPodTests } from '../decks/pod-tests/all-pod-tests';
import { Args, wantsEcoMode } from './args';
import { loadDecklist } from '../engine/cards/cards';
import {
  countCardsSeen,
  mergeCounts,
  printRanking,
  buildPodRankReport,
  readCounts,
  writeCounts,
} from '../engine/pod/pod-rank';
import { enableEcoMode } from './eco';
import { LogSession } from './log-session';

const DEFAULT_ROUNDS_CAP = 17;
const DEFAULT_GAMES = 1000;

/** The --set options: threat and policy are pod settings of their own, the rest are deck settings for every deck. */
function parsePodSettings(settings: string[]): {
  deckSettings: Config;
  threat?: string;
  policy?: string;
} {
  const deckSettings: Config = {};
  let threat: string | undefined;
  let policy: string | undefined;
  for (const setting of settings) {
    const [key, value] = setting.split('=');
    if (key === 'threat') threat = value;
    else if (key === 'policy') policy = value;
    else
      deckSettings[key] =
        value === 'true' ? true : value === 'false' ? false : Number(value);
  }
  return { deckSettings, threat, policy };
}

export async function runPodCommand(
  args: Args,
  decks: Record<string, Deck>,
): Promise<void> {
  const { deckSettings, threat, policy } = parsePodSettings(args.settings);
  if (args.test) {
    const results = [runAllEngineTests(decks), runAllDeckPodTests(decks)];
    process.exit(results.every((hasPassed) => hasPassed) ? 0 : 1);
  }
  if (args.rankMerge) {
    const rankings = args.lists.map(readCounts);
    for (const [index, counts] of rankings.entries())
      printRanking(args.lists[index], counts);
    printRanking('both lists together', mergeCounts(rankings));
    return;
  }
  const spec = Pod.podSpec(
    decks,
    args.lists,
    args.turns ?? DEFAULT_ROUNDS_CAP,
    deckSettings,
    threat,
    policy,
  );
  spec.rank = args.rank;
  await addMissingCards(spec.lists);
  if (args.trace) {
    printTracedGames(args, decks, spec);
    return;
  }
  let workers = args.workers;
  let dutyPercent = 100;
  if (wantsEcoMode(args)) ({ workers, dutyPercent } = enableEcoMode(args));
  const games = args.gamesGiven ? args.games : DEFAULT_GAMES;
  const startTime = Date.now();
  const logSession = new LogSession(!args.noLog);
  const runFolder = logSession.startRun(() => createPodRunFolder(spec, games));
  const result = await Pod.simulatePod(
    spec,
    games,
    workers,
    dutyPercent,
    runFolder,
  );
  logSession.finishRun(runFolder, result.logRows);
  const report = buildPodReport(spec, result.games);
  const counts = args.rank
    ? countCardsSeen(result.games, loadDecklist(spec.lists[0]).library)
    : null;
  // a rank run keeps its counts in the report, so the app can merge it with other runs
  logSession.saveReport({
    ...report,
    ...(counts
      ? { rank: buildPodRankReport(spec.decks[0], [spec.lists[0]], counts) }
      : {}),
    runFolder: runFolder && path.basename(runFolder),
  });
  printPod(report);
  if (counts) {
    printRanking(`${spec.decks[0]} (${spec.lists[0]})`, counts);
    if (args.rankSave) writeCounts(args.rankSave, counts);
  }
  logSession.printGamesWorthALook();
  console.log(`\n(${((Date.now() - startTime) / 1000).toFixed(0)}s)`);
}

/** --trace: plays a few games with the full play-by-play log. */
function printTracedGames(
  args: Args,
  decks: Record<string, Deck>,
  spec: PodSpec,
): void {
  for (let seed = args.seed; seed < args.seed + args.trace; seed++) {
    const game = Pod.playPod(decks, spec, seed, true);
    const title = `Pod game, seed ${seed}: ${describePodResult(spec, game)}`;
    console.log(
      '\n' + formatGameLog(game.log!, { title, showMoves: args.showMoves }),
    );
  }
}
