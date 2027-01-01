/**
 * The reports a run ends with, as plain types: the engine builds them, the command line prints them, the app shows them.
 * No Node code and no engine code here.
 */
import type { Table } from './run-types';

export type RunReport =
  | KillTurnReport
  | DiagReport
  | PodReport
  | RankReport
  | HandsReport
  | AnalyzeReport
  | RegressReport;

/** A `--regress check`: what differs from the deck's baseline (regress_baseline/<deck>.json). */
export interface RegressReport {
  kind: 'regress';
  deck: string;
  seedCount: number;
  /** False when the deck has no baseline yet: nothing was compared. */
  hasBaseline: boolean;
  /** Each list of the baseline: the seeds whose first kill turns differ. */
  lists: { list: string; seedCount: number; differingSeeds: number[] }[];
  /** Each real game log of the baseline: is the analyzer's output the same? */
  logs: { file: string; isSame: boolean }[];
  areTestsSame: boolean;
  /** Seeds of the deck's own list where a kill line found was not played for real. */
  killMissSeeds: number[];
  /** Everything the same and no kill misses. */
  isIdentical: boolean;
}

/** An `--analyze` of a real log: the kill finder at every turn, then the AI playing the same draws. */
export interface AnalyzeReport {
  kind: 'analyze';
  deck: string;
  logFile: string;
  list: string;
  lastTurn: number;
  firstKillTurn: number | null;
  /** In the log but not in the list (the opponents' cards among them). */
  cardsNotInList: string[];
  turns: AnalyzedTurn[];
  /** Null when the log drew cards that are not in the list (then drawnNotInList names them). */
  aiReplay: AiReplay | null;
  drawnNotInList: string[];
}

export interface AnalyzedTurn {
  turn: number;
  onlyDraws: boolean;
  /** The start-of-turn and end-of-turn checks, and the mid-turn ones that found a kill or had a note. */
  checks: KillCheckResult[];
  /** What the command line prints for the turn after its "=== Turn" line (printAnalyzeReport prints these). */
  lines: string[];
}

export interface KillCheckResult {
  when: 'start' | 'mid' | 'end';
  /** The log event the check stands at, an index into parseLog's events: the viewer's ?line= is this + 1. */
  eventIndex: number;
  /** Mid-turn: "<card> <action>" of the event the check came after. */
  afterEvent?: string;
  /** 0 = no kill, 1 = a kill, 2 = a kill with counterspell backup. */
  killLevel: 0 | 1 | 2;
  note: string;
  killLine: string[];
  /** Hand, permanents, lands and graveyard, as the command line prints them. */
  board: string[];
  /** Mid-turn kills: the estimate of floating mana. */
  floatingMana?: string;
}

export interface AiReplay {
  runs: number;
  drawnCards: number;
  killByTurnPercent: { turn: number; percent: number }[];
  shownKillTurn: number | null;
  shownGameLines: string[];
}

/** A `--rank` run: how much sooner the deck wins when it has seen a card by turn 4 (correlation, not proof). */
export interface RankReport {
  kind: 'rank';
  /** The games that reached turn 4 (a few less than asked for can be). */
  gameCount: number;
  maxTurn: number;
  /** The "win by turn" the ranking counts (Deck.rankTurn, default 7). */
  rankTurn: number;
  /** Best first. */
  rows: RankRow[];
  /** The deck's protected cards (Deck.rankProtect): interaction does nothing against goldfish opponents. */
  notJudged: RankRow[];
  notJudgedSections: string[];
}

export interface RankRow {
  card: string;
  /** How many turns sooner the average game wins when the card was seen by turn 4. */
  turnsSooner: number;
  /** How many more points of games win by `rankTurn`. */
  winByRankTurnPointsMore: number;
  /** Share of games in which the card was seen by turn 4. */
  seenPercent: number;
}

/** A `--hands` run: how opening hands do. A value is null when no hand had it. */
export interface HandsReport {
  kind: 'hands';
  /** Raw opening sevens played. */
  gameCount: number;
  /** A game without a win counts as this turn. */
  noWinTurn: number;
  winByTurn: number;
  /** 0 to 7 lands in the seven, then the keep rule's "2-5". */
  byLandCount: HandsByLandsRow[];
  mulliganToSix: { averageTurn: number | null; winByPercent: number | null };
  allSevensAverageTurn: number | null;
  /** Among hands with 2-5 lands: the generic questions, then the deck's. */
  features: HandFeatureRow[];
  /** Nonland cards of kept hands with enough hands to say something, most helpful first. */
  cardsInOpeningHand: OpeningHandCard[];
}

export interface HandsByLandsRow {
  lands: string;
  sharePercent: number;
  averageTurn: number | null;
  winByPercent: number | null;
}

export interface HandFeatureRow {
  label: string;
  sharePercent: number | null;
  averageTurnWith: number | null;
  averageTurnWithout: number | null;
  /** Turns sooner with the feature than without it. */
  gain: number | null;
}

export interface OpeningHandCard {
  card: string;
  handCount: number;
  turnsSooner: number;
}

