/**
 * Check a real game (Archidekt playtester log) for missed kills, and let the AI play the same draws.
 *
 *   npm run sim -- gale --analyze logs/game1.txt                     (uses the deck's decklist.txt)
 *   npm run sim -- gale --analyze logs/game1.txt -d lists/proposed.txt --ai 300
 *
 * The log is Archidekt's simplified playtest log, one event per line:
 *   T3; Gale, Waterdeep Prodigy; moved commandZone => battlefield
 * What it does:
 *   1. Replays the log and rebuilds your hand, battlefield, graveyard and untapped mana (log-board.ts).
 *   2. Runs the deck's kill finder at the start of every turn (after the draw), after every event
 *      during the turn, and at the end of each turn (for "kill next turn").
 *   3. Gives the AI your opening hand and the same card order (shuffles ignored) and reports when
 *      it kills, so you can compare lines.
 * analyzeRealLog builds an AnalyzeReport (the app runs it in a worker); printAnalyzeReport prints it.
 * Notes: instants/sorceries on the battlefield are treated as being on the stack. Floating mana is
 * estimated from taps minus spell costs (see Board.resetPool); +1/+1 counters on Dark Ritual are
 * taken as the player's own floating-{B} record. The kill finder does not tutor in the middle of a
 * combo, so kills that need a tutor first are not found.
 */
import * as path from 'path';
import type {
  AiReplay,
  AnalyzedTurn,
  AnalyzeReport,
  KillCheckResult,
} from '../../shared/report-types';
import * as C from '../cards/cards';
import { Config, describeKillStep } from '../game/game-types';
import { Game } from '../game/game';
import { Board, BoardGame, LogEvent, parseLog } from './log-board';
import { Rng } from '../util/rng';
import { formatPlainLines } from '../game-log/game-log-text';
import { Deck } from '../run/runner';

const percentText = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** Called after each checked turn, then after each AI replay, with how many steps are done so far. */
export type AnalyzeProgress = (stepsDone: number) => void;

/** What the kill finder found on the board. */
interface KillCheck {
  /** 0 = no kill, 1 = a kill, 2 = a kill with counterspell backup. */
  killLevel: 0 | 1 | 2;
  line: string[] | null; // the steps of the kill
  note: string; // text about lines that only win with some probability
}

function checkForKill(
  game: BoardGame,
  isNextTurn: boolean,
  budget: number,
): KillCheck {
  const snapshot = game.buildKillSearchState(isNextTurn);
  if (!isNextTurn) game.addManaToKillSearchState(snapshot, game.floatA ?? 0); // floating mana of either colour (Signet, Hollow...)
  if (
    !isNextTurn &&
    !game.landPlayed &&
    game.hand.some((card) => card.land !== null)
  )
    game.addLandToKillSearchState(snapshot); // land drop still available
  if (!game.killReachable(snapshot))
    return { killLevel: 0, line: null, note: '' };
  const search = game.killSearch();
  const killLevel = search.search(snapshot, budget) as 0 | 1 | 2;
  let note = '';
  // uncertain lines (e.g. Gale's Konrad chains) are checked against real shuffles
  if (killLevel && search.lastLineProbability !== null)
    note = ` (${game.chanceName} wins ${percentText(search.lastLineProbability)} with real shuffles)`;
  else if (!killLevel && search.bestMiss !== null)
    note = ` (a ${game.chanceName} kills on average, but only ${percentText(search.bestMiss)} with real shuffles; needs ${percentText(search.minChance)})`;
  return {
    killLevel,
    line: killLevel ? (search.lastLine ?? []).map(describeKillStep) : null,
    note,
  };
}

const backupText = (killLevel: number) =>
  killLevel === 2 ? ' (with counter backup)' : '';

function describeFloatingMana(board: Board): string {
  const floating = board.floating();
  const manaText = (Object.entries(floating) as [string, number][])
    .filter(([, amount]) => amount)
    .map(
      ([kind, amount]) =>
        `${amount}${kind !== 'A' ? kind : ' either'}${kind === 'S' ? ' (instants/sorceries)' : ''}`,
    )
    .join(' ');
  const owedText = board.owed
    ? `, ${board.owed.generic + board.owed.blue + board.owed.black + board.owed.hybrid.length} mana of a cast still unpaid in the log`
    : '';
  return `estimated floating mana: ${manaText || 'none'}${owedText}`;
}

