# Pods

Several decks play each other. Every player keeps its own `Game` with its own hand, battlefield and AI. The pod holds what they share and lets one game act on another.

| File | What it does |
|---|---|
| `pod.ts` | Seats the players, plays the rounds, runs many pods |
| `pod-table.ts` | `PodTable`: who is alive, whose turn it is, the counts for the report |
| `pod-arena.ts` | `buildArena`: the calls a `Game` makes to reach the others (`game.arena`) |
| `pod-combat.ts`, `pod-blocking.ts` | One attack, and who blocks what |
| `pod-interaction.ts` | Removal and board wipes after a turn, and whom to attack |
| `pod-win-answers.ts` | Stopping a declared win, and countering big spells |
| `pod-line-stoppers.ts` | Other ways to stop a win or slow the leader |
| `pod-card-effects.ts` | What one player's card does to the others |
| `pod-land-colours.ts` | The colours the others' lands could make |
| `pod-report.ts`, `pod-rank.ts` | The report, and `--rank` for pods |
| `stub-table.ts` | A stand-in table for tests |

The other half is in `engine/game/`: `pod-attacks.ts` (whom our deck attacks, and with what), `pod-answers.ts` (what our deck answers with) and `answers.ts` (the table of removal and counterspells).

## How a player's turn goes

`playTurn` in `pod.ts`: the table's numbers are copied into the player's game (`refreshView`), the game plays its own turn, and its attacks and spells reach the others through the arena. When it declares a win (`winAttempt`), the others may answer (`answerWin`). If they do, `podWinStopped` says what is lost and the turn goes on.

There is no full stack. Players act on another's turn only at fixed moments: when a spell is cast, when a win is declared, before blocks, and at end step.

[PLAN.md](PLAN.md) has the reasons behind these rules, and the numbers from when they were made (November 2026).
