/**
 * Pod simulation: several decks play against each other (see engine/pod/PLAN.md).
 *
 * Each player keeps its own Game (its hand, battlefield, mana and AI). The pod owns the shared truth: who is alive,
 * each player's life, library and poison, and the turn order (see pod-table.ts). Before a player's turn the pod
 * writes the other players into that game's opponent arrays; after the turn it reads them back and applies what
 * changed to the real players. So a deck's "each opponent loses 1" hits real decks.
 *
 * What a pod game has, and where it lives:
 *  - A race: shared life, elimination, declared wins (a combo or kill line wins on the spot).
 *  - Real combat: an attack goes at one chosen opponent, who blocks with its real untapped creatures by the shared
 *    rule (pod-blocking.ts); creatures die; 21 combat damage from one commander kills (pod-combat.ts). With
 *    `--set pod_race=true` this is switched off and each deck's goldfish combat rule decides what connects.
 *  - Interaction (pod-interaction.ts; engine/game/answers.ts lists the cards). When a deck declares a win in the middle of
 *    its turn, the others may answer at instant speed with the mana they left untapped. A big spell may be countered
 *    when it is cast. After its own turn a deck uses removal on the biggest threat and a board wipe when far behind.
 *    `--set pod_answers=false` switches all of this off.
 *  - Threat: each player has a threat score (Game.threat: board, mana, hand, damage dealt, the deck's own "close to
 *    winning"). Attacks lean to the biggest threat (`--set threat=leader`, the default), or spread (the player we've
 *    hurt least), weakest (the lowest life) or damage (where the attack does most). Removal and counterspells aim at
 *    the biggest threat.
 *
 * This file plays a game round by round, and runs many games in worker threads.
 *
 *   npm run pod -- gale meren samfrodo aesi mike -n 1000       (a deck may name its list: gale:lists/proposed.txt)
 */
import { Config } from '../game/game-types';
import { gamesFileName, writeGamesFile } from '../game-log/game-log-files';
import { buildArena } from './pod-arena';
import { affectsOtherPlayers } from '../card-rules/card-rules';
import { useRemovalAfterTurn } from './pod-interaction';
import {
  playOpponentsEndStep,
  playsInOpponentsEndStep,
  winOnOpponentsTurn,
} from '../game/instant-speed';
import { silenceTheLeaderInUpkeep } from './pod-line-stoppers';
import { PodTable } from './pod-table';
import { PodGame, PodJob, PodJobResult, PodSpec } from '../../shared/pod-types';
import { Deck, resolveList } from '../run/runner';
import {
  RunControl,
  runJobsInWorkers,
  splitSeedsIntoJobs,
} from '../run/worker-pool';

/** Play one pod game. */
export function playPod(
  allDecks: Record<string, Deck>,
  spec: PodSpec,
  seed: number,
  verbose = false,
): PodGame {
  return playRounds(seatPlayers(allDecks, spec, seed, verbose), spec);
}

/** A new table with every player seated and holding an opening hand. */
export function seatPlayers(
  allDecks: Record<string, Deck>,
  spec: PodSpec,
  seed: number,
  verbose: boolean,
): PodTable {
  const table = new PodTable(allDecks, spec, seed, verbose);
  if (table.isRealCombat) {
    const arena = buildArena(table);
    for (const game of table.games) game.arena = arena;
    // the other players' Gauntlet of Power or Lavaleaper: only then do the power, haste and mana checks look at them
    const mayBeAffectedByOtherPlayers = table.games.some((game) =>
      [...game.library, ...game.command].some(affectsOtherPlayers),
    );
    for (const game of table.games)
      game.mayBeAffectedByOtherPlayers = mayBeAffectedByOtherPlayers;
    // a deck's stax piece (Defense Grid, Drannith Magistrate): every player's costs, casts and searches look for them
    const mayFaceStax = table.games.some((game) => game.mayFaceStax);
    for (const game of table.games) game.mayFaceStax = mayFaceStax;
  }
  for (const [player, game] of table.games.entries()) {
    game.isStartingPlayer = player === table.turnOrder[0];
    game.setup();
  }
  table.logOpeningHands();
  return table;
}

/** Plays the game at a table to its end. */
export function playRounds(table: PodTable, spec: PodSpec): PodGame {
  for (table.round = 1; table.round <= spec.cap; table.round++) {
    for (const player of table.turnOrder) {
      if (!table.isAlive[player]) continue;
      const finishedGame = playTurn(table, player);
      if (finishedGame) return finishedGame;
      // extra turns (Final Fortune) come right after, in the same round
      while (
        table.isAlive[player] &&
        table.games[player].pendingExtraTurns.length
      ) {
        const finishedInExtraTurn = playTurn(table, player);
        if (finishedInExtraTurn) return finishedInExtraTurn;
      }
    }
  }
  table.logRemainingCardMoves();
  return table.result(null, spec.cap, 'cap');
}

