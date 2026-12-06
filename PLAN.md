# Plan: step 12, what is left: the app's missing commands (U4)

Cleaned up 2026-12-03. U1, U1b, U1c, U2 and U3 are done; their full write-ups, with every before / after number, are in git: `PLAN.md` at commit `cc29da9` (U1c, U2, U3), `6e06a7b` (U1b step 5), `f249fb6` (U1 and U1b steps 1 to 4), and each commit message. The results per deck are in the decks' `PLAN.md`. What they left in the code: every card rule is one object in `engine/card-rules/` (`ENGINE.md` "Card rules"); a half of a card not modelled yet is a `// CHECK WHEN ANOTHER DECK PLAYS IT:` comment, fixed when a deck that needs it comes along (`/add-deck` checks them card by card).

The friends' decks (Helga, Ardyn, Teval, Thantis, DnD, Azula) are **pod-only**: no goldfish tuning, no swap tests, no card rounds for them unless the owner asks (Pontus, 2026-11-15).

## Waiting on Pontus

- Whether to adopt `decks/gale/lists/speed.txt` (step 10).
- The answer from Codie's creator on how often he wins by turn 5 (step 11, T3).
- Left open, model them only if Pontus asks:
  - Kiri-Onna's enter bounce (Aesi; in a goldfish game it would bounce one of Aesi's own creatures).
  - Codie's last cards: Bring to Light, Narset's Reversal, Spelltwine, Scapeshift, Vesuva, Mistrise Village's ability (`decks/codie/PLAN.md`).
  - Siren Stormtamer doesn't counter Vindictive Lich or the dungeon's Trap! (`CHECK` comments).
  - Where the analyzer and the viewer read a real log's line differently (U2's table, in git at `cc29da9`): kept as they are; making them agree would be a task of its own.

## Order

