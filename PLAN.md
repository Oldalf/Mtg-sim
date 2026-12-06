# Plan: step 12 is done, nothing is in progress

Cleaned up 2026-12-06. U1, U1b, U1c, U2, U3 and U4 are done (U4's design and build notes are in git: `PLAN.md` at commit `9b787a2`); their full write-ups, with every before / after number, are in git: `PLAN.md` at commit `cc29da9` (U1c, U2, U3), `6e06a7b` (U1b step 5), `f249fb6` (U1 and U1b steps 1 to 4), and each commit message. The results per deck are in the decks' `PLAN.md`. What they left in the code: every card rule is one object in `engine/card-rules/` (`ENGINE.md` "Card rules"); a half of a card not modelled yet is a `// CHECK WHEN ANOTHER DECK PLAYS IT:` comment, fixed when a deck that needs it comes along (`/add-deck` checks them card by card).

The friends' decks (Helga, Ardyn, Teval, Thantis, DnD, Azula) are **pod-only**: no goldfish tuning, no swap tests, no card rounds for them unless the owner asks (Pontus, 2026-11-15).

## Waiting on Pontus

- The app's new pages were never looked at in a browser at 390 px (the Chrome extension was not connected): the analysis page (`games/real/:deck/:file/analysis`), the list editor (`decks/:deck/edit`) and the prints panel on the deck page. Check that no page scrolls sideways (`scrollWidth === clientWidth`); the editor drops to one column below 800 px and the panel is full width below 700 px.
- Whether to adopt `decks/gale/lists/speed.txt` (step 10).
- The answer from Codie's creator on how often he wins by turn 5 (step 11, T3).
- Left open, model them only if Pontus asks:
  - Kiri-Onna's enter bounce (Aesi; in a goldfish game it would bounce one of Aesi's own creatures).
  - Codie's last cards: Bring to Light, Narset's Reversal, Spelltwine, Scapeshift, Vesuva, Mistrise Village's ability (`decks/codie/PLAN.md`).
  - Siren Stormtamer doesn't counter Vindictive Lich or the dungeon's Trap! (`CHECK` comments).
  - Where the analyzer and the viewer read a real log's line differently (U2's table, in git at `cc29da9`): kept as they are; making them agree would be a task of its own.

## Order

No task is open. Next: new decks (`/add-deck`), as Pontus asks.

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
