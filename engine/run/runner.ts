/**
 * Run many goldfish games for a deck, in parallel worker threads. Every list is played on the same seeds (1..n), so
 * differences between lists come from the cards. The tables are printed by report.ts, the card ranking is in ranking.ts.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as C from '../cards/cards';
import { Config } from '../game/game-types';
import { Game } from '../game/game';
import { goldfishGameLog } from '../game-log/game-log';
import type { KillTurns } from '../../shared/run-types';
import type { RegressSpec } from '../tools/regress';
import {
  GameIndexRow,
  gamesFileName,
  writeGamesFile,
} from '../game-log/game-log-files';
import { describeKillTurns } from '../game-log/game-log-run';
import { formatGameLog } from '../game-log/game-log-text';
import { Rng } from '../util/rng';
import { rulesOf } from '../card-rules/card-rules';
import { ANSWERS } from '../game/answers';
import {
  RunControl,
  runJobsInWorkers,
  splitSeedsIntoJobs,
} from './worker-pool';

/** What a deck folder exports (decks/<name>/index.ts). */
export interface Deck {
  name: string;
  dir: string;
  defaultList: string;
  /** What the two numbers a game returns mean: [long name, short column name] for each.
   *  Default (Gale): first turn with any kill, and with counter backup. */
  metrics?: [[string, string], [string, string]];
  /** The turns shown in comparison tables (default: 6, 7 and the last turn). */
  compareTurns?: number[];
  /** Card ranking: decklist sections whose cards aren't judged (interaction is dead in a goldfish game, like
   *  counterspells), except the cards listed; and the turn the "win by" column uses (default 7). */
  rankProtect?: { sections: string[]; except?: string[]; cards?: string[] };
  rankTurn?: number;
  /** --diag: what to report per list from the games' diag() records plus "win" (the win turn, null = none).
   *  unit "%" = share of games, "turn" = a turn number, "n" = a plain number. */
  diagMetrics?: {
    label: string;
    unit: '%' | 'turn' | 'n';
    measure: (rows: DiagRow[]) => number;
  }[];
  /** --diag records the cEDH measures (engine/game/cedh-measures.ts; report them with cedhMetrics). */
  cedhMeasures?: boolean;
  /** --hands: yes/no questions about an opening hand (per deck), reported next to the outcome. */
  handFeatures?: { label: string; matches: (hand: C.CardDef[]) => boolean }[];
  /** Names the player uses in Archidekt logs as trackers, not cards (their counter is read by syncFromLog). */
  logTrackers?: string[];
  /** Tokens that are sacrificed whenever they're tapped (Food, Treasure): a tap in the log means they're gone. */
  logSacOnTap?: string[];
  /** Pod games: settings that differ from the goldfish ones (e.g. a win rule that only made sense against goldfish opponents). */
  podConfig?: (players: number) => Config;
  /** The deck handles drawing from its own empty library itself (Mike: Laboratory Maniac / Living Conundrum). */
  ownsDecking?: boolean;
  config: Config;
  /** The deck's own tests (`--test`): true when all pass. */
  tests?: () => boolean;
  /** What `--regress` records (lists relative to the deck folder). A pod-only deck has none. */
  regress?: Omit<RegressSpec, 'tests'>;
  /** What the deck's own settings mean, for the app (shared settings: engine/run/setting-descriptions.ts). */
  settingDescriptions?: Record<string, string>;
  Game: new (
    commanders: string[],
    library: string[],
    rng: Rng,
    config: Config,
    verbose?: boolean,
    mode?: 'any' | 'protected',
  ) => Game<unknown>;
}

/** Short names of a deck's two kill turns, for a line of text: ["win", "1st dead"]. */
export function killTurnNamesOf(deck: Deck): [string, string] {
  if (!deck.metrics) return ['win', 'win with backup'];
  return [deck.metrics[0][1] || 'win', deck.metrics[1][1]];
}

export type { KillTurns };

/** What a game reports for --diag: its win turn ("win") and the deck's own numbers from Game.diag(). */
export type DiagRow = Record<string, number | null>;

/** What to measure in a batch of games. */
type JobKind = 'kills' | 'seen4' | 'diag' | 'hands';

/** A batch of games for a worker thread to play. */
export interface Job {
  deck: string;
  list: string;
  seeds: number[];
  config: Config;
  what: JobKind;
  /** hands: 7 = the raw opening 7, 6 = draw 7 and bottom the least useful card (a mulligan to 6). */
  size?: number;
  /** Set to log the games: the run folder the job writes its games file to, and the job's number in the run. */
  logFolder?: string;
  jobNumber?: number;
}

/** A game's win turn and a list of card names: the opening hand (--hands), or the cards seen by turn 4 (--rank). */
export type WinTurnAndCards = [number | null, string[]];