/** One player's turn. Returns the finished game if the turn ended it. */
export function playTurn(table: PodTable, player: number): PodGame | null {
  const game = table.games[player];
  const round = table.round;
  if (game.library.length === 0 && !table.decks[player].ownsDecking) {
    // would draw from an empty library
    table.eliminate(player, 'decked');
    const left = table.livingPlayers();
    if (left.length === 1) return lastStandingWins(table, left[0]);
    return null;
  }

  table.cardsDrawnThisTurn = table.games.map(() => 0);
  runUpkeepOfTheOthers(table, player);
  table.prepareTurn(player);
  table.winnerOnAnotherTurn = null;
  const waitsBefore = game.podWaits;
  table.startTurnLog(player);
  const declaredWin = game.takeTurn();
  game.pendingCrackback = 0;
  table.flushCurrentPlayerLog();
  table.currentPlayer = -1;
  if (game.podWaits > waitsBefore) table.stats.waited[player]++;

  if (table.winnerOnAnotherTurn !== null)
    return winsOnAnotherTurn(table, table.winnerOnAnotherTurn);

  // what this turn did to the others
  table.applyChangesFrom(player);
  if (game.died) table.eliminate(player, 'its own doing');
  table.eliminateLosers();
  const left = table.livingPlayers();
  if (declaredWin && table.isAlive[player]) {
    // the deck says it has won: a combo, a kill line, or its own win rule
    const how = left.length === 1 ? 'last standing' : 'declared';
    table.sayAs(player, `WINS (${how})`, 'win');
    table.logRemainingCardMoves();
    return table.result(player, round, how);
  }
  if (left.length === 1) return lastStandingWins(table, left[0]);
  if (left.length === 0) return table.result(null, round, 'nobody left');
  if (table.answersEnabled && table.isAlive[player])
    table.runOffTurn(() => useRemovalAfterTurn(table, player));
  const finishedInEndStep = runEndStepOfTheOthers(table, player);
  if (finishedInEndStep) return finishedInEndStep;
  playNextPlayersWindow(table, player);
  endThisTurnsEffects(table, player);
  return null;
}

/** "Each upkeep" triggers of the other decks (e.g. Ophiomancer), and a Silence on the leader. */
function runUpkeepOfTheOthers(table: PodTable, player: number): void {
  table.runOffTurn(() => {
    for (const [other, otherGame] of table.games.entries())
      if (other !== player && table.isAlive[other]) {
        otherGame.startOfOtherPlayersTurn();
        otherGame.opponentUpkeep(table.opponentsOf[other].indexOf(player));
      }
    // (before prepareTurn: runOffTurn between it and takeTurn would mill a card from each opponent)
    table.refreshThreats();
    silenceTheLeaderInUpkeep(table, player);
  });
}

/** What the others do in the end step of this turn. Returns the finished game if that ended it. */
function runEndStepOfTheOthers(
  table: PodTable,
  player: number,
): PodGame | null {
  // blinks the others made in this turn end with it (blink.ts)
  table.runOffTurn(() => {
    for (const [other, otherGame] of table.games.entries())
      if (other !== player && table.isAlive[other]) {
        otherGame.returnBlinkedCardsAtOpponentEndStep();
        // their delayed triggers waiting for this end step (Avacyn's return), then their "each end step" triggers
        otherGame.otherPlayersEndStep();
      }
  });
  // what the others do at instant speed in this end step (Meren's sacrifices); a drain there can kill
  table.runOffTurn(() => {
    for (const [other, otherGame] of table.games.entries())
      if (other !== player && table.isAlive[other]) otherGame.opponentEndStep();
  });
  table.eliminateLosers();
  const left = table.livingPlayers();
  if (left.length === 1) return lastStandingWins(table, left[0]);
  // a win in this end step, with the mana left from the winner's own turn (only decks with wins_on_opponents_turns on)
  for (const other of table.opponentsOf[player])
    if (
      table.isAlive[other] &&
      table.runOffTurn(() => winOnOpponentsTurn(table.games[other]))
    )
      return winsOnAnotherTurn(table, other);
  table.eliminateLosers();
  return null;
}

/** The next player's window at the end of this turn: instant speed with the mana left from its own turn
 *  (engine/game/instant-speed.ts; only decks with opponents_end_step on use it). */
function playNextPlayersWindow(table: PodTable, player: number): void {
  const nextPlayer = table.opponentsOf[player].find(
    (other) => table.isAlive[other],
  );
  if (
    nextPlayer !== undefined &&
    playsInOpponentsEndStep(table.games[nextPlayer])
  )
    table.runOffTurn(() => playOpponentsEndStep(table.games[nextPlayer]));
}

/** This turn's cleanup ends the until-end-of-turn effects on the others' permanents too. */
function endThisTurnsEffects(table: PodTable, player: number): void {
  for (const [other, otherGame] of table.games.entries())
    if (other !== player) otherGame.endUntilEndOfTurnEffects();
  for (const game of table.games) {
    // ("this turn", also when cast in the turn that ends now)
    game.sorceriesHaveFlashThisTurn = false;
    game.turnWeCantCastSpells = -1;
    game.turnWeCantCastNoncreatureSpells = -1;
  }
}

