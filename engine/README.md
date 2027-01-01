# The engine

Plays Commander games from a decklist. It owns the rules and the turn; a deck (`decks/<name>/`) only decides. Start with [docs/architecture.md](../docs/architecture.md) for the way through one game.

## Rules for changing the engine

- **Safety net:** after any change run `npm run verify` (it runs everything below for every deck and must end with VERIFY OK; `-- --eco` for power-save mode). What it runs: `npm run sim -- <deck> --regress check` for every deck with a baseline (a deck with `regress` on its `deck` object; `verify` gets the names from `node dist/sim.js --list-decks`). It replays 600 seeds, the log analyses and the tests and must print IDENTICAL. If a change is meant to alter a deck, check that only that deck differs, then `--regress record` for it. A new test also shows up as DIFFERENT: check that only the tests differ, then re-record.
- **Speed-ups** must be IDENTICAL. Behaviour changes must stay within noise on 2,000+ games, or be the intended change.
- **Noise:** about ±2.6 points at 3,000 games for a percentage. A different list order deals different hands, so lists are not paired: the same cards in another order differed by 2.4 points at 4,000 games and under 1 at 16,000. Use 16,000 games for decisions.
- **Pitfalls found the hard way:**
  - A subclass's field initializers run after the base constructor, so a deck's state is set in field initializers, not in a hook the base constructor calls.
  - `pay(..., commit = false)` taps lands and then undoes it (only `tapped` and the pool). Side effects in `tap()` (life loss, sacrifices) leak into every payment check: do them when `pay` commits.
  - A card's X is 0 in the card data. Backslashes get lost in heredocs and JS template strings written through the shell: check regexes after writing them.
  - Card data comes from Scryfall's bulk files (`engine/cards/scryfall.ts`, `npm run cards -- update`, run by hand when new sets are out). Cards a list needs are copied into `data/cards.json` automatically before a run.
  - Tokens: the deck owns a token's stats (`makeToken`, `makeArtifactToken` for Food, Clue and Servo; the Treasure and the Eldrazi Spawn are the engine's, `engine/cards/tokens.ts`), Scryfall only gives it art (`data/token-art.json`, `pickTokenArt`). The log writes a creature token's face (`CardMove.token`) next to its name, so tokens with the same name and other stats stay apart; a marker token is logged as what it stands for (`makeToken(..., { loggedAs })`, Aesi's armies as x999).

## Folders

| Folder | What it is | Start with |
|---|---|---|
| [`game/`](game/README.md) | One game: zones, mana, turns, combat, and the hooks a deck fills in | `turn.ts`, then `planner.ts` |
| [`card-rules/`](card-rules/README.md) | What each card does, one object per card | `graveyard-returns.ts` (one small card) |
| [`pod/`](pod/README.md) | Decks playing each other | `pod.ts` |
| [`game-log/`](game-log/README.md) | Logging a game and reading logs back | `game-log.ts` |
| `cards/` | Card data (`cards.ts`, `scryfall.ts`), facts that hold in any deck (`card-facts.ts`), lands read from their text (`land-text.ts`), tokens | `cards.ts` |
| `run/` | Many games in worker threads, and the `Deck` type | `runner.ts` |
| `tools/` | What is made of the results: `report`, `ranking` (`--rank`, `--cut`), `regress`, `analyze` (real logs), `diag-metrics` | `report.ts` |
| `testing/` | Helpers for tests, and the list of the engine's tests | `checks.ts` |
| `util/` | Lists and seeded random numbers | |

Every file starts with a comment that says what is in it.

## What the engine provides

