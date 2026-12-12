/**
 * The table at any point of a logged game, rebuilt from the card moves (the board itself is never stored).
 * Cards are names only, so this works for a simulated game and for a real Archidekt log alike. A simulated game
 * also gives a creature token's face (CardMove.token), so tokens with the same name and other stats stay apart.
 *
 *   boardAt(gameLog, eventIndex)   every player's board after that event
 *   TableBoards                    the same, stepping through the events one by one
 *
 * The one board of a logged game. The log analyzer builds on it too (engine/tools/log-board.ts), and keeps there
 * the places where it reads a real log differently. The engine replays every simulated log through applyMove
 * (engine/game-log/game-log-moves.ts), so a change to its rules changes the logs.
 */
import {
  PLAYER_COUNTER_KINDS,
  type CardMove,
  type GameEvent,
  type GameLog,
  type ManaPaid,
  type PlayableExileCard,
  type PlayerCounters,
  type TokenFace,
} from './game-log-types';

export interface BoardPermanent {
  name: string;
  tapped: boolean;
  /** +1/+1 counters. */
  counters: number;
  isToken: boolean;
  /** A creature token's face, when the log gives one (see CardMove.token). */
  token?: TokenFace;
  /** Set by the log analyzer only: summoning sick, and a flip card turned over. */
  isSick?: boolean;
  isFlipped?: boolean;
}

/** The card a line is about. */
type MovedCard = Pick<CardMove, 'card' | 'token'>;

/** "2/2 black flying", "1/1 blue flying x999". */
export function describeTokenFace(face: TokenFace): string {
  return [
    `${face.power}/${face.toughness}`,
    ...face.colours,
    ...face.keywords,
    ...(face.copies ? [`x${face.copies}`] : []),
  ].join(' ');
}

/** A card as the log knows it: "Swamp", or a token with its face, "Vampire (2/2 black flying)". */
export function describeLoggedCard(name: string, face?: TokenFace): string {
  return face ? `${name} (${describeTokenFace(face)})` : name;
}

/** Is this permanent the one a line is about? A line with a face wants the same face; a line without one (a real
 *  log, an older log) goes by the name only. */
function isPermanentOfMove(
  permanent: BoardPermanent,
  move: MovedCard,
): boolean {
  if (permanent.name !== move.card) return false;
  if (!move.token) return true;
  return (
    !!permanent.token &&
    describeTokenFace(permanent.token) === describeTokenFace(move.token)
  );
}

/** The cards of one player's side of the table: what the card moves change. */
export interface BoardZones {
  hand: string[];
  battlefield: BoardPermanent[];
  graveyard: string[];
  exile: string[];
  commandZone: string[];
  librarySize: number;
}

/** One player's side of the table. */
export interface PlayerBoard extends BoardZones {
  /** Null when the log has no life totals (a real Archidekt log). */
  life: number | null;
  /** Energy, experience and poison: only the kinds above 0 (a real Archidekt log has none). */
  playerCounters: PlayerCounters;
  /** Floating mana as mana symbols ("UUB"), empty when the pool is empty. */
  pool: string;
  /** The exiled cards this player may play (GameEvent.playableExile). Left out when there are none. */
  playableExile?: PlayableExileCard[];
}

/** The zones that are lists of card names. */
const NAME_LIST_ZONES = ['hand', 'graveyard', 'exile', 'commandZone'] as const;
type NameListZone = (typeof NAME_LIST_ZONES)[number];
const isNameListZone = (zone: string): zone is NameListZone =>
  (NAME_LIST_ZONES as readonly string[]).includes(zone);

const TOKEN_ZONE = 'miscCards';
const PLUS_ONE_COUNTER_ACTION = /^counter:\+1 \/ \+1=(-?\d+)$/;
const MOVE_ACTION = /^moved (\w+) => (\w+)$/;

function removeFirst<T>(items: T[], matches: (item: T) => boolean): T | null {
  const index = items.findIndex(matches);
  return index < 0 ? null : items.splice(index, 1)[0];
}

/** Takes the first permanent the line is about off the battlefield, tapped or not. */
export function takeFirstPermanent(
  board: BoardZones,
  move: MovedCard,
): BoardPermanent | null {
  return removeFirst(board.battlefield, (permanent) =>
    isPermanentOfMove(permanent, move),
  );
}