export type JobResult = {
  kills?: KillTurns[];
  /** kills: the seeds whose game had a kill miss (a line the search found that the real game could not play). */
  killMissSeeds?: number[];
  seen4?: WinTurnAndCards[];
  diag?: DiagRow[];
  hands?: WinTurnAndCards[];
  /** One row per logged game (see game-log-files.ts). */
  logRows?: GameIndexRow[];
  errors: [number, string][];
  /** Set on the merged result of a run: true if it was stopped before every game was played. */
  wasStopped?: boolean;
};

// ================================================================ machine and files

/** Eco mode: each worker rests after every chunk of games so that it is busy only this percent of the time. */
let busyPercent = 100;
export function setDuty(percent: number): void {
  busyPercent = Math.min(100, Math.max(5, percent));
}

export function cpuCores(): number {
  return os.availableParallelism?.() ?? os.cpus().length;
}

/** One worker thread per core but one, so the machine stays usable. */
export function defaultWorkers(): number {
  return Math.max(1, cpuCores() - 1);
}

/** A decklist path as given, or relative to the deck's folder (e.g. lists/proposed.txt). */
export function resolveList(deck: Deck, listPath: string): string {
  if (fs.existsSync(listPath)) return listPath;
  const inDeckFolder = path.join(deck.dir, listPath);
  if (fs.existsSync(inDeckFolder)) return inDeckFolder;
  throw new Error(
    `decklist not found: ${listPath} (also looked in ${deck.dir})`,
  );
}

/** Stops with a hint if a list has cards without data; notes cards that are played generically. */
export function checkList(file: string): void {
  const decklist = C.loadDecklist(file);
  const total = decklist.commanders.length + decklist.library.length;
  if (decklist.missing.length) {
    // addMissingCards (scryfall.ts) already tried to find these cards
    console.log(`!! ${file}: no card data for: ${decklist.missing.join(', ')}`);
    process.exit(1);
  }
  // (decklist.generic is the cards outside C.KNOWN, which also decides rock detection: the engine's card rules and
  // answer table are left out here, so the note can serve as the audit of what has no rules)
  const generic = decklist.generic.filter(
    (name) => !rulesOf(C.get(name)) && !(name in ANSWERS),
  );
  if (generic.length)
    console.log(
      `Note (${path.basename(file)}): these cards have no special rules in the simulator and are played ` +
        `generically: ${generic.join(', ')}`,
    );
  if (total !== 100)
    console.log(
      `Note (${path.basename(file)}): deck has ${total} cards (expected 100).`,
    );
}

// ================================================================ playing games

function newGame(
  deck: Deck,
  decklist: C.Decklist,
  seed: number,
  config: Config,
  mode: 'any' | 'protected',
  verbose = false,
): Game<unknown> {
  return new deck.Game(
    decklist.commanders,
    decklist.library,
    new Rng(seed),
    config,
    verbose,
    mode,
  );
}

/** Plays the seeds of a job and collects what the job asks for. */
export function runJob(deck: Deck, job: Job): JobResult {
  const decklist = C.loadDecklist(job.list);
  const result: JobResult = { errors: [] };
  if (job.what === 'seen4') result.seen4 = [];
  else if (job.what === 'diag') result.diag = [];
  else if (job.what === 'hands') result.hands = [];
  else {
    result.kills = [];
    result.killMissSeeds = [];
  }

  const logFolder = job.logFolder;
  const isLogged = logFolder !== undefined;
  const gamesAsJson: string[] = [];
  if (isLogged) result.logRows = [];
  /** Keeps the log of a game for the job's games file, and its result for the index. */
  const keepLog = (
    seed: number,
    game: Game<unknown> | null,
    killTurns?: KillTurns,
    error?: string,
  ) => {
    if (!isLogged) return;
    result.logRows!.push({
      seed,
      file: gamesFileName(job.jobNumber!),
      line: gamesAsJson.length,
      tags: [],
      killTurns,
      error,
    });
    const gameLog = goldfishGameLog(
      seed,
      deck.name,
      decklist.commanders,
      decklist.library.length,
      game?.log ?? [],
    );
    gamesAsJson.push(JSON.stringify(gameLog));
  };

  for (const seed of job.seeds) {
    let game: Game<unknown> | null = null;
    try {
      if (job.what === 'hands') {
        result.hands!.push(playOpeningHand(deck, decklist, seed, job));
        continue;
      }
      // "kills": one game gives both kill turns: until the first kill appears the "any" and "protected" games
      // make identical choices, and the protected game records that first kill too
      const mode = job.what === 'kills' ? 'protected' : 'any';
      game = newGame(deck, decklist, seed, job.config, mode, isLogged);
      game.recordsCedhMeasures = job.what === 'diag' && !!deck.cedhMeasures;
      const killTurns = game.play();
      addGameResult(result, job.what, seed, game, killTurns);
      keepLog(seed, game, killTurns);
    } catch (error) {
      // a simulator bug in one game must not kill the whole run
      const message =
        error instanceof Error ? (error.stack ?? error.message) : String(error);
      result.errors.push([seed, message]);
      keepLog(seed, game, undefined, message); // the log up to the crash
    }
  }
  if (isLogged) writeGamesFile(logFolder, job.jobNumber!, gamesAsJson);
  return result;
}