/** The board as four printed lines: hand, permanents, lands, graveyard. */
function describeBoard(board: Board): string[] {
  const nonlands = board.battlefield
    .filter((boardCard) => C.get(boardCard.name).land === null)
    .map((boardCard) => boardCard.name);
  const lands = board.battlefield
    .filter((boardCard) => C.get(boardCard.name).land !== null)
    .map((boardCard) => boardCard.name);
  return [
    `    hand:        ${board.hand.join(', ') || '-'}`,
    `    permanents:  ${nonlands.join(', ') || '-'}`,
    `    lands (${lands.length}):   ${lands.join(', ')}`,
    `    graveyard:   ${board.graveyard.join(', ') || '-'}`,
  ];
}

/** The steps of a kill line, indented as the command line prints them. */
const killLineText = (line: string[]) => line.map((step) => '        ' + step);

/** A log event with its place in the log (the viewer's line is the index + 1). */
interface PlacedEvent {
  event: LogEvent;
  eventIndex: number;
}

/** Replays the whole log turn by turn. Returns the turns, the final board and the first turn with a kill (null = none). */
function analyzeLog(
  deck: Deck,
  events: LogEvent[],
  commanders: string[],
  cards: string[],
  config: Config,
  budget: number,
  onProgress?: AnalyzeProgress,
): { turns: AnalyzedTurn[]; board: Board; firstKillTurn: number | null } {
  const board = new Board(commanders, cards, deck);
  const turnNumbers = [...new Set(events.map((event) => event[0]))].sort(
    (first, second) => first - second,
  );
  const placedEvents = events.map((event, eventIndex) => ({
    event,
    eventIndex,
  }));
  const turns: AnalyzedTurn[] = [];
  let firstKillTurn: number | null = null;
  for (const turn of turnNumbers) {
    if (turn > 1) board.newTurn();
    const turnEvents = placedEvents.filter(({ event }) => event[0] === turn);
    const { analyzedTurn, foundKill } = analyzeTurn(
      board,
      deck,
      turn,
      turnEvents,
      config,
      budget,
    );
    turns.push(analyzedTurn);
    if (foundKill) firstKillTurn = firstKillTurn || turn;
    onProgress?.(turns.length);
  }
  return { turns, board, firstKillTurn };
}

/** What was found so far in a turn of the log, and what is needed to check its next moment. */
interface TurnCheck {
  board: Board;
  turn: number;
  config: Config;
  budget: number;
  lines: string[];
  checks: KillCheckResult[];
  /** A kill was available at the start of the turn or in the middle of it. */
  foundKill: boolean;
}

/** One turn of the log. foundKill: a kill was available at the start of the turn or in the middle of it. */
function analyzeTurn(
  board: Board,
  deck: Deck,
  turn: number,
  turnEvents: PlacedEvent[],
  config: Config,
  budget: number,
): { analyzedTurn: AnalyzedTurn; foundKill: boolean } {
  const lines: string[] = [];
  const checks: KillCheckResult[] = [];
  const turnCheck: TurnCheck = {
    board,
    turn,
    config,
    budget,
    lines,
    checks,
    foundKill: false,
  };
  let startChecked = false;
  for (const {
    event: [, card, action],
    eventIndex,
  } of turnEvents) {
    const move = /^moved (\w+) => (\w+)/.exec(action);
    const isDraw = move && move[1] === 'library';
    const isUntap = action === 'untapped';
    if (!startChecked && !(isDraw || isUntap)) {
      startChecked = true;
      checkStartOfTurn(turnCheck, eventIndex);
    }
    if (!applyEvent(board, deck, turn, card, action, move, config, lines))
      continue;
    // mid-turn check after casts / resolutions (not after every tap)
    if (
      startChecked &&
      !turnCheck.foundKill &&
      move &&
      ['battlefield', 'graveyard', 'exile', 'hand'].includes(move[2])
    )
      checkAfterEvent(turnCheck, eventIndex, `${card} ${action}`);
  }
  if (!startChecked) lines.push('  (only draws this turn)');
  checkEndOfTurn(turnCheck, turnEvents[turnEvents.length - 1].eventIndex);
  return {
    analyzedTurn: { turn, onlyDraws: !startChecked, checks, lines },
    foundKill: turnCheck.foundKill,
  };
}