- **Cards** (`engine/cards/cards.ts`): data from Scryfall, with facts that hold in any deck (lands, rocks, cost reducers, counters, tutors, draw spells).
  - Unknown lands are read from their text (colours, "enters tapped", `LandInfo.cond` / `pain` / `colourless` / `colourIf`).
  - **Lands play by their real text for every deck** (`Game.entersTapped`): always-tapped lands, snarls (reveal a card of the types from the hand), check lands (control a land of those types, battle lands count), fast lands (two or fewer other lands), slow lands and battle lands (two or more basic lands), Sunken Hollow.
  - Pain lands deal 1 damage only when tapped for a pain colour (a generic cost uses the free {C}, or the free colour of Murmuring Bosk), dealt when a payment is made, not when it is only tested.
  - Tainted Wood makes coloured mana only with a Swamp.
  - A modal double-faced card with a land on its back (Bala Ged Recovery // Bala Ged Sanctuary) has that land read from the back face's text (`mdfcLand`; `MDFC_LAND_BACK` in `card-facts.ts` overrides it for the cards it names); it is played as a land only when there is no other land in hand and fewer than 5 lands out.
  - Not modelled: filter lands (Twilight Mire is played as a dual), Hideaway, Bojuka Bog's exile.
  - Mana kinds: a colour, `A` (either of the deck's colours), `UB` / `GU`-style pairs, `C<n>` (n colourless).
- **Game** (`engine/game/game-core.ts` and its topic files, see "How the game class is split", plus the pod parts in `engine/game/game.ts`): zones, mana and payment, lands, casting, creatures (power / toughness, counters, tokens), enter and death triggers, sacrifice, devotion, life and damage, the turn loop, mulligans, and the turn planner.
  - A deck subclasses `Game` and fills in the hooks listed in the header of `game/game-core.ts` (`candidates`, `cardValue`, `positionValue`, `tutorTarget`, `onEnter`, `onDies`, `upkeep`, `endStep`, `combat`, `onLandEnter`, `resolveOther`, `diag`, ...).
  - Gale is the worked example for a kill-search deck, Meren for combat, Sam & Frodo for tokens, Aesi for loops.
- **Mulligans:** one free mulligan (a new 7), then London.
  - A deck's rule is plain data in `decks/<name>/mulligan.ts` (format and examples: `engine/game/mulligan.ts`): per attempt (the first 7, the free mulligan's 7, 6 cards) a list of "keep if" clauses, each a land range (or, for cEDH, a mana-source range: lands plus the rule's `fastMana`; or, for a turbo deck, a `mana` range: the mana the hand makes on the rule's `manaOnTurn` turn, lands plus a per-card table) plus needs (a colour source, a card tag, a cheap spell, "colours": the lands make the colours of the spells costing 1-3), and a floor of cards that is always kept (5).
  - A deck without a rule keeps 2–5 lands.
  - `--set smart_mulligan=0` plays the old 2–5 rule for comparison.
  - To change a rule: edit the file, compare with `--set smart_mulligan=0` on 8,000+ games, then re-record the baseline.
  - `--hands` shows how opening hands do by land count and contents (the evidence behind the rules and the primers).
- **Planner** (`engine/game/planner.ts`): tries the best few plays on copies of the game and keeps the best (`planner_width`, `planner_rollouts`), with a deck-specific `positionValue`.
- **Searches on a copy of the game** (Codie's solver, Aesi's loops): `copyForSearch()` (quiet: no log, no kill lines of its own) and `copyAtNextTurn()` (the same at the start of our next turn: `beginNewTurn` untaps, empties the pool, gives a new land drop).
  - A deck's own per-turn state that a search reads is reset in its `beginNewTurn` override (Aesi's land drops).
  - Such a search pays with the real `pay`, so it taps what the game would; only a search on a model of its own (Gale's) needs `SearchMana`.
- **Goldfish combat** (`creatureCombat` in `engine/game/goldfish-combat.ts`, agreed for creature decks): flyers connect; opponents block half of the other attackers (rounded down), the biggest; crackback = a full swing with nothing left home costs as much life as it dealt, each untapped creature kept home cuts a third; a fog creature (Spore Frog) removes it; an attack that wins is always taken; otherwise the biggest attack that keeps us above `combat_safety` (10).
  - Decks may override (Sam & Frodo and Aesi attack with flyers or a few creatures only).
- **Tools:** `--rank` (cards seen by turn 4; a deck's interaction is left out via `rankProtect`), `--cut`, `--analyze` (Archidekt logs: `logTrackers`, `logToken`, `logSacOnTap`, `syncFromLog` per deck), `--diag` (a deck's own consistency measures: `Deck.diagMetrics` and `Game.diag()`; the cEDH measures for any deck with `Deck.cedhMeasures`, reported with `cedhMetrics` in `engine/tools/diag-metrics.ts`: the fastest win, the win holding 1 or 2 protection we could cast together, interaction held up at the end of our turns, the tutors cast before the win, the wins without the main combo; recorded in `engine/game/cedh-measures.ts` only in a `--diag` run, through `recordFirstWin`, which every place that finds a win calls, and the hooks `onOurTurnEnds` and `onSpellCast`; `Game.spent` / `spentEnd` track the mana paid for every deck, Aesi and Meren use them for the slow-start measure), `--hands` (raw opening 7s by land count and by a deck's `handFeatures`, with the average mulligan to 6 as the yardstick; the basis of the primers' MULLIGANS sections), `--trace`, `--regress`.
- **Shared with the app's page** (`shared/`): the plain type files (`game-log-types.ts`, `run-types.ts`, `pod-types.ts`), the log's board (`game-log-board.ts`) and the rules for reading a log's lines (`game-log-lines.ts`: seat order, which lines name their player, where a turn starts).
  - The engine and the page both import them, so they hold no Node code and import nothing from `engine/`: the page builds them with Angular's own stricter type-check.
  - A change in `shared/` counts as an engine change (`npm run verify` checks every deck).
- **What the app's server calls** (`app/server/`, roadmap step 4).
  - The engine knows nothing of the web: no `http`, no HTML, no printing for the server.
  - Keep these working, without `console.log`, when changing them.
  - Runs: `simulate` (runner) and `simulatePod` (pod) with a `RunControl` (`onProgress`, `stopSignal`; the worker loop is `runJobsInWorkers` in `run/worker-pool.ts`), `createGoldfishRunFolder` / `createPodRunFolder` (`game-log/logged-runs.ts`, shared with `cli/log-session.ts`; `createReportRunFolder` there too, for a run that keeps only its report), `finishLoggedRun`, the power-save numbers (`run/power-save.ts`).
  - Reports as data: `buildKillTurnReport`, `buildDiagReport`, `buildHandsReport` (`tools/report.ts`), `buildRankReport` and `writeCutVariants` (`tools/ranking.ts`), `buildPodReport` (`pod/pod-report.ts`), with the shapes of `shared/report-types.ts`.
  - Logs: `listRuns`, `readRunInfo`, `readIndex`, `readGame`, `clearSessionLogs` (`game-log/game-log-files.ts`), `describeGameResult` (`game-log/game-log-run.ts`), `readArchidektLog`.
  - Decks and cards: `DECKS`, `loadDecklist`, the card data, `cards/card-images.ts` (the image store).
  - The worker threads start from the bundle itself, so the server must stay in the `dist/sim.js` bundle (`npm run app` runs `dist/sim.js app`).
- **Power-save mode** (`--eco`, `--super-eco` with one worker, `--duty N`, `-w N`): `setDuty` in the runner makes each worker rest after a chunk so it is busy only that share of the time; `cli/eco.ts` sets below-normal priority and a quarter of the cores. The seeds don't depend on the worker count, so results are identical (checked with `--regress check --eco`). Use it for long runs while Pontus plays.
- **Speed:** 3,000 games take about 11 s (Meren), 25 s (Aesi), 45 s (Gale) and 50 s (Sam & Frodo, big token boards).

## History (one line each)

- 2026-11-04: Gale in Python → shared engine split from the deck (IDENTICAL) → port to TypeScript (about 5× faster; kill tests, 6 log analyses and kill rates matched) → five-colour mana, creatures, tokens, life and damage, goldfish combat → Meren (planner, crackback confirmed).
- 2026-11-05: Sam & Frodo (two-colour lands, snarls, landfall hook, faster payment); Aesi (land drops, land puts, loop solver, `--diag`).
- 2026-11-06: Aesi package list; dual lands with real conditions (Aesi only).
- 2026-11-07: mulligan rules per deck; conditional lands and pain lands play by their text for every deck (Meren and Sam & Frodo re-recorded: about half a point and two points slower by turn 10); the old Python removed.
- 2026-11-13: game logs (events, card moves, `session-logs/`, tags, `npm run logs`, the board from the moves, replay); every zone change in the engine and the decks goes through `takeCard` / `putCard` and the like; rule 0 renames (`toGraveyard`, `effectiveCost`, `Permanent`, `Candidate`).
- 2026-11-23: the goldfish opponents' turns (`opponentEndStep`, `playGoldfishOpponentsTurns`); `sacrifice-outlets.ts` (Yahenni, High Market, Evolutionary Leap, Fiend Artisan, Sidisi, Promise of Aclazotz with its adventure).
- 2026-11-24: the planner error (`planBestOption`, about 1 game in 8,000 to 16,000 skipped) fixed: a payment tried on a snapshot (rituals, mana rocks) left the pain-land life loss and the mana spent in place, so the next candidate list could differ from the one the planner chose from. `takeSnapshot` / `restore` now cover life, `died` and `spent`. Every deck's regress stayed IDENTICAL.
- 2026-11-25 (step 12, U1): casting and the turn's steps out of `game-core.ts`; the pod parts of `game.ts` into `pod-attacks.ts` and `pod-answers.ts`; `pod-interaction.ts` split into `pod-win-answers.ts` and `pod-card-effects.ts`; the big deck files split by topic; Frantic Search (Mike), Tune the Narrative, Pull from Tomorrow, Village Rites, Grisly Salvage, Songs of the Damned, Omniscience, Graceful Adept, Blue Sun's Zenith and Windfall (`Game.resolveOther`; Gale and Codie keep their own) are engine rules. Every deck IDENTICAL, except DnD, whose Windfall did nothing before.

## Ideas for later

- Game logs: Meren is about 30% slower with the log on (7.4 s against 5.7 s for 3,000 games; the other decks 1 to 7%), because the table is compared at every log line. A game that crashes keeps its log so far, but no game has crashed, so that path is untested.
- Planner only when the top plays are close (about 40% of Gale's run time).
