# The command line

`sim.ts` (one folder up) picks the command. It is also the code each worker thread runs: see its last lines.

| File | Command |
|---|---|
| `args.ts` | Reads every option |
| `deck-command.ts` | `npm run sim -- <deck>`: plays a deck and prints the report asked for |
| `pod-command.ts` | `npm run pod -- <decks>`: decks play each other; `--test` runs the engine's tests |
| `logs-command.ts` | `npm run logs`: reads the games of the last run |
| `cards-command.ts` | `npm run cards`: card data from Scryfall |
| `eco.ts` | `--eco` and `--super-eco` |
| `log-session.ts` | Where a run writes its game logs |

A new option goes in `args.ts` and in the root [README](../README.md). Nothing here plays a game or knows a rule; it calls `engine/run`, `engine/pod` and `engine/tools`.
