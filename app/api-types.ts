/**
 * The shapes the server sends and the page reads: one type for every request and answer of the API (PLAN.md, "The API").
 * What the engine makes itself (reports, card prints) is in shared/ and passed on here.
 * Both sides import this file. It holds types only, so the page's bundle gets no engine code from it.
 *
 * A task that needs a shape that is not here adds it here first, in its own small change.
 */
import type {
  CardPrintRef,
  CardPrint,
  CardDataResult,
} from '../shared/card-types';
import type { GameLog } from '../shared/game-log-types';
import type { RunReport } from '../shared/report-types';
import type { GameIndexRow, RunInfo, Table } from '../shared/run-types';

export type { GameIndexRow, GameLog, RunInfo, Table };
export type {
  CardPrintRef,
  CardPrint,
  CardDataResult,
} from '../shared/card-types';
export type {
  RunReport,
  RegressReport,
  AnalyzeReport,
  AnalyzedTurn,
  KillCheckResult,
  AiReplay,
  RankReport,
  RankRow,
  HandsReport,
  HandsByLandsRow,
  HandFeatureRow,
  OpeningHandCard,
  KillTurnReport,
  KillTurnRow,
  DiagReport,
  PodReport,
  PodRankReport,
  PodRankRow,
  PodCardCounts,
  PodDeckReport,
  PodInteraction,
} from '../shared/report-types';

/** Every error answer (with a 4xx or 5xx status). */
export interface ErrorAnswer {
  error: string;
}

/** GET /api/health */
export interface HealthAnswer {
  status: 'ok';
}

// ================================================================ decks and decklists

/** A deck setting (decks/<name>/config.ts) and its default value. A run can change it (`--set`). */
export interface DeckSetting {
  name: string;
  defaultValue: number | boolean;
  /** What it means in this deck, in plain words (the form's tooltip). */
  description: string;
  /** True for the deck's own setting; false for an engine setting that means the same in every deck that has it. */
  isDeckOwn: boolean;
  /** False for a setting a pod replaces with its real players and own win rule (the pod form leaves it out). */
  appliesInPod: boolean;
}

/** One deck, as GET /api/decks lists it. */
export interface DeckSummary {
  name: string;
  /** The commanders of its default list. */
  commanders: string[];
  /** The default list file, relative to the deck folder (e.g. "decklist.txt"). */
  defaultList: string;
  /** Every list file of the deck, relative to the deck folder (e.g. "decklist.txt", "lists/proposed.txt"). */
  lists: string[];
  settings: DeckSetting[];
  /** What the two numbers of a game mean, in long words (Deck.metrics), e.g. "Win possible (any)". */
  resultNames: [string, string];
  /** Can a run of this deck use --diag (the deck has its own diag measures)? */
  hasDiag: boolean;
  /** Has the deck a regress check (`--regress`; a pod-only deck has none)? */
  hasRegress: boolean;
}

/** GET /api/decks */
export type DecksAnswer = DeckSummary[];

/** A card of a decklist. */
export interface DecklistCard {
  name: string;
  count: number;
  /** From data/cards.json; missing for a card without data. */
  typeLine?: string;
  manaCost?: string;
  manaValue?: number;
  /** The Scryfall id of the print shown: the deck's print when its lists name one, else the card data's. */
  scryfallId?: string;
  /** The print the deck's lists name for the card. */
  print?: CardPrintRef;
}

/** A section of a decklist, as it is headed in the file (e.g. "ramp", "removal"). */
export interface DecklistSection {
  name: string;
  cards: DecklistCard[];
}

/** GET /api/decks/<deck>/lists/<list> */
export interface DecklistAnswer {
  deck: string;
  /** The list file, relative to the deck folder. */
  list: string;
  commanders: DecklistCard[];
  /** The other cards, by section, in the order of the file. */
  sections: DecklistSection[];
  /** All cards, commanders included (a Commander deck has 100). */
  cardCount: number;
  /** Cards without card data (they cannot be played). */
  missing: string[];
  /** Cards with data but no rules of their own: played by their type. */
  generic: string[];
}

// ================================================================ runs

/** How much of the machine a run uses (`--eco`, `--super-eco`); the results are the same. */
export type PowerMode = 'regular' | 'eco' | 'super-eco';

/** POST /api/runs, a goldfish run: one deck, one or more lists (the first is the base the others are compared to). */
export interface GoldfishRunRequest {
  mode: 'goldfish';
  deck: string;
  /** List files, relative to the deck folder. */
  lists: string[];
  games: number;
  /** Turns to play (`--turns`); the deck's max_turn when left out. It counts as part of the defaults, as on the command line. */
  turns?: number;
  /** Settings that differ from the deck's defaults (`--set`). With one list, the report compares default and changed. */
  settings: Record<string, number | boolean>;
  /** The deck's own measures instead of the kill-turn table (`--diag`). */
  diag: boolean;
  powerMode: PowerMode;
}

