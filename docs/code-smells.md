# Code smells

What a survey of the code found on 2026-12-31, before new developers joined. About 540 TypeScript files outside the page.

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
| 27 functions of 81 to 181 lines | Split into named steps. Two more are left on purpose, see below |
| The 600 lines that describe the card hooks were inside `card-rules.ts` | `card-rule-types.ts` |
| `decks/sisay/loops.ts` was 1,403 lines | `decks/sisay/loops/`, a file per step |
| Twelve decks have no regress baseline, so `verify` did not notice when their results moved | Three more fixed-seed pod runs in `verify` |
| Nothing checked a pull request by itself | `.github/workflows/check.yml`: types, formatting, tests and the page. Regress stays local: it takes minutes |
| Comments that pointed to finished tasks ("PLAN.md task 4", "U1b step 5a") | Removed, the reason kept |
| Engine tests imported whole decks | They are in `decks/pod-tests/`; the engine imports no deck |

## Left, and worth doing

| # | Smell | Where | What to do | Risk |
|---|---|---|---|---|
| 1 | A class with about 700 members in 4,867 lines | `engine/game/game-core.ts` | Nothing now, see below | High: every deck uses it |
| 2 | Six archived decks, about 7,000 lines, that no command runs. They are type-checked, so an engine change must still fix them | `decks/cedh-gale/` | The owner decides: delete them (git keeps them) or keep. `floodcaller-mill` builds on `oracle-algorithm`, so those two go together | Low |
| 3 | Test functions of hundreds of lines | Most `*.test.ts` | Split by topic when you work in one | None |

### `game-core.ts`

Most of its methods are short. The size comes from the number of hooks, and from about 400 lines of defaults for pod calls that do nothing in a goldfish game. Large bodies already moved to topic files, and moving every long method that no deck overrides saves under 400 lines.

So do not cut it up for the line count. When you add something, put the body in a topic file and only the method in the class. If it is to be split for real, start with the pod defaults, and decide the design first: a deck may override any of these methods, and a function that calls another function directly, and not through `game`, silently skips that override.

## Left on purpose

- **Two long functions.** `resolveOpponentEvents` in `decks/gale/kill-state.ts` runs millions of times in a kill search, so it is one loop without helper calls. `cardCalls` in `engine/pod/pod-arena.ts` is a flat list.
- **`engine/game` and `engine/card-rules` import each other.** A rule acts on the game and the game runs the rules. See "Good to know" in [architecture.md](architecture.md).
- **Small helpers that two decks both have** (`mayCastPermanent` in Kinnan and Sisay, for example). Twice is fine. The third deck that needs one moves it to the engine.
- **Card names as text** in rules and decks. A name is how a card is known everywhere; the run reports names it does not know.
- **Gale's, Codie's and Aesi's own searches.** They model what a line of moves would do, not the rules.

## Doing one of these

One smell per pull request, with no change in results. How to prove that: [scripts/README.md](../scripts/README.md). When it is done, move its row to "Fixed".
