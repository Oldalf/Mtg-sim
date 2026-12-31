# Code smells

What a survey of the code found on 2026-12-31, before new developers joined. About 540 TypeScript files outside the page. Good places to start are marked in the last table.

**What is good already:** names are clear, `any` is not used, every file says what is in it, card rules are data in one shape, and results are checked game by game. Keep that.

## Fixed

| Smell | What was done |
|---|---|
| The coding rules were in a file outside the repository, and only for Claude | `AGENTS.md`, read by every agent; `CONTRIBUTING.md` for people |
| `ENGINE.md` was 78 KB, with single lines up to 18,000 characters | Split into a README per folder of the engine |
| Test helpers copied: `check` in about 75 files, `putOnBattlefield` in 21, `newGame` in 6 | `engine/testing/` |
| A new engine test had to be added in three places in `cli/pod-command.ts` | One list, `ENGINE_TESTS` in `engine/testing/all-engine-tests.ts` |
| The engine imported its report types from `app/` | They are in `shared/`; `app/api-types.ts` passes them on |
| `buildArena` was one function of 330 lines | Six functions by topic |
| `runPodCommand`, `runDeckCommand` and `answerWin` were 138 to 181 lines; `fightOpponent` was 158 | Split into named steps. `fightOpponent` is still 114 (row 2) |
| The 600 lines that describe the card hooks were inside `card-rules.ts` | `card-rule-types.ts` |

## Left, and worth doing

| # | Smell | Where | What to do | Risk |
|---|---|---|---|---|
| 1 | A class with about 700 members in 4,867 lines | `engine/game/game-core.ts` | See below | High: every deck uses it |
| 2 | 26 functions of 81 to 121 lines | Most in `candidates.ts` of Meren, Sam & Frodo, Aesi, Codie; `kill-moves.ts` of Gale; `pod-combat.ts`, `pod-attacks.ts`, `pod-blocking.ts`, `analyze.ts`, `args.ts` | Split into named steps, one file at a time. `cardCalls` in `pod-arena.ts` is a flat list and can stay | Low where a deck has a baseline |
| 3 | A search of 1,403 lines in one file | `decks/sisay/loops.ts` | Split by step: finding rounds, searching, playing the loop | Medium |
| 4 | Six archived decks, about 7,000 lines, that no command runs. They are type-checked, so an engine change must still fix them | `decks/cedh-gale/` | The owner decides: delete them (git keeps them) or keep. `floodcaller-mill` builds on `oracle-algorithm`, so those two go together | Low |
| 5 | Twelve decks have no regress baseline, so `verify` does not notice when their results move | `regress_baseline/` | A second fixed-seed pod run in `verify` with those decks | Low |
| 6 | Nothing checks a pull request by itself | No CI | A GitHub Action with the type-check, the formatting and the tests. Regress stays local: it takes minutes | Low |
| 7 | Comments that point to finished tasks ("PLAN.md task 4", "U1b step 5a") | `app/server/`, engine tests | Remove the reference, keep the reason | None |
| 8 | Engine tests load whole decks (Meren, Mike, Aesi, Helga) | `engine/pod/*.test.ts` | Move what tests a deck to that deck's tests | Low |
| 9 | Test functions of hundreds of lines | Most `*.test.ts` | Split by topic when you work in one | None |

### `game-core.ts`

Most of its methods are short. The size comes from the number of hooks, and from about 600 lines of defaults for pod calls that do nothing in a goldfish game. Large bodies already moved to topic files, and earlier work found that moving the rest saves only about 200 lines.

So do not cut it up for the line count. When you add something, put the body in a topic file and only the method in the class. If it is to be split for real, start with the pod defaults, and decide the design first: a deck may override any of these methods, and a function that calls another function directly, and not through `game`, silently skips that override.

## Left on purpose

- **`engine/game` and `engine/card-rules` import each other.** A rule acts on the game and the game runs the rules. See "Good to know" in [architecture.md](architecture.md).
- **Small helpers that two decks both have** (`mayCastPermanent` in Kinnan and Sisay, for example). Twice is fine. The third deck that needs one moves it to the engine.
- **Card names as text** in rules and decks. A name is how a card is known everywhere; the run reports names it does not know.
- **Gale's, Codie's and Aesi's own searches.** They model what a line of moves would do, not the rules.

## Doing one of these

One smell per pull request, with no change in results. How to prove that: [scripts/README.md](../scripts/README.md). When it is done, move its row to "Fixed".