/** Takes a card out of a zone of the board. Returns the permanent if it left the battlefield. */
export function takeFromZone(
  board: BoardZones,
  move: MovedCard,
  zone: string,
): BoardPermanent | null {
  if (zone === 'library') board.librarySize -= 1;
  else if (zone === 'battlefield')
    // an untapped one if there is one: the log untaps a permanent before it leaves (see game-log-moves.ts)
    return (
      removeFirst(
        board.battlefield,
        (permanent) => isPermanentOfMove(permanent, move) && !permanent.tapped,
      ) ?? takeFirstPermanent(board, move)
    );
  else if (isNameListZone(zone))
    removeFirst(board[zone], (name) => name === move.card);
  return null;
}

/** Puts a card into a zone of the board. Returns the new permanent if it entered the battlefield. */
export function putIntoZone(
  board: BoardZones,
  move: MovedCard,
  zone: string,
  isToken: boolean,
): BoardPermanent | null {
  if (zone === 'library') board.librarySize += 1;
  else if (zone === 'battlefield') {
    const permanent: BoardPermanent = {
      name: move.card,
      tapped: false,
      counters: 0,
      isToken,
      ...(move.token ? { token: move.token } : {}),
    };
    board.battlefield.push(permanent);
    return permanent;
  } else if (isNameListZone(zone)) board[zone].push(move.card);
  // anything else (miscCards, opponentsCards): the card is off this player's table
  return null;
}

/** Taps or untaps the first permanent the line is about that isn't so already, and returns it. */
export function setPermanentTapped(
  board: BoardZones,
  move: MovedCard,
  isTapped: boolean,
): BoardPermanent | null {
  const permanent = board.battlefield.find(
    (other) => isPermanentOfMove(other, move) && other.tapped !== isTapped,
  );
  if (!permanent) return null;
  permanent.tapped = isTapped;
  return permanent;
}

/** Applies one line of Archidekt's simple format to a player's board. Lines it does not know change nothing. */
export function applyMove(board: PlayerBoard, move: CardMove): void {
  const { action } = move;
  const zoneChange = MOVE_ACTION.exec(action);
  if (zoneChange) {
    const [, fromZone, toZone] = zoneChange;
    const leftBattlefield = takeFromZone(board, move, fromZone);
    const isToken =
      fromZone === TOKEN_ZONE || leftBattlefield?.isToken === true;
    putIntoZone(board, move, toZone, isToken);
    return;
  }
  if (action === 'tapped' || action === 'untapped') {
    setPermanentTapped(board, move, action === 'tapped');
    return;
  }
  const counterChange = PLUS_ONE_COUNTER_ACTION.exec(action);
  if (counterChange) {
    const counters = parseInt(counterChange[1], 10);
    const permanent = board.battlefield.find(
      (other) => isPermanentOfMove(other, move) && other.counters !== counters,
    );
    if (permanent) permanent.counters = counters;
  }
}

/** Every player's board, kept up to date event by event. */
export class TableBoards {
  readonly boards: PlayerBoard[];

  constructor(gameLog: GameLog) {
    this.boards = gameLog.players.map((player) => ({
      hand: [],
      battlefield: [],
      graveyard: [],
      exile: [],
      commandZone: player.commanders.slice(),
      librarySize: player.librarySize,
      life: null,
      playerCounters: {},
      pool: '',
    }));
  }

  apply(event: GameEvent): void {
    // the pool empties between steps; an event carries only the acting player's pool
    if (event.kind === 'turn-start')
      for (const board of this.boards) board.pool = '';
    const actingBoard = this.boards[event.player];
    if (actingBoard) {
      actingBoard.pool = event.pool ?? '';
      // like the pool, an event carries the acting player's playable exile
      if (event.playableExile) actingBoard.playableExile = event.playableExile;
      else delete actingBoard.playableExile;
    }
    for (const move of event.moves) applyMove(this.boards[move.player], move);
    event.life
      .slice(0, this.boards.length)
      .forEach((life, player) => (this.boards[player].life = life));
    // every event carries all the counters, and none when they are all 0
    this.boards.forEach(
      (board, player) =>
        (board.playerCounters = { ...event.playerCounters?.[player] }),
    );
  }
}

