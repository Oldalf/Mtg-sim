# Shared

Types and small functions that run both in Node and in the browser. No Node modules, and no imports from `engine/`.

| File | What it holds |
|---|---|
| `game-log-types.ts` | A game's log: events and card moves |
| `game-log-board.ts` | Rebuilds the table at any point of a log |
| `game-log-lines.ts` | Reads log lines: who plays, in which seat |
| `report-types.ts` | The reports a run ends with |
| `card-types.ts` | Card prints, and what a card data update found |
| `run-types.ts` | A run, its settings and its results |
| `pod-types.ts` | What goes into and comes out of a pod game |

Requests and answers of the app's server are in `app/api-types.ts`. A type the engine makes belongs here.

A change here counts as an engine change: `verify` runs every deck and the page.