/** POST /api/runs, a pod run: 3 to 6 decks play each other. */
export interface PodRunRequest {
  mode: 'pod';
  /** One per seat, in the order given; the same deck may appear twice. List relative to the deck folder. */
  decks: { deck: string; list: string }[];
  games: number;
  /** A game is a draw after this many rounds. */
  rounds: number;
  /** Deck settings for every deck (`--set`). */
  settings: Record<string, number | boolean>;
  /** Who attacks aim at: leader (default), spread, weakest, damage. */
  threat?: string;
  /** When a deck with a kill line goes for it without counter backup: any (default), protected, mixed, window. */
  policy?: string;
  /** Also rank the first seat's cards by its pod win rate (`--rank`). */
  rank?: boolean;
  powerMode: PowerMode;
}

/** A run of one deck with one list: what `--rank` and `--hands` play. */
interface OneListRunRequest {
  deck: string;
  /** List file, relative to the deck folder. */
  list: string;
  games: number;
  /** Turns to play (`--turns`); the deck's max_turn when left out. */
  turns?: number;
  /** Settings that differ from the deck's defaults (`--set`). */
  settings: Record<string, number | boolean>;
  powerMode: PowerMode;
}

/** POST /api/runs: which cards help most when seen early (`--rank`). */
export interface RankRunRequest extends OneListRunRequest {
  mode: 'rank';
}

/** POST /api/runs: how opening hands do (`--hands`); plays `games` sevens and `games` mulligans to six. */
export interface HandsRunRequest extends OneListRunRequest {
  mode: 'hands';
}

/** POST /api/runs: the deck's results against its baseline (`--regress check`): the games of each regress list, the
 *  log analyses and the kill-finder tests. Then POST /api/regress/record can save them as the new baseline. */
export interface RegressRunRequest {
  mode: 'regress';
  deck: string;
  powerMode: PowerMode;
}

/** POST /api/runs: each card replaced in turn by a basic land and compared with the list as it is (`--cut`). */
export interface CutRunRequest extends OneListRunRequest {
  mode: 'cut';
  /** Nonland cards of the list, each once. */
  cards: string[];
  /** The basic land that takes a cut card's place. */
  replacement: string;
}

export type RunRequest =
  | GoldfishRunRequest
  | PodRunRequest
  | RankRunRequest
  | HandsRunRequest
  | CutRunRequest
  | AnalyzeRunRequest
  | RegressRunRequest;

/** POST /api/runs (409 with an ErrorAnswer when a run is going). */
export interface StartRunAnswer {
  runId: string;
}

export type RunStatus = 'running' | 'done' | 'stopped' | 'failed';

/** GET /api/runs/current: the run in progress, or the last one (null before the first run). */
export interface RunState {
  runId: string;
  request: RunRequest;
  status: RunStatus;
  gamesPlayed: number;
  /** All the games of the run (a run of three lists plays three times `games`). */
  gamesTotal: number;
  secondsSoFar: number;
  /** When done. */
  report?: RunReport;
  /** The session-logs folders the run wrote, one per list or one for a pod (see GET /api/logs). */
  runFolders: string[];
  /** When failed: what went wrong. */
  error?: string;
}

export type CurrentRunAnswer = RunState | null;

// ================================================================ reports

/** POST /api/regress/record: save the results of the deck's last regress check as its new baseline. */
export interface RecordBaselineRequest {
  deck: string;
}

export interface RecordBaselineAnswer {
  /** The baseline file written, relative to the project folder. */
  baselineFile: string;
}

/** An `--analyze` run: a real log checked for missed kills (the analyzer plays it in a worker). */
export interface AnalyzeRunRequest {
  mode: 'analyze';
  deck: string;
  /** A file of the deck's logs/ folder. */
  logFile: string;
  /** The list the game was played with, relative to the deck folder. */
  list: string;
  /** How many times the AI replays the log's draws. */
  aiRuns: number;
  powerMode: PowerMode;
}

/** GET /api/pod-rank/runs?deck=: the pod runs in session-logs/ that ranked this deck's cards, newest first. */
export interface PodRankRunSummary {
  runFolder: string;
  lists: string[];
  gameCount: number;
}

// ================================================================ game logs

/** A run folder of this session in session-logs/. */
export interface LoggedRunSummary {
  info: RunInfo;
  /** How many games carry each tag. */
  tagCounts: Record<string, number>;
}

/** GET /api/logs */
export type LogsAnswer = LoggedRunSummary[];