function checkStartOfTurn(turnCheck: TurnCheck, eventIndex: number): void {
  const { board, turn, config, budget, lines, checks } = turnCheck;
  lines.push('  Start of turn (after your draw):');
  const boardLines = describeBoard(board);
  lines.push(boardLines.join('\n'));
  // the log need not record every untap, so after turn 1 this is the turn before's copy of its next turn
  // (everything untapped, and the turn's count right: the opponents' tapped lands, their libraries)
  const check =
    turn > 1
      ? checkForKill(board.toGame(turn - 1, config), true, budget)
      : checkForKill(board.toGame(turn, config), false, budget);
  if (check.killLevel) {
    lines.push(
      `  >>> KILL AVAILABLE at the start of turn ${turn}${backupText(check.killLevel)}${check.note}:`,
      ...killLineText(check.line!),
    );
    turnCheck.foundKill = true;
  } else lines.push('    no kill with these cards' + check.note);
  checks.push(checkResult('start', eventIndex, check, boardLines, undefined));
}

function checkAfterEvent(
  turnCheck: TurnCheck,
  eventIndex: number,
  eventText: string,
): void {
  const { board, turn, config, budget, lines, checks } = turnCheck;
  const check = checkForKill(board.toGame(turn, config), false, budget);
  if (!check.killLevel && !check.note) return;
  const boardLines = describeBoard(board);
  const result = checkResult('mid', eventIndex, check, boardLines, eventText);
  if (!check.killLevel) {
    lines.push(`  (after ${eventText}: no kill${check.note})`);
    checks.push(result);
    return;
  }
  turnCheck.foundKill = true;
  const floatingMana = describeFloatingMana(board);
  lines.push(
    `  >>> KILL AVAILABLE mid-turn ${turn}, right after: ${eventText}${backupText(check.killLevel)}${check.note}`,
    boardLines.join('\n'),
    '      ' + floatingMana + ' + your untapped permanents:',
    ...killLineText(check.line!),
  );
  checks.push({ ...result, floatingMana });
}

/** The board at the end of the turn and, if the turn had no kill, whether the next one does. */
function checkEndOfTurn(turnCheck: TurnCheck, lastEventIndex: number): void {
  const { board, turn, config, budget, lines, checks } = turnCheck;
  lines.push('  End of turn:');
  const boardLines = describeBoard(board);
  lines.push(boardLines.join('\n'));
  if (turnCheck.foundKill) return;
  const check = checkForKill(board.toGame(turn, config), true, budget);
  if (check.killLevel)
    lines.push(
      `  >>> with these cards you have a kill next turn even before drawing${backupText(check.killLevel)}${check.note}:`,
      ...killLineText(check.line!),
    );
  else lines.push('    no kill next turn without new cards' + check.note);
  checks.push(checkResult('end', lastEventIndex, check, boardLines, undefined));
}

function checkResult(
  when: KillCheckResult['when'],
  eventIndex: number,
  check: KillCheck,
  board: string[],
  afterEvent: string | undefined,
): KillCheckResult {
  return {
    when,
    eventIndex,
    ...(afterEvent === undefined ? {} : { afterEvent }),
    killLevel: check.killLevel,
    note: check.note,
    killLine: check.line ?? [],
    board,
  };
}