/** Adds what the job asks for of a finished game. */
function addGameResult(
  result: JobResult,
  what: Job['what'],
  seed: number,
  game: Game<unknown>,
  killTurns: KillTurns,
): void {
  const [anyKillTurn] = killTurns;
  if (what === 'diag')
    result.diag!.push({
      win: anyKillTurn,
      killMisses: game.killMisses,
      killChanceFails: game.killChanceFails,
      ...game.cedhDiag(),
      ...game.diag(),
    });
  else if (what === 'seen4') {
    if (game.seen4 !== null) result.seen4!.push([anyKillTurn, [...game.seen4]]);
  } else {
    result.kills!.push(killTurns);
    if (game.killMisses > 0) result.killMissSeeds!.push(seed);
  }
}

/** --hands: the opening hand is the first 7 cards (no mulligan); size 6 puts the least useful card on the bottom. */
function playOpeningHand(
  deck: Deck,
  decklist: C.Decklist,
  seed: number,
  job: Job,
): WinTurnAndCards {
  const game = newGame(deck, decklist, seed, job.config, 'any');
  let handNames: string[] = [];
  game.mulligan = function (this: Game<unknown>) {
    this.hand = this.library.splice(0, 7);
    if (job.size === 6) {
      let worst = this.hand[0];
      for (const card of this.hand)
        if (this.cardValue(card) < this.cardValue(worst)) worst = card;
      this.hand.splice(this.hand.indexOf(worst), 1);
      this.library.push(worst);
    }
    handNames = this.hand.map((card) => card.name);
  };
  const [anyKillTurn] = game.play();
  return [anyKillTurn, handNames];
}

/** Play seeds 1..n in worker threads (see worker-pool.ts).
 *  logFolder: a run folder (game-log-files.ts) to write every game's log to.
 *  control: progress and stopping; a stopped run returns the games played so far, with wasStopped set. */
export async function simulate(
  deck: Deck,
  listFile: string,
  gameCount: number,
  config: Config,
  workers: number,
  what: JobKind = 'kills',
  handSize = 7,
  logFolder?: string,
  control?: RunControl,
): Promise<JobResult> {
  const jobs: Job[] = splitSeedsIntoJobs(gameCount, workers).map(
    (seeds, jobNumber) => ({
      deck: deck.name,
      list: listFile,
      seeds,
      config: config,
      what,
      size: handSize,
      logFolder,
      jobNumber,
    }),
  );
  const finished = await runJobsInWorkers<Job, JobResult>(
    jobs,
    workers,
    busyPercent,
    control,
  );
  return {
    ...mergeResults(what, finished.results),
    wasStopped: finished.wasStopped,
  };
}

function mergeResults(what: JobKind, results: JobResult[]): JobResult {
  const merged: JobResult = { errors: [] };
  if (what === 'seen4')
    merged.seen4 = results.flatMap((result) => result.seen4 ?? []);
  else if (what === 'diag')
    merged.diag = results.flatMap((result) => result.diag ?? []);
  else if (what === 'hands')
    merged.hands = results.flatMap((result) => result.hands ?? []);
  else {
    merged.kills = results.flatMap((result) => result.kills ?? []);
    merged.killMissSeeds = results.flatMap(
      (result) => result.killMissSeeds ?? [],
    );
  }
  if (results.some((result) => result.logRows))
    merged.logRows = results.flatMap((result) => result.logRows ?? []);
  merged.errors = results.flatMap((result) => result.errors);
  if (merged.errors.length) {
    console.log(
      `!! ${merged.errors.length} game(s) hit a simulator bug and were skipped (seeds ` +
        `${merged.errors
          .slice(0, 10)
          .map((error) => error[0])
          .join(', ')}). First error:\n${merged.errors[0][1]}`,
    );
  }
  return merged;
}

/** --trace: plays a few games with the full play-by-play log. */
export function trace(
  deck: Deck,
  listFile: string,
  config: Config,
  firstSeed: number,
  gameCount: number,
  mode: 'any' | 'protected',
  showMoves = false,
): void {
  const decklist = C.loadDecklist(listFile);
  for (let seed = firstSeed; seed < firstSeed + gameCount; seed++) {
    const game = newGame(deck, decklist, seed, config, mode, true);
    const killTurns = game.play();
    const gameLog = goldfishGameLog(
      seed,
      deck.name,
      decklist.commanders,
      decklist.library.length,
      game.log,
    );
    const title = `Game, seed ${seed}: ${describeKillTurns(killTurns, killTurnNamesOf(deck))}`;
    console.log('\n' + formatGameLog(gameLog, { title, showMoves }));
  }
}