/** An index row with its result in words ("win T6", "samfrodo wins in round 8 (last standing)"). */
export interface GameListRow extends GameIndexRow {
  result: string;
}

/** GET /api/logs/<run>/games?tag=&winner=&from=&count= */
export interface GamesAnswer {
  /** How many games match the filter (the page shows `count` of them from `from`). */
  total: number;
  rows: GameListRow[];
}

/** GET /api/logs/<run>/report: what the run printed, saved with its games (null when it has none). */
export type RunReportAnswer = RunReport | null;

/** GET /api/logs/<run>/games/<seed> and GET /api/decks/<deck>/logs/<file> */
export type GameAnswer = GameLog;

/** GET /api/decks/<deck>/logs: the file names in the deck's logs/ folder. */
export type RealLogsAnswer = string[];

/** What the card data says about a card: enough to sort a board (lands apart) and to show a card without its image. */
export interface CardFacts {
  typeLine: string;
  manaCost: string;
}

/** POST /api/cards/facts: the cards to describe (the game viewer asks for every card of a game at once). */
export interface CardFactsRequest {
  names: string[];
}

/** POST /api/cards/facts: the facts of each name that has card data; tokens and unknown names are left out. */
export type CardFactsAnswer = Record<string, CardFacts>;

/** GET /api/card-data: the Scryfall data the cards come from, and the last update or refresh of this server.
 *  POST /api/card-data/update downloads the bulk data (then says which cards differ, nothing is written);
 *  POST /api/card-data/refresh writes data/cards.json from it. Both answer the state at once and go on in the
 *  background. */
export interface CardDataState {
  /** null before the first download. */
  bulk: {
    downloadedOn: string;
    cardCount: number;
    latestReleasedSet: ScryfallSet;
    /** The newest set in the data; it differs from latestReleasedSet while a set is still being spoiled. */
    latestSet: ScryfallSet;
  } | null;
  busyWith: 'update' | 'refresh' | null;
  /** What the last update or refresh found (this server's, while it runs). */
  lastResult?: CardDataResult;
  /** The last update or refresh failed (the network, Scryfall). */
  error?: string;
}

export interface ScryfallSet {
  name: string;
  code: string;
  releasedAt: string;
}

/** GET /api/cards/images/update (the state) and POST /api/cards/images/update (starts it, answers the state). */
export interface ImageUpdateState {
  isRunning: boolean;
  /** Images saved or failed so far in the current (or last) update; 0 of 0 before the first one. */
  imagesDone: number;
  imagesTotal: number;
  /** Cards whose image could not be fetched in the last update. */
  failedCards: string[];
}

// ================================================================ editing lists

/** GET /api/decks/<deck>/list-text/<list>: the file as it is, for the editor. */
export interface ListTextAnswer {
  deck: string;
  list: string;
  text: string;
  /** decklist.txt (the built deck) and lists/proposed.txt (the approved swaps) are saved only after a confirm. */
  needsConfirm: boolean;
}

/** POST /api/decks/<deck>/list-check: the text read as a list and compared with the list the edit started from. Saves nothing. */
export interface ListCheckRequest {
  text: string;
  baseList: string;
}

export interface ListCheckAnswer {
  decklist: DecklistAnswer;
  /** In the base list but not in the text, one entry per card ("2x Island" for two copies). */
  cardsOut: string[];
  cardsIn: string[];
  /** The cards both share are in another order: the hands dealt differ beyond the swapped cards. */
  isOrderChanged: boolean;
}

/** POST /api/decks/<deck>/list-save: answers the saved list's DecklistAnswer (409 when a flag it needs is missing). */
export interface SaveListRequest {
  /** "lists/<name>.txt" (letters, digits, - and _) for a new list, or an existing list. */
  list: string;
  text: string;
  /** Needed for any list that exists already. */
  replaceExisting: boolean;
  /** Also needed for decklist.txt and lists/proposed.txt. */
  confirmedProtected: boolean;
}

// ================================================================ a card's print

/** GET /api/cards/prints?name=: every print of the card, newest first (503 with an ErrorAnswer when Scryfall can't be reached). */
export type CardPrintsAnswer = CardPrint[];

/** POST /api/decks/<deck>/prints: sets a card's print in every list of the deck; answers the deck's prints. */
export interface SetPrintRequest {
  card: string;
  /** Null: back to the default print. */
  print: CardPrintRef | null;
  /** Needed when decklist.txt or lists/proposed.txt name the card. */
  confirmedProtected: boolean;
}

/** GET /api/decks/<deck>/prints: card name -> the Scryfall id of the deck's print (only cards with a chosen print). */
export type DeckPrintsAnswer = Record<string, string>;
