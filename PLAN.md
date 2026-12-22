# Plan: what is left

Cleaned up 2026-12-22. Roadmap steps 1 to 14 are done, and so are tasks 1 to 10 of step 13 (cEDH decks). Their rows, notes and numbers are in git: `PLAN.md` and `ROADMAP.md` at commit `547a586`, and each commit message. What is left for one deck is in that deck's `PLAN.md` "Open". This file keeps the work across decks.

The friends' decks (Helga, Ardyn, Teval, Thantis, DnD, Azula) are **pod-only**: no goldfish tuning, no swap tests, no card rounds for them unless the owner asks (Pontus, 2026-11-15).

## Decided by Pontus, not tasks

- The app's pages at 390 px were not checked in a browser; phones are nice to have, not a requirement (2026-12-06).
- Gale: `decklist.txt` is the deck Pontus will build and stays the baseline until he has the cards; `lists/speed.txt` is the fastest list and the plan for it, not adopted (2026-12-06).
- Codie's last cards and its turn-5 question stay in `decks/codie/PLAN.md`; Azula's pilot stays parked in `decks/azula/PLAN.md` (2026-12-06).
- Combo lines (2026-12-22, `COMBO_LINES.md`): Etali's and Azula's missing-piece checks stay in the decks, each line having its own idea of a piece got; Gale's and Codie's searches stay where they are.
- Cards not fully modelled are `CHECK WHEN ANOTHER DECK PLAYS IT` comments or "Not modelled" lines in a deck's `PLAN.md`; `/add-deck` reads them when a deck plays the card (2026-12-06).
- Where the analyzer and the viewer read a real log's line differently (step 12, in git at `cc29da9`): kept as they are (2026-12-06).
- Etali is done for now (2026-12-12); what is left is in `decks/etali/PLAN.md` "Open".
- cEDH decks are judged in pods; goldfish results come second.
- Gleaming Splendor and Faerie Mastermind are activated in a loop only when the loop draws every opponent out. Smothering Tithe and Splendor alone can't (2026-12-22). The draw-out check waits for a deck that can: a Faerie Mastermind deck with Training Grounds or Biomancer's Familiar, or the Zirda deck that comes later.

## Tasks

In this order (Pontus, 2026-12-22).

| # | Task | Model | What | Status |
|---|---|---|---|---|
| 1 | Leftovers | Opus | The small leftovers listed under this table. **Starts:** now. **Split points:** one leftover per commit, `verify` passing; each measured where play changes. **Parallel:** not with task 2 where both touch `cli/`. | next |
| 2 | The commands the app still can't run | Sonnet | Still on the command line only: the pod's `--rank` (`--rank-save`, `--rank-merge`), `--regress`, `--trace` and the card data commands. Add them to the app's pages as U4 did for `--rank`, `--cut` and `--hands` (`app/web/CLAUDE.md` has the page's rules). **Starts:** after task 1. **Split points:** one command per commit. **Parallel:** none. | open |
| 3 | Pontus's own cEDH decks | Opus, P | Build them with the simulator: compare lists, the interactive goldfish, the cEDH measures. First a cEDH version of Gale in a new folder of its own (`/add-deck`; ask Pontus for the list), next to the existing `decks/gale/`. The Zirda deck comes later. **Starts:** after task 2, with Pontus's list. **Split points:** the `/add-deck` order of work. **Parallel:** none. | waits for Pontus's list |
| 4 | Witherbloom: watch games with Pontus | P, then Opus | The last item of step 13's Witherbloom task. Its rules are confirmed (2026-12-21) and it wins more than Etali in the pod. Left: watch some games together, then maybe small fixes from what Pontus sees. Tools: `npm run sim -- witherbloom -n 3000 --diag`, `--hands`, `--trace`. **Starts:** when Pontus has time. | waits for Pontus |
| 5 | Sisay's board search into the engine (roadmap step 14.4) | Opus | `decks/sisay/loops.ts` (about 1,400 lines) tries what the board can do instead of naming combos. It moves into the engine only when another deck needs a search instead of named lines. `COMBO_LINES.md` has what the decks share. | waits for a deck that needs it |

## Task 1: the leftovers

- **Verify speed:** Sisay's regress (118 s eco) spends its time in `clone` and the payment search. The pod log checks could share games through `playPod` (about 7 s).
- **Win attempts:** other decks may show their win only when it is almost certain. Check deck by deck which card is the real moment to counter (only one game has been watched). Left as they are: Mike, Aesi and Gale weigh their setup in `KEY_SPELLS`; Azula and Codie cast the whole combo at once; Edgar commits with Evereth, a permanent; Sisay wins with abilities, and its last piece varies by board.
- **Cards:** Colossal Skyturtle's channel abilities have no AI use.
- **Code standards (roadmap step 1):** card-nickname constants in Aesi (`BLUE_SUNS_ZENITH`, `OMNISCIENCE`), a few 3+ letter abbreviations, and `engine/game/game-core.ts` is still large.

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
