/**
 * Refactor safety net: the simulator must give exactly the same results before and after a change.
 *   npm run sim -- gale --regress record     save the current results to regress_baseline/<deck>.json
 *   npm run sim -- gale --regress check      run again and compare (must print IDENTICAL)
 * It records, per seed, the first kill turn ("any" and "with counter backup") for each list, the full
 * output of the log analyzer for every game log, and the kill-test output.
 * The games of the deck's own list are also checked for kill misses (as --test does, on more seeds), so
 * scripts/verify.mjs skips that part of --test for a deck whose regress it runs.
 *   npm run sim -- gale --regress check -n 100   only seeds 1-100 (a quick check while editing)
 * The app runs the check through checkAgainstBaseline and records what it found with writeBaseline.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as C from '../cards/cards';
import { run as analyze } from './analyze';
import { Deck, simulate } from '../run/runner';
import type { RunControl } from '../run/worker-pool';
import type { RegressReport } from '../../shared/report-types';

const SEEDS = 600;
const AI_RUNS = 20;

export interface RegressSpec {
  lists: string[]; // relative to the deck folder
  logLists?: Record<string, string>; // log file -> list it was played with (default: the deck's list)
  tests: () => boolean;
}

/** What a baseline file holds: the first kill turns per seed of each list, the log analyses, the test output. */
export interface RegressResults {
  games: Record<string, unknown>;
  logs: Record<string, string>;
  tests: string;
}

/** What a regress run found, and whether it was stopped before the end (then there is nothing to compare). */
export interface RegressRun {
  results: RegressResults;
  killMissSeeds: number[];
  wasStopped: boolean;
}

/** How a run is followed: a line for each step done (the command line prints them), and the control of each list's
 *  games (the app's progress and stop). */
export interface RegressFollow {
  say: (line: string) => void;
  controlForList?: (listIndex: number) => RunControl;
}

const PRINT_LINES: RegressFollow = { say: (line) => console.log(line) };

function capture(action: () => void): string {
  const out: string[] = [];
  const orig = console.log;
  console.log = (...values: unknown[]) => {
    out.push(values.map(String).join(' '));
  };
  try {
    action();
  } catch (error) {
    out.push(
      'ERROR ' + (error instanceof Error ? error.message : String(error)),
    );
  } finally {
    console.log = orig;
  }
  return out.join('\n');
}

const baselineFile = (deck: Deck) =>
  path.join(C.ROOT, 'regress_baseline', `${deck.name}.json`);

/** How many games a regress run plays: the seeds of each list. */
export const regressGameCount = (spec: RegressSpec, seeds = SEEDS) =>
  spec.lists.length * seeds;

async function collect(
  deck: Deck,
  spec: RegressSpec,
  workers: number,
  seeds: number,
  follow: RegressFollow,
): Promise<RegressRun> {
  const results: RegressResults = { games: {}, logs: {}, tests: '' };
  let killMissSeeds: number[] = [];
  for (const [listIndex, listFile] of spec.lists.entries()) {
    const result = await simulate(
      deck,
      path.join(deck.dir, listFile),
      seeds,
      { ...deck.config },
      workers,
      'kills',
      7,
      undefined,
      follow.controlForList?.(listIndex),
    );
    if (result.wasStopped) return { results, killMissSeeds, wasStopped: true };
    results.games[listFile] = result.kills;
    if (listFile === deck.defaultList)
      killMissSeeds = result.killMissSeeds ?? [];
    follow.say(`  ${listFile}: ${seeds} games`);
  }
  const logDir = path.join(deck.dir, 'logs');
  for (const logFile of fs.existsSync(logDir)
    ? fs.readdirSync(logDir).sort()
    : []) {
    if (!logFile.endsWith('.txt')) continue;
    const list = path.join(
      deck.dir,
      spec.logLists?.[logFile] ?? deck.defaultList,
    );
    results.logs[logFile] = capture(() =>
      analyze(deck, path.join(logDir, logFile), list, AI_RUNS, 20000),
    );
    follow.say(`  log ${logFile}`);
  }
  results.tests = capture(() => {
    spec.tests();
  });
  return { results, killMissSeeds, wasStopped: false };
}

/** Saves these results as the deck's baseline. Returns the file. */
export function writeBaseline(deck: Deck, results: RegressResults): string {
  const file = baselineFile(deck);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(results), 'utf-8');
  return file;
}