| # | Task | What | Model | Status |
|---|---|---|---|---|
| 4 | [U4](#u4-the-app-the-commands-it-is-missing-editing-lists-a-cards-print) | The app: missing commands, editing lists, a card's print | Opus 5.5 design, Sonnet 5.5 build | Design approved 2026-12-06; B1 to B4 done, next B5 |

## How to read this plan

Each task names a model. Give it to that model or a stronger one.

| Model | Tier | What it gets |
|---|---|---|
| Claude Haiku 5.5 | S (small) | Mechanical work with exact steps. No design choices. A command says if it worked. |
| Claude Sonnet 5.5 | M (medium) | A feature or fix with a clear goal, in patterns the code already has. Small choices only. |
| Claude Opus 5.5, or Fable 5.2 | L (large) | Design, work across many files where judgement is needed, or writing that other models will follow. |
| **P** | Pontus | A decision or input. Tasks marked "after P" wait for it. |

Rules for every task:

- Read `CLAUDE.md` first (rule 0 names, KISS). For the engine also `ENGINE.md` (its "Card rules" section lists the hooks, choices and dispatchers), for the page also `app/web/CLAUDE.md`.
- One task is one commit, straight on `main` (a big task may be a few commits, each one passing). `npm run format`, then `npm run verify` must end with VERIFY OK (`verify --quick` while working).
- Ask Pontus eco or full power before any task that runs simulations (`verify` with regress checks counts).
- Before changing pod code, save a fixed-seed pod run (`npm run pod -- gale meren samfrodo aesi edgar -n 200 --no-log`) and compare it afterwards; `--regress check` does not cover pod mode. `verify` also compares that run with `regress_baseline/pod.txt`; re-record it (`node scripts/verify.mjs --eco --record-pod`) only for a change Pontus accepted.
- A move of code must leave every deck IDENTICAL (goldfish and the pod run). A new or fixed card rule changes the results of the decks that play the card: report before / after (goldfish 4,000 games where a deck has regress, pods of 400 games otherwise; the pod noise is about 5 points) and ask before re-recording a baseline.
- A task that finds its steps do not fit the code stops and says so. It does not improvise a bigger change.
- When a task is done, set its status in the table above and add one short line under it: what was built and what the next task must know. Long write-ups go in the commit message. When a whole task is done, take it out of this file (it stays in git) and keep only what is still open.

---

## U4. The app: the commands it is missing, editing lists, a card's print


Opus 5.5 design (below, written 2026-12-05), then Sonnet 5.5 builds it in five commits (B1 to B5). Roadmap step 4 lists what is still only on the command line: `--rank`, `--cut`, `--hands`, `--analyze`, editing lists, and picking the print of a card for its image.

**Status: approved by Pontus on 2026-12-06** (his answers are at the end and are worked into the design). B1 to B4 done 2026-12-06; next B5.

### Where each one goes

| What | Page | How it looks |
|---|---|---|
| `--rank`, `--cut`, `--hands` | Simulate | A "What to run" toggle above the form: **Kill turns** (today's form, the only one with `--diag` and several lists), **Rank cards**, **Cut test**, **Opening hands**. The last three take one list. Settings and turns stay. The mode is in the URL (`?mode=rank`), like the deck and lists. |
| `--cut`'s cards | Simulate, Cut test | Cards are picked from the chosen list's nonland cards (chips with autocomplete, no free text, no suggestions, nothing pre-filled from the rank table: cuts wait for Pontus). The replacement is a select of the list's basic lands, defaulting to the one with the most copies (the command line's default, Island, is wrong for decks without blue). |
| `--analyze` | Games, real logs | Each real log row gets an **Analyze** button that opens `games/real/:deck/:file/analysis`: a list picker (default the deck's default list, kept in `?list=`), AI runs (default 200), Start. The result: one summary line (log ends turn N, first kill found turn M), a warning for cards in the log that are not in the list, the turns as rows (turns with a kill are open and marked), each check with **Open in viewer** (`games/real/:deck/:file?line=<eventIndex + 1>`), the AI replay's "kill by turn" table, and the one shown AI replay as text in a fold. |
| Editing lists | Decks, the deck page | **Edit** and **New list from this** next to "Simulate this list" open `decks/:deck/edit?list=`: a plain text area holding the file as it is, a check panel beside it (below on a phone), and Save. |
| A card's print | Decks, the deck page | Clicking a card opens a side panel (full width on a phone) with the card's prints as small images, the chosen one marked. Picking one sets it for the whole deck: every list of the deck that names the card gets it (see Prints). |

Stays on the command line (roadmap step 4's "Left for later" says so when U4 is done): the pod's `--rank` (`--rank-save`, `--rank-merge`), `--regress`, `--trace` and the card data commands.

### First, in the engine: every command builds a report, the command line prints it

Today `rank`, `cuts`, `printHands` and the analyzer print as they go, and `rank`/`cuts` call `simulate` without the `RunControl` the server needs for progress and stop. Each B task starts by splitting its command like `buildKillTurnReport` / `printCompare` already are: a builder returns the report (types in `app/api-types.ts`, as `KillTurnReport` is), the command line prints it, and the server calls `simulate` itself with its `RunControl`:

- `engine/tools/ranking.ts`: `buildRankReport(deck, decklist, games, config)` and `printRankReport`; `writeCutVariants(deck, listFile, cards, replacement) → files` (the cut's report is the `KillTurnReport` `cuts` already builds).
- `engine/tools/report.ts`: `buildHandsReport(deck, handsOfSeven, handsOfSix, config)` and `printHandsReport`.
- `engine/tools/analyze.ts`: `analyzeRealLog(deck, logFile, listFile, aiRuns, budget, onProgress) → AnalyzeReport` and `printAnalyzeReport`.
- The split must change no printed character. `--regress check` does not cover these commands, so before each split save the output, and diff it afterwards: `gale --rank -n 2000`, `aesi --hands -n 2000`, `gale --cut "Consider" "Dispel" -n 1000`, and `--analyze` of every real log of every deck. All IDENTICAL.
- `mean` and `percentWinningBy` give NaN on no games, and JSON turns NaN into `null`: those fields are `number | null`, and the print functions write `-` for null as today.
- The analyzer's per-turn loop loses an event's place in the log. Its checks carry `eventIndex`, the index into `parseLog`'s events. The viewer reads a real log through the same `parseLog`, one event per line (`readArchidektLog`), so the index is the viewer's line minus 1. Where the viewer's board differs from the analyzer's (U2's table), the link still goes there; that difference is not fixed here.

### Runs

- Rank, cut, hands and analyze are runs: one at a time, with progress and Stop, through `POST /api/runs`, like goldfish and pod. `gamesTotal`: rank `games`; hands `2 × games` (sevens, then a mulligan to six); cut `games × (1 + cards)`; analyze `turns of the log + aiRuns` (progress counts checked turns, then replays).
- The analyzer is synchronous and takes up to about 27 s (Sam & Frodo's longest log; Mike 19 s; others under 1 s, measured 2026-12-05). It must not run on the server's thread: it runs in one worker thread (the runner's worker pattern), and Stop ends that worker.
- These runs log no games (as on the command line; logging would slow the run), but they keep their report: when the run is done the server makes a run folder with `createRunFolder` and writes only `run.json` and the report (`writeRunReport`). That is one small file at the end, and adds no time to the run. The Games page lists it with no games and shows its report with the same result components as Simulate. Pontus wants this only if it is easy: if the folder code or the Games page needs more than small changes for a run without games, the task leaves the report out, says so, and adds it to "Left for later".
- Cut writes its variant lists to `lists/cuts/` as today. The deck page does not list that folder.

### The API (`app/api-types.ts`)

The minimum shapes. A build task may add a field where printing the report needs it (to keep the command line IDENTICAL), and says so in its commit message.

```ts
// ---------------------------------------------------------------- runs
interface OneListRun {
  deck: string;
  list: string; // relative to the deck folder
  games: number;
  turns?: number;
  settings: Record<string, number | boolean>;
  powerSave: boolean;
}
export interface RankRunRequest extends OneListRun { mode: 'rank' }
export interface HandsRunRequest extends OneListRun { mode: 'hands' }
export interface CutRunRequest extends OneListRun {
  mode: 'cut';
  cards: string[]; // each must be in the list
  replacement: string; // a basic land
}
export interface AnalyzeRunRequest {
  mode: 'analyze';
  deck: string;
  logFile: string; // a file of the deck's logs/ folder
  list: string;
  aiRuns: number;
  powerSave: boolean;
}
export type RunRequest =
  | GoldfishRunRequest | PodRunRequest
  | RankRunRequest | HandsRunRequest | CutRunRequest | AnalyzeRunRequest;
// a cut run answers a KillTurnReport (the base list first, then "cut <card>" rows)
export type RunReport = KillTurnReport | DiagReport | PodReport | RankReport | HandsReport | AnalyzeReport;

// ---------------------------------------------------------------- --rank
export interface RankReport {
  kind: 'rank';
  gameCount: number;
  maxTurn: number;
  rankTurn: number; // Deck.rankTurn, default 7
  rows: RankRow[]; // best first, as printed
  notJudged: RankRow[]; // the deck's protected cards (Deck.rankProtect)
  notJudgedSections: string[];
}
export interface RankRow {
  card: string;
  turnsSooner: number; // when seen by turn 4
  winByRankTurnPointsMore: number;
  seenPercent: number;
}

// ---------------------------------------------------------------- --hands
export interface HandsReport {
  kind: 'hands';
  gameCount: number;
  noWinTurn: number; // a game without a win counts as this turn
  winByTurn: number;
  byLandCount: HandsByLandsRow[]; // 0 to 7 lands, then the keep rule's 2 to 5
  mulliganToSix: { averageTurn: number | null; winByPercent: number | null };
  allSevensAverageTurn: number | null;
  features: HandFeatureRow[]; // the generic ones, then the deck's
  cardsInOpeningHand: { card: string; handCount: number; turnsSooner: number }[]; // best first, all of them (the page shows the top 14 and bottom 8, as printed)
}
export interface HandsByLandsRow {
  lands: string; // "3" or "2-5"
  sharePercent: number;
  averageTurn: number | null;
  winByPercent: number | null;
}
export interface HandFeatureRow {
  label: string;
  sharePercent: number;
  averageTurnWith: number | null;
  averageTurnWithout: number | null;
  gain: number | null;
}

// ---------------------------------------------------------------- --analyze
export interface AnalyzeReport {
  kind: 'analyze';
  deck: string;
  logFile: string;
  list: string;
  lastTurn: number;
  firstKillTurn: number | null;
  cardsNotInList: string[]; // in the log but not in the list (could be the opponents')
  turns: AnalyzedTurn[];
  /** null when the log drew cards that are not in the list (then drawnNotInList names them). */
  aiReplay: AiReplay | null;
  drawnNotInList: string[];
}
export interface AnalyzedTurn {
  turn: number;
  onlyDraws: boolean;
  checks: KillCheckResult[];
}
export interface KillCheckResult {
  when: 'start' | 'mid' | 'end';
  eventIndex: number; // parseLog's index: the viewer's ?line= is eventIndex + 1
  afterEvent?: string; // mid-turn: "<card> <action>"
  killLevel: 0 | 1 | 2; // 2 = with counterspell backup
  note: string;
  killLine: string[];
  board: string[]; // the board as the command line prints it
}
export interface AiReplay {
  runs: number;
  killByTurnPercent: { turn: number; percent: number }[]; // turns 4 to 10
  shownKillTurn: number | null;
  shownGameLines: string[];
}

// ---------------------------------------------------------------- editing lists
/** GET /api/decks/<deck>/list-text/<list> */
export interface ListTextAnswer {
  deck: string;
  list: string;
  text: string; // the file as it is
  needsConfirm: boolean; // decklist.txt or lists/proposed.txt
}
/** POST /api/decks/<deck>/list-check: the text as a list, compared with the list the edit started from. Saves nothing. */
export interface ListCheckRequest {
  text: string;
  baseList: string;
}
export interface ListCheckAnswer {
  decklist: DecklistAnswer; // count (100?), missing, generic, sections
  cardsOut: string[]; // in the base list, not in the text (by copies)
  cardsIn: string[];
  /** The cards both share are in another order: the hands dealt differ beyond the swapped cards. */
  isOrderChanged: boolean;
}
/** POST /api/decks/<deck>/list-save: answers the saved list's DecklistAnswer. */
export interface SaveListRequest {
  list: string; // "lists/<name>.txt", or an existing list
  text: string;
  replaceExisting: boolean; // needed for any list that exists
  confirmedProtected: boolean; // also needed for decklist.txt and lists/proposed.txt
}

// ---------------------------------------------------------------- a card's print
/** A print as a decklist line names it, in Archidekt's form: "1x Sisay, Weatherlight Captain (sld) 2778". */
export interface CardPrintRef {
  set: string; // lower case
  collectorNumber: string;
}
export interface CardPrint extends CardPrintRef {
  scryfallId: string;
  setName: string;
  releasedAt: string;
}
/** GET /api/cards/prints?name=: every print, newest first (503 with an ErrorAnswer when Scryfall can't be reached). */
export type CardPrintsAnswer = CardPrint[];
/** POST /api/decks/<deck>/prints: sets a card's print in every list of the deck; answers the deck's prints. */
export interface SetPrintRequest {
  card: string;
  print: CardPrintRef | null; // null: back to the default print
  confirmedProtected: boolean; // needed when decklist.txt or lists/proposed.txt name the card
}
/** GET /api/decks/<deck>/prints: card name → the Scryfall id of the deck's print (only cards with a chosen print). */
export type DeckPrintsAnswer = Record<string, string>;
// DecklistCard gains `print?: CardPrintRef`; its scryfallId is then that print's.
```

### Rules per feature

- **Editing lists.** The file is text and stays text: the page never sorts, regroups or rewrites lines; the server saves the text as sent (with one newline at the end). `DecklistAnswer` groups cards, so it can't be the editor's model. A new list is `lists/<name>.txt` (letters, digits, `-`, `_`), a new path check, since `resolveListFile` requires the file to exist. Saving refuses with a 409 and a message when a needed flag is missing. The page then asks in a Material dialog (never the browser's `confirm`), naming the file and what it is ("decklist.txt is the built deck"; "lists/proposed.txt holds the approved swaps"), and sends again with the flag. `lists/cuts/` cannot be saved to. After saving, `addMissingCards([file])` adds new cards from the bulk data, as a run does. The check panel shows the count (red unless 100), the cards out and in, missing and generic cards, and a warning when `isOrderChanged`. That needs `loadDecklist` split into `parseDecklistText(text)` and the file read (IDENTICAL).
- **One line parser.** `parseDecklistLine(line) → { count, name, print? } | null` in `engine/cards/`, used by `loadDecklist` and `cutVariant`, the only two readers of a decklist line today (checked 2026-12-05: every `readFileSync` in `engine`, `cli`, `app/server`, `shared`, `scripts`, `decks`). `cutVariant` changes only the count of a line it lowers and keeps the rest (the print). `cutVariant` has its own regex now (it does not split `A // B`), so it then reads double-faced cards right too. No list has a print today, so every deck stays IDENTICAL.
- **Prints.**
  - Scryfall's search: `q=!"<name>"`, `unique=prints`, `order=released`, following `has_more`, with the User-Agent `card-images.ts` sends.
  - It is cached in `data/scryfall/prints.json` (name → prints; not in git). The cache is filled when the panel opens a card, and when a list names a print it has not seen.
  - The id of a named print comes from that cache. Offline, the default print shows.
  - **One print per card per deck** (Pontus: every list of a deck shares its prints). The deck's prints are read from its lists: `decklist.txt` first, then `lists/proposed.txt`, then the other lists by name; the first print named for a card wins. `lists/cuts/` is left out.
  - Setting a print writes the suffix on every line that names the card, in every list of the deck except `lists/cuts/`. Nothing else in a line or a file changes. One confirm dialog covers the whole write when `decklist.txt` or `lists/proposed.txt` is among the files (Pontus said yes to prints in `decklist.txt` behind the confirm).
  - The image route already takes `?print=<scryfall id>`.
  - A file that names two prints for one card (Archidekt can split basics that way): the first one counts, as above.
  - A saved game's replay compares its list file's hash (`hashOfFile`, `game-log-replay.ts`): a print change makes older logs of that list say the list changed. Results do not change.
  - The game viewer shows each player's deck prints, from `GET /api/decks/<deck>/prints` for each player's `deckName` (a real log: the deck in its URL). Game logs do not record prints.

### Build order (Sonnet 5.5, one commit each)

Each: `npm run format`, server tests (`npm run app -- --test`), page tests (`ng test`), `ng build`, checked at 390 px (no page scrolls sideways), and `npm run verify` ending VERIFY OK. Every B task touches `engine/` (B4 splits `loadDecklist`), so verify runs every deck: ask Pontus eco or full power. Keep page logic in plain functions with specs (`rank-tables.ts`, `hands-tables.ts`, `analysis-rows.ts`), each result in its own component next to `goldfish-result.ts`; `simulate.ts` (298 lines) must not grow past about 400.

| # | What | Status |
|---|---|---|
| B1 | `--hands` and `--rank`: the engine split (output IDENTICAL), the two run modes, the Simulate toggle, both result tables | done |
| B2 | `--cut`: `writeCutVariants`, the run mode, the card picker and replacement, the compare tables with "Each card replaced by 1 <land>" | done |
| B3 | `--analyze`: the split with `eventIndex`, the worker, the run mode, the analysis page, viewer links | done |
| B4 | Editing lists: the parser split, text / check / save routes, the edit page and its dialogs | done |
| B5 | Prints: `parseDecklistLine` with prints, the prints route and cache, the panel, setting a print in every list of the deck (with B4's confirm), the deck's prints in the viewer | after B4 |

B1, for the next tasks: `buildRankReport` / `buildHandsReport` with their printers; the server's one-list runs are in `runs.ts` ("rank and hands", `createReportRunFolder` keeps a report without games: `mode` stays `goldfish`, the Games page picks the view by `report.kind`); the page's `mode` is in the form model and the URL; `ResultColumn` has the units `gain`, `points` and `count`. At 390 px the three-button mode toggle already takes about 325 of 358 px, so below 600 px it is a 2 by 2 grid.

B2, for the next tasks: a cut run answers a `KillTurnReport` with `cutReplacement` set (that field is how the page tells it from a goldfish run); `writeCutVariants` (`tools/ranking.ts`) writes `lists/cuts/`; the picker is `cut-picker.ts`; `simulate.ts` is at 394 lines of the 400, so B3 must not add to it (its page is its own).

B3, for the next tasks: `analyzeRealLog` / `printAnalyzeReport` (`engine/tools/analyze.ts`); `AnalyzedTurn.lines` is the command line's own text per turn (kept so the print stays IDENTICAL), `checks` is what the page shows (start, end and the mid-turn checks that found a kill or had a note); a start check's `eventIndex` is the first event that is not a draw or untap. The worker is `engine/run/analyze-worker.ts` (`sim.ts` routes `analyze` jobs). The page is `pages/analysis/`; Simulate does not show analyze runs. The analyzer output of all 14 real logs was IDENTICAL before and after.

B4, for the next tasks: `parseDecklistText` (`engine/cards/cards.ts`, `loadDecklist` reads the file and calls it); `app/server/list-edit-routes.ts` has the three calls and `describeDecklist` (`decks-routes.ts`) builds a `DecklistAnswer` from any parsed list; the page is `pages/deck-edit/` (text area, check panel, `ConfirmSave` dialog). Saving keeps an existing file's line ends and writes LF otherwise. Not checked at 390 px in a browser (the editor is one column below 800 px).

When all are done: update `README.md` (the app's pages) and roadmap step 4's "Left for later".

### Pontus's answers (2026-12-06)

1. Prints in `decklist.txt`: yes, behind the confirm dialog.
2. Archidekt's form, from his export: `1x Sisay, Weatherlight Captain (sld) 2778` (set code in lower case in brackets, then the collector number). The design uses it.
3. The viewer should show prints, without logging them: it takes them from the deck. A deck has one print per card, shared by all its lists.
4. Keep the reports of rank, cut, hands and analyze runs if it is easy and adds no time to a run, otherwise later.
