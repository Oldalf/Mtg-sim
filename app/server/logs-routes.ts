/**
 * The game log calls of the API (PLAN.md task 5): the runs of this session, their games, one game as a GameLog, and the
 * real Archidekt logs of a deck.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { DECKS } from '../../decks/index';
import { readArchidektLog } from '../../engine/game-log/game-log-archidekt';
import {
  listRuns,
  readIndex,
  readRunInfo,
  readRunReport,
  runFolderOf,
} from '../../engine/game-log/game-log-files';
import { describeGameResult } from '../../engine/game-log/game-log-run';
import { buildPodRankReport, mergeCounts } from '../../engine/pod/pod-rank';
import type { GameIndexRow } from '../../shared/run-types';
import type {
  GameAnswer,
  GameListRow,
  GamesAnswer,
  LoggedRunSummary,
  LogsAnswer,
  PodRankReport,
  PodRankRunSummary,
  RealLogsAnswer,
  RunReportAnswer,
} from '../api-types';
import { RequestError } from './decks-routes';

const DEFAULT_GAMES_PER_PAGE = 50;
const MAX_GAMES_PER_PAGE = 500;

/** The games file that was unzipped last: stepping between games of one file must not unzip it again. */
let lastGamesFile: { file: string; lines: string[] } | undefined;

function findRunFolder(runName: string): string {
  if (!listRuns().includes(runName))
    throw new RequestError(404, `no run ${runName}`);
  return runFolderOf(runName);
}

function countTags(rows: GameIndexRow[]): Record<string, number> {
  const tagCounts: Record<string, number> = {};
  for (const row of rows)
    for (const tag of row.tags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
  return tagCounts;
}

export function answerLogs(): LogsAnswer {
  return listRuns().map((runName): LoggedRunSummary => {
    const runFolder = runFolderOf(runName);
    return {
      info: readRunInfo(runFolder),
      tagCounts: countTags(readIndex(runFolder)),
    };
  });
}

/** A whole number from a query value; the default when it is missing, a 400 when it is not a number. */
function readWholeNumber(
  name: string,
  value: string | null,
  defaultValue: number,
): number {
  if (value === null) return defaultValue;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0)
    throw new RequestError(400, `${name} must be a whole number, not ${value}`);
  return number;
}

export interface GamesFilter {
  tag: string | null;
  /** Pod: the index of the winning deck. */
  winner: string | null;
  from: string | null;
  count: string | null;
}

export function answerGames(runName: string, filter: GamesFilter): GamesAnswer {
  const runFolder = findRunFolder(runName);
  const runInfo = readRunInfo(runFolder);
  // "winner=none" asks for the pod games nobody won
  const isWinnerFiltered = filter.winner !== null;
  const winnerWanted =
    filter.winner === 'none'
      ? null
      : readWholeNumber('winner', filter.winner, 0);
  const matchingRows = readIndex(runFolder).filter((row) => {
    if (filter.tag !== null && !row.tags.includes(filter.tag)) return false;
    return (
      !isWinnerFiltered ||
      (row.pod !== undefined && row.pod.winner === winnerWanted)
    );
  });
  const from = readWholeNumber('from', filter.from, 0);
  const count = Math.min(
    readWholeNumber('count', filter.count, DEFAULT_GAMES_PER_PAGE),
    MAX_GAMES_PER_PAGE,
  );
  const rows = matchingRows
    .slice(from, from + count)
    .map((row): GameListRow => ({
      ...row,
      result: describeGameResult(runInfo, row),
    }));
  return { total: matchingRows.length, rows };
}

/** The report the run printed; null for a run that has none (stopped, or from before reports were saved). */
export function answerRunReport(runName: string): RunReportAnswer {
  return readRunReport(findRunFolder(runName)) ?? null;
}

/** The rank report a pod run kept, or undefined (not a pod run, or one without --rank). */
function podRankOf(runName: string): PodRankReport | undefined {
  const report = readRunReport(runFolderOf(runName));
  return report?.kind === 'pod' ? report.rank : undefined;
}

/** GET /api/pod-rank/runs?deck=: the pod runs that ranked this deck's cards, newest first. */
export function answerPodRankRuns(
  deckName: string | null,
): PodRankRunSummary[] {
  if (!deckName) throw new RequestError(400, 'deck is missing');
  return listRuns()
    .reverse()
    .flatMap((runFolder) => {
      const rank = podRankOf(runFolder);
      return rank?.deck === deckName
        ? [{ runFolder, lists: rank.lists, gameCount: rank.gameCount }]
        : [];
    });
}

/** GET /api/pod-rank?runs=a,b: the rank counts of these pod runs added up (all of one deck). */
export function answerMergedPodRank(runsText: string | null): PodRankReport {
  const runNames = (runsText ?? '').split(',').filter(Boolean);
  if (runNames.length < 2)
    throw new RequestError(400, 'runs: give two or more run folders');
  const ranks = runNames.map((runName) => {
    findRunFolder(runName);
    const rank = podRankOf(runName);
    if (!rank) throw new RequestError(400, `run ${runName} has no ranking`);
    return rank;
  });
  const deck = ranks[0].deck;
  if (ranks.some((rank) => rank.deck !== deck))
    throw new RequestError(400, 'the runs rank different decks');
  const lists = [...new Set(ranks.flatMap((rank) => rank.lists))];
  return buildPodRankReport(
    deck,
    lists,
    mergeCounts(ranks.map((rank) => rank.counts)),
    runNames,
  );
}

export function answerGame(runName: string, seedText: string): GameAnswer {
  const runFolder = findRunFolder(runName);
  const seed = Number(seedText);
  const row = readIndex(runFolder).find((candidate) => candidate.seed === seed);
  if (!row) throw new RequestError(404, `no game with seed ${seedText}`);
  const file = path.join(runFolder, row.file);
  if (lastGamesFile?.file !== file)
    lastGamesFile = {
      file,
      lines: zlib
        .gunzipSync(fs.readFileSync(file))
        .toString('utf-8')
        .split('\n'),
    };
  return JSON.parse(lastGamesFile.lines[row.line]) as GameAnswer;
}

/** Forgets the unzipped games file (the tests remove run folders, and a new run may reuse a folder name). */
export function forgetUnzippedGamesFile(): void {
  lastGamesFile = undefined;
}

function realLogsFolder(deckName: string): string {
  const deck = Object.hasOwn(DECKS, deckName) ? DECKS[deckName] : undefined;
  if (!deck) throw new RequestError(404, `no deck ${deckName}`);
  return path.join(deck.dir, 'logs');
}

export function answerRealLogs(deckName: string): RealLogsAnswer {
  const folder = realLogsFolder(deckName);
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((name) => name.endsWith('.txt'))
    .sort();
}

/** The full path of a real log of the deck; a file name that leaves the logs folder is refused (400), a missing one 404. */
export function resolveRealLogFile(deckName: string, fileName: string): string {
  const folder = path.resolve(realLogsFolder(deckName));
  const file = path.resolve(folder, fileName);
  if (!file.startsWith(folder + path.sep) || !file.endsWith('.txt'))
    throw new RequestError(400, `not a log of ${deckName}: ${fileName}`);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile())
    throw new RequestError(404, `no log ${fileName} in ${deckName}`);
  return file;
}

/** One real log as a GameLog. */
export function answerRealLog(deckName: string, fileName: string): GameAnswer {
  return readArchidektLog(resolveRealLogFile(deckName, fileName));
}