/** The results against the deck's baseline, as data: what --regress check prints and the app shows. */
export function compareWithBaseline(
  deck: Deck,
  run: RegressRun,
  seeds: number,
): RegressReport {
  const file = baselineFile(deck);
  const report: RegressReport = {
    kind: 'regress',
    deck: deck.name,
    seedCount: seeds,
    hasBaseline: fs.existsSync(file),
    lists: [],
    logs: [],
    areTestsSame: false,
    killMissSeeds: run.killMissSeeds,
    isIdentical: false,
  };
  if (!report.hasBaseline) return report;
  const base = JSON.parse(fs.readFileSync(file, 'utf-8')) as RegressResults;
  for (const [listFile, rows] of Object.entries(base.games) as [
    string,
    [number | null, number | null][],
  ][]) {
    const current = (run.results.games[listFile] ?? []) as [
      number | null,
      number | null,
    ][];
    const differingSeeds: number[] = [];
    rows.slice(0, seeds).forEach((row, i) => {
      if (!current[i] || current[i][0] !== row[0] || current[i][1] !== row[1])
        differingSeeds.push(i + 1);
    });
    report.lists.push({
      list: listFile,
      seedCount: Math.min(seeds, rows.length),
      differingSeeds,
    });
  }
  for (const [logFile, savedText] of Object.entries(base.logs))
    report.logs.push({
      file: logFile,
      isSame: run.results.logs[logFile] === savedText,
    });
  report.areTestsSame = run.results.tests === base.tests;
  report.isIdentical =
    isEverythingTheSame(report) && report.killMissSeeds.length === 0;
  return report;
}

function isEverythingTheSame(report: RegressReport): boolean {
  return (
    report.lists.every((list) => list.differingSeeds.length === 0) &&
    report.logs.every((log) => log.isSame) &&
    report.areTestsSame
  );
}

/** Plays the deck's regress games, logs and tests and compares them with its baseline. Returns the report and the
 *  results (to record them), or null when the run was stopped. */
export async function checkAgainstBaseline(
  deck: Deck,
  spec: RegressSpec,
  workers: number,
  follow: RegressFollow,
  seeds = SEEDS,
): Promise<{ report: RegressReport; results: RegressResults } | null> {
  const run = await collect(deck, spec, workers, seeds, follow);
  if (run.wasStopped) return null;
  return {
    report: compareWithBaseline(deck, run, seeds),
    results: run.results,
  };
}

/** The kill-miss check of --test (kill-line.test.ts), on the games regress played with the deck's own list. */
function printKillMisses(deck: Deck, killMissSeeds: number[], seeds: number) {
  const isGood = killMissSeeds.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} kill lines played for real: ${seeds} seeds of ${deck.defaultList}, ` +
      `${killMissSeeds.length} with a kill miss` +
      (isGood
        ? ''
        : ` (seeds ${killMissSeeds.slice(0, 10).join(', ')}; KILL_MISS_LOG_SEED=<seed> with --test shows the log)`),
  );
}

function printComparison(report: RegressReport): void {
  for (const list of report.lists) {
    const differing = list.differingSeeds;
    console.log(
      `${differing.length ? 'BAD' : 'OK '} ${list.list}: ${differing.length} of ${list.seedCount} seeds differ` +
        (differing.length
          ? ` (first: ${differing.slice(0, 10).join(', ')})`
          : ''),
    );
  }
  for (const log of report.logs)
    console.log(`${log.isSame ? 'OK ' : 'BAD'} log ${log.file}`);
  console.log(`${report.areTestsSame ? 'OK ' : 'BAD'} kill-finder tests`);
  console.log(isEverythingTheSame(report) ? 'IDENTICAL' : 'DIFFERENT');
}

/** The command line's --regress. seeds: how many seeds to play and compare (fewer than the baseline's 600 only for a
 *  check). */
export async function regress(
  deck: Deck,
  spec: RegressSpec,
  mode: string,
  workers: number,
  seeds = SEEDS,
): Promise<boolean> {
  if (mode === 'record' && seeds !== SEEDS)
    throw new Error(`a baseline is always recorded with ${SEEDS} seeds`);
  const run = await collect(deck, spec, workers, seeds, PRINT_LINES);
  printKillMisses(deck, run.killMissSeeds, seeds);
  const hasNoKillMisses = run.killMissSeeds.length === 0;
  if (mode === 'record') {
    console.log(`recorded to ${writeBaseline(deck, run.results)}`);
    return hasNoKillMisses;
  }
  const report = compareWithBaseline(deck, run, seeds);
  if (!report.hasBaseline)
    throw new Error(
      `${deck.name} has no baseline yet: record one with --regress record`,
    );
  printComparison(report);
  return report.isIdentical;
}