/** Every player's board after the event with that index (0 = the first event). */
export function boardAt(gameLog: GameLog, eventIndex: number): PlayerBoard[] {
  const table = new TableBoards(gameLog);
  for (const event of gameLog.events.slice(0, eventIndex + 1))
    table.apply(event);
  return table.boards;
}

// ================================================================ as text

/** "Swamp x3 (2 tapped)", "Insect token x2", "Vampire 2/2 black flying token", "Grist, the Hunger Tide +2" */
function describePermanents(permanents: BoardPermanent[]): string {
  const groups = new Map<string, BoardPermanent[]>();
  for (const permanent of permanents) {
    const label =
      permanent.name +
      (permanent.token ? ` ${describeTokenFace(permanent.token)}` : '') +
      (permanent.isToken ? ' token' : '') +
      (permanent.counters
        ? ` ${permanent.counters > 0 ? '+' : ''}${permanent.counters}`
        : '');
    const group = groups.get(label);
    if (group) group.push(permanent);
    else groups.set(label, [permanent]);
  }
  return [...groups]
    .map(([label, group]) => {
      const tappedCount = group.filter((permanent) => permanent.tapped).length;
      const count = group.length > 1 ? ` x${group.length}` : '';
      const tapped = !tappedCount
        ? ''
        : group.length > 1
          ? ` (${tappedCount} tapped)`
          : ' (tapped)';
      return label + count + tapped;
    })
    .join(', ');
}

/** "energy 4, poison 2": the kinds above 0, empty when there are none. */
export function describePlayerCounters(counters: PlayerCounters): string {
  return PLAYER_COUNTER_KINDS.filter((kind) => counters[kind])
    .map((kind) => `${kind} ${counters[kind]}`)
    .join(', ');
}

/** Mana symbols counted by kind, in the order they first appear: "UUBU" -> "U3 B1". Empty for no mana. */
export function describeMana(symbols: string): string {
  const counts = new Map<string, number>();
  for (const symbol of symbols)
    counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
  return [...counts].map(([symbol, count]) => `${symbol}${count}`).join(' ');
}

/** "paid with Island (U) x2, Island (UUU), Dimir Signet (UB)": alike sources grouped. Empty when nothing was
 *  tapped. */
export function describePaidWith(paidWith: ManaPaid[] | undefined): string {
  if (!paidWith?.length) return '';
  const counts = new Map<string, number>();
  for (const paid of paidWith) {
    const label = paid.made ? `${paid.card} (${paid.made})` : paid.card;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const sources = [...counts].map(([label, count]) =>
    count > 1 ? `${label} x${count}` : label,
  );
  return `paid with ${sources.join(', ')}`;
}

/** A log line's text with what paid for it: "cast Syr Konrad, the Grim — paid with Island (UUU), Swamp (B)". */
export function describeEventText(event: GameEvent): string {
  const paidWith = describePaidWith(event.paidWith);
  const text = event.text.trimEnd();
  return paidWith ? `${text} — ${paidWith}` : text;
}

/** A player's board as lines of text. */
export function describeBoard(board: PlayerBoard): string[] {
  const names = (cards: string[]) => (cards.length ? cards.join(', ') : '-');
  const life = board.life === null ? '' : `life ${board.life}, `;
  const counters = describePlayerCounters(board.playerCounters);
  const pool = board.pool ? `pool ${describeMana(board.pool)}, ` : '';
  return [
    `${life}${counters ? counters + ', ' : ''}${pool}library ${board.librarySize}, hand ${board.hand.length}`,
    `battlefield: ${describePermanents(board.battlefield) || '-'}`,
    `hand: ${names(board.hand)}`,
    `graveyard: ${names(board.graveyard)}`,
    ...(board.exile.length ? [`exile: ${names(board.exile)}`] : []),
    ...(board.commandZone.length
      ? [`command zone: ${names(board.commandZone)}`]
      : []),
    ...(board.playableExile?.length
      ? [
          `playable exile: ${board.playableExile.map((entry) => `${entry.card} (${entry.source})`).join(', ')}`,
        ]
      : []),
  ];
}