function winsOnAnotherTurn(table: PodTable, winner: number): PodGame {
  table.sayAs(winner, "WINS (declared, on another player's turn)", 'win');
  table.logRemainingCardMoves();
  return table.result(winner, table.round, 'declared');
}

function lastStandingWins(table: PodTable, winner: number): PodGame {
  table.sayAs(winner, 'WINS (last standing)', 'win');
  table.logRemainingCardMoves();
  return table.result(winner, table.round, 'last standing');
}

export function runPodJob(
  all: Record<string, Deck>,
  job: PodJob,
): PodJobResult {
  const result: PodJobResult = { games: [], errors: [] };
  const logFolder = job.logFolder;
  const isLogged = logFolder !== undefined;
  const gamesAsJson: string[] = [];
  if (isLogged) result.logRows = [];
  /** Keeps the log of a game for the job's games file, and its result for the index. */
  const keepLog = (
    seed: number,
    table: PodTable | null,
    game?: PodGame,
    error?: string,
  ) => {
    if (!isLogged || table === null) return;
    result.logRows!.push({
      seed,
      file: gamesFileName(job.jobNumber!),
      line: gamesAsJson.length,
      tags: [],
      pod: game,
      error,
    });
    gamesAsJson.push(JSON.stringify(table.gameLog()));
  };

  for (const seed of job.seeds) {
    let table: PodTable | null = null;
    try {
      table = seatPlayers(all, job.pod, seed, isLogged);
      // the log goes to the games file, not back to the main thread
      const game: PodGame = { ...playRounds(table, job.pod), log: undefined };
      result.games.push(game);
      keepLog(seed, table, game);
    } catch (error) {
      const message =
        error instanceof Error ? (error.stack ?? error.message) : String(error);
      result.errors.push([seed, message]);
      keepLog(seed, table, undefined, message); // the log up to the crash
    }
  }
  if (isLogged) writeGamesFile(logFolder, job.jobNumber!, gamesAsJson);
  return result;
}

/** Play seeds 1..n in worker threads (see worker-pool.ts).
 *  logFolder: a run folder (game-log-files.ts) to write every game's log to.
 *  control: progress and stopping; a stopped run returns the games played so far, with wasStopped set. */
export async function simulatePod(
  spec: PodSpec,
  gameCount: number,
  workers: number,
  duty: number,
  logFolder?: string,
  control?: RunControl,
): Promise<PodJobResult> {
  const jobs: PodJob[] = splitSeedsIntoJobs(gameCount, workers).map(
    (seeds, jobNumber) => ({ pod: spec, seeds, logFolder, jobNumber }),
  );
  const finished = await runJobsInWorkers<PodJob, PodJobResult>(
    jobs,
    workers,
    duty,
    control,
  );
  const results = finished.results;
  const all: PodJobResult = {
    games: results.flatMap((jobResult) => jobResult.games),
    errors: results.flatMap((jobResult) => jobResult.errors),
    wasStopped: finished.wasStopped,
  };
  if (logFolder !== undefined)
    all.logRows = results.flatMap((jobResult) => jobResult.logRows ?? []);
  if (all.errors.length)
    console.log(
      `!! ${all.errors.length} game(s) hit a simulator bug and were skipped (seeds ${all.errors
        .slice(0, 10)
        .map((failure) => failure[0])
        .join(', ')}). First error:\n${all.errors[0][1]}`,
    );
  return all;
}

/** Parse "gale" or "gale:lists/proposed.txt" into a deck and its list file. */
export function podSpec(
  all: Record<string, Deck>,
  args: string[],
  cap: number,
  set: Config,
  threat?: string,
  policyArg?: string,
): PodSpec {
  if (args.length < 3 || args.length > 6)
    throw new Error(
      `a pod has 3 to 6 decks (got ${args.length}); decks: ${Object.keys(all).join(', ')}`,
    );
  const decks: string[] = [],
    files: string[] = [];
  for (const deckArgument of args) {
    const [deckName, listName] = deckArgument.split(':');
    const deck = all[deckName];
    if (!deck)
      throw new Error(
        `unknown deck ${deckName}; choose from ${Object.keys(all).join(', ')}`,
      );
    decks.push(deckName);
    files.push(resolveList(deck, listName ?? deck.defaultList));
  }
  if (threat && !['leader', 'spread', 'weakest', 'damage'].includes(threat))
    throw new Error(
      `threat=${threat}: choose leader, spread, weakest or damage`,
    );
  const policy: Record<string, string> = {};
  for (const policyPair of (policyArg ?? '').split(',').filter(Boolean)) {
    const [deckName, policyName] = policyPair.split(':');
    if (
      !decks.includes(deckName) ||
      !['any', 'protected', 'mixed', 'window'].includes(policyName)
    )
      throw new Error(
        `policy=${policyPair}: use deck:any|protected|mixed|window (e.g. policy=gale:window)`,
      );
    policy[deckName] = policyName;
  }
  return { decks, lists: files, cap, set, threat, policy };
}