/** Applies one log event to the board. Returns false for events that need no mid-turn check (opponent's cards, trackers). */
function applyEvent(
  board: Board,
  deck: Deck,
  turn: number,
  card: string,
  action: string,
  move: RegExpExecArray | null,
  config: Config,
  lines: string[],
): boolean {
  if (move) {
    const [, from, destination] = move;
    if (destination === 'opponentsCards') {
      lines.push(`  (opponent: ${card})`);
      return false;
    }
    if (from === 'miscCards') {
      // not a card from the deck: a tracker the player keeps (an emblem / counter) or one of our tokens
      if ((deck.logTrackers ?? []).includes(card))
        board.trackers[card] = board.trackers[card] ?? 0;
      else if (destination === 'battlefield') {
        board.addToken(card);
        lines.push(`  (token: ${card})`);
      }
      return false;
    }
    if (board.isCast(card, from, destination))
      board.payCast(card, from, turn, config);
    board.moveCard(card, from, destination);
  } else if (action === 'tapped' || action === 'untapped') {
    board.setTapped(card, action === 'tapped');
    if (card === 'The Mindskinner' && action === 'tapped')
      lines.push('  attack with The Mindskinner');
  } else if (action.startsWith('counter')) {
    const counters = /=(-?\d+)/.exec(action);
    if (counters) {
      const count = parseInt(counters[1], 10);
      for (const permanent of board.battlefield)
        if (permanent.name === card) permanent.counters = count;
      if (card in board.trackers) board.trackers[card] = count;
      if (card === 'Dark Ritual') board.ritualCounter = count;
    }
  } else if (action.startsWith('flipped') || action.startsWith('upsideDown')) {
    // "upsideDown:true": a flip card turned over (Budoka Gardener -> Dokai)
    for (const permanent of board.battlefield)
      if (permanent.name === card)
        permanent.isFlipped = action.endsWith('true');
  }
  return true;
}

/** Same opening hand and the same card order as the real game (every card that left your library, in
 *  log order, tutored cards included); the rest of the library is random and shuffles are ignored. */
function gameWithLoggedDraws(
  deck: Deck,
  commanders: string[],
  cards: string[],
  drawOrder: string[],
  rng: Rng,
  config: Config,
  verbose = false,
): Game<unknown> {
  const game = new deck.Game(commanders, cards, rng, config, verbose, 'any');
  const rest = cards.slice();
  for (const name of drawOrder) rest.splice(rest.indexOf(name), 1);
  rng.shuffle(rest);
  game.library = [...drawOrder, ...rest].map((name) => C.get(name));
  game.onPlay = false;
  game.mulligan = function (this: Game<unknown>) {
    this.hand = this.library.splice(0, 7);
  };
  game.shuffle = () => {}; // keep the real game's card order so both players see the same cards
  return game;
}

/** The log may mention cards that are not in the decklist (an opponent's, or a list that was changed). */
function findCardsMissingFromList(
  events: LogEvent[],
  decklist: C.Decklist,
): string[] {
  const inList = new Set([...decklist.library, ...decklist.commanders]);
  const miscCards = new Set(
    events
      .filter(([, , action]) => action.includes('miscCards'))
      .map(([, card]) => card),
  ); // tokens, trackers
  return [
    ...new Set(
      events
        .filter(
          ([, card, action]) =>
            !miscCards.has(card) && !action.includes('opponentsCards'),
        )
        .map(([, card]) => card),
    ),
  ]
    .filter((card) => !inList.has(card))
    .sort();
}

/** The number of turns the log has: what analyzeRealLog counts before it counts the AI's replays. */
export function countLogTurns(logFile: string): number {
  return new Set(parseLog(logFile).map((event) => event[0])).size;
}

/** Checks a real game for missed kills, then lets the AI play its draws. A list that is missing card data throws. */
export function analyzeRealLog(
  deck: Deck,
  logFile: string,
  listFile: string,
  aiRuns = 200,
  budget = 20000,
  onProgress?: AnalyzeProgress,
): AnalyzeReport {
  const decklist = C.loadDecklist(listFile);
  if (decklist.missing.length)
    throw new Error('missing card data: ' + decklist.missing.join(', '));
  const config: Config = { ...deck.config, max_turn: 10 };
  const events = parseLog(logFile);
  const cardsNotInList = findCardsMissingFromList(events, decklist);
  const { turns, board, firstKillTurn } = analyzeLog(
    deck,
    events,
    decklist.commanders,
    decklist.library,
    config,
    budget,
    onProgress,
  );
  const stepsOfTurns = turns.length;
  const replay = replayWithAi(
    deck,
    decklist,
    board.drawOrder,
    config,
    aiRuns,
    (runsDone) => onProgress?.(stepsOfTurns + runsDone),
  );
  return {
    kind: 'analyze',
    deck: deck.name,
    logFile: path.basename(logFile),
    list: path.relative(deck.dir, listFile).split(path.sep).join('/'),
    lastTurn: Math.max(...events.map((event) => event[0])),
    firstKillTurn,
    cardsNotInList,
    turns,
    aiReplay: replay.aiReplay,
    drawnNotInList: replay.drawnNotInList,
  };
}