/** A goldfish run: the kill-turn table of each list (what `printSingle` and `printCompare` print). */
export interface KillTurnReport {
  kind: 'kill-turns';
  gameCount: number;
  /** Games are played to this turn. */
  maxTurn: number;
  opponents: number;
  opponentLife: number;
  /** What the two numbers of a game mean: [long name, short column name] for each (Deck.metrics). */
  resultNames: [[string, string], [string, string]];
  /** The turns a comparison shows (Deck.compareTurns, default 6, 7 and the last turn). */
  compareTurns: number[];
  /** About this many percentage points of a difference between lists is noise. */
  noisePoints: number;
  /** The first row is the base; the page shows the others as a difference to it. */
  rows: KillTurnRow[];
  /** Only a cut test (`--cut`): the land each cut card was replaced with. Its rows after the first are "cut <card>". */
  cutReplacement?: string;
}

export interface KillTurnRow {
  /** The list file name, or "default" / the changed settings when one list is run with changed settings. */
  label: string;
  table: Table;
  /** Set by the server, which knows the run folders; the engine's report leaves it out. */
  runFolder?: string;
}

/** A goldfish run with --diag: the deck's own measures for each list (what `printDiag` prints). */
export interface DiagReport {
  kind: 'diag';
  gameCount: number;
  measures: { label: string; unit: '%' | 'turn' | 'n' }[];
  /** The first row is the base. values[i] belongs to measures[i]. */
  rows: { label: string; values: number[]; runFolder?: string }[];
}

/** A pod run (what `printPod` prints). */
export interface PodReport {
  kind: 'pod';
  gameCount: number;
  playerCount: number;
  roundsCap: number;
  /** The win share each deck would get in an even pod (100 / players). */
  evenSharePercent: number;
  /** About this many points of a win rate is noise. */
  noisePoints: number;
  /** One per seat of the request, in its order. */
  decks: PodDeckReport[];
  /** The rounds of the "won by the end of round" table. */
  roundsShown: number[];
  noWinnerPercent: number;
  /** The average length of the games that had a winner (null when none had). */
  averageGameLength: number | null;
  /** Did any game have a win attempt, removal or counterspell? If not, the page leaves the interaction table out. */
  hadInteraction: boolean;
  /** A run with `rank`: the first seat's cards. */
  rank?: PodRankReport;
  /** Set by the server, like the run folder of the other reports. */
  runFolder?: string;
}

/** The pod's `--rank`: how much the first seat's pod win rate changes when it had seen a card by the end of its
 *  fourth turn (correlation, not proof). GET /api/pod-rank?runs=a,b gives several runs' counts added up. */
export interface PodRankReport {
  deck: string;
  /** The first seat's list (several when merged runs played different lists). */
  lists: string[];
  gameCount: number;
  /** The cards seen and not seen in enough games to judge, best first. */
  rows: PodRankRow[];
  /** The counts behind the rows, kept so that runs can be merged. */
  counts: PodCardCounts[];
  /** The run folders added up (only a merged report). */
  mergedRuns?: string[];
}

export interface PodRankRow {
  card: string;
  /** The first seat's win rate with the card seen, minus without, in points. */
  betterPoints: number;
  winWithPercent: number;
  winWithoutPercent: number;
  seenPercent: number;
  /** Merged runs of several lists: the card is in only one of them. */
  isInOneListOnly: boolean;
}

/** Games with and without a card seen by turn 4, and the first seat's wins in each. */
export interface PodCardCounts {
  card: string;
  seenGames: number;
  seenWins: number;
  unseenGames: number;
  unseenWins: number;
  /** In how many of the merged lists the card is (1 for a single run). */
  lists: number;
}

export interface PodDeckReport {
  /** The deck name, with "#2" when the same deck plays twice. */
  label: string;
  deck: string;
  list: string;
  winPercent: number;
  /** The turns of its wins: the average, and the 10% and 90% points (null when it never won). */
  averageWinTurn: number | null;
  winTurn10Percent: number | null;
  winTurn90Percent: number | null;
  /** Of its wins: its own win with others alive, and last one standing (null when it never won). */
  declaredPercent: number | null;
  standingPercent: number | null;
  /** Share of all games in which it was the first one out. */
  outFirstPercent: number;
  /** Its win rate in each seat (0 = first to play); null for a seat it never had. */
  winPercentBySeat: (number | null)[];
  /** wonByRound[i] = share of all games it won by the end of roundsShown[i]. */
  wonByRoundPercent: number[];
  interaction: PodInteraction;
  /** How it went out (life, commander, poison, decked, its own doing): share of all games, only reasons that happened. */
  wentOutPercent: Record<string, number>;
}

/** Averages per game, except stoppedPercent. */
export interface PodInteraction {
  winAttempts: number;
  /** Share of its win attempts that were stopped (null when it made none). */
  stoppedPercent: number | null;
  turnsWaited: number;
  spellsCountered: number;
  removalTaken: number;
  shielded: number;
  answersUsed: number;
  removalCast: number;
}