/** Lets the AI play the same opening hand and draws as the real game, many times, and keeps its kill turns. */
function replayWithAi(
  deck: Deck,
  decklist: C.Decklist,
  drawOrder: string[],
  config: Config,
  aiRuns: number,
  onRunDone: (runsDone: number) => void,
): { aiReplay: AiReplay | null; drawnNotInList: string[] } {
  const notInList: string[] = [];
  const rest = decklist.library.slice();
  for (const name of drawOrder) {
    const index = rest.indexOf(name);
    if (index >= 0) rest.splice(index, 1);
    else notInList.push(name);
  }
  if (notInList.length)
    return {
      aiReplay: null,
      drawnNotInList: [...new Set(notInList)].sort(),
    };
  const killTurns: (number | null)[] = [];
  for (let run = 0; run < aiRuns; run++) {
    killTurns.push(
      gameWithLoggedDraws(
        deck,
        decklist.commanders,
        decklist.library,
        drawOrder,
        new Rng(1000 + run),
        config,
      ).play()[0],
    );
    onRunDone(run + 1);
  }
  const killByTurnPercent = [];
  for (let turn = 4; turn <= 10; turn++)
    killByTurnPercent.push({
      turn,
      percent:
        (killTurns.filter((killTurn) => killTurn && killTurn <= turn).length /
          killTurns.length) *
        100,
    });
  const shownGame = gameWithLoggedDraws(
    deck,
    decklist.commanders,
    decklist.library,
    drawOrder,
    new Rng(1000),
    config,
    true,
  );
  const [shownKillTurn] = shownGame.play();
  return {
    aiReplay: {
      runs: aiRuns,
      drawnCards: drawOrder.length,
      killByTurnPercent,
      shownKillTurn,
      shownGameLines: formatPlainLines(shownGame.log),
    },
    drawnNotInList: [],
  };
}

/** Prints the report as the command line always has. */
export function printAnalyzeReport(report: AnalyzeReport): void {
  if (report.cardsNotInList.length)
    console.log(
      "Note: cards in the log that are not in the decklist (ignored if opponents'): " +
        report.cardsNotInList.join(', '),
    );
  for (const turn of report.turns) {
    console.log(`\n=== Turn ${turn.turn}`);
    for (const line of turn.lines) console.log(line);
  }
  console.log(
    report.firstKillTurn
      ? `\nYour game: the log ends on turn ${report.lastTurn}. The kill finder first found a kill on turn ${report.firstKillTurn}.`
      : `\nYour game: the log ends on turn ${report.lastTurn}. The kill finder found no kill in it.`,
  );
  const replay = report.aiReplay;
  if (!replay) {
    console.log(
      `\n=== No AI replay: you drew cards that are not in this decklist (${report.drawnNotInList.join(', ')}).\n` +
        '    Pick the list the game was played with: -d <list>',
    );
    return;
  }
  console.log(
    `\n=== AI with your opening hand and your draws (${replay.drawnCards} cards in your order, rest random, no shuffles), ${replay.runs} runs`,
  );
  for (const { turn, percent } of replay.killByTurnPercent)
    console.log(
      `  kill by turn ${String(turn).padStart(2)}: ${percent.toFixed(1).padStart(5)}%`,
    );
  console.log(`\n  One AI replay (kill turn ${replay.shownKillTurn}):`);
  console.log(replay.shownGameLines.map((line) => '    ' + line).join('\n'));
}

/** The command line's --analyze: build the report and print it. */
export function run(
  deck: Deck,
  logFile: string,
  listFile: string,
  aiRuns = 200,
  budget = 20000,
): void {
  printAnalyzeReport(analyzeRealLog(deck, logFile, listFile, aiRuns, budget));
}
