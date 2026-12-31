# Plan: what is left

Cleaned up 2026-12-22. Roadmap steps 1 to 14 are done, and so are tasks 1 to 10 of step 13 (cEDH decks). Their rows, notes and numbers are in git: `PLAN.md` and `ROADMAP.md` at commit `547a586`, and each commit message. What is left for one deck is in that deck's `PLAN.md` "Open". This file keeps the work across decks.

The friends' decks (Helga, Ardyn, Teval, Thantis, DnD, Azula) are **pod-only**: no goldfish tuning, no swap tests, no card rounds for them unless the owner asks (Pontus, 2026-11-15).

## Decided by Pontus, not tasks

- The app's pages at 390 px were not checked in a browser; phones are nice to have, not a requirement (2026-12-06).
- Gale: `decklist.txt` is the deck Pontus will build and stays the baseline until he has the cards; `lists/speed.txt` is the fastest list and the plan for it, not adopted (2026-12-06).
- Codie's last cards and its turn-5 question stay in `decks/codie/PLAN.md`; Azula's pilot stays parked in `decks/azula/PLAN.md` (2026-12-06).
- Combo lines (2026-12-22, `docs/combo-lines.md`): Etali's and Azula's missing-piece checks stay in the decks, each line having its own idea of a piece got; Gale's and Codie's searches stay where they are.
- Cards not fully modelled are `CHECK WHEN ANOTHER DECK PLAYS IT` comments or "Not modelled" lines in a deck's `PLAN.md`; `/add-deck` reads them when a deck plays the card (2026-12-06).
- Where the analyzer and the viewer read a real log's line differently (step 12, in git at `cc29da9`): kept as they are (2026-12-06).
- Etali is done for now (2026-12-12); what is left is in `decks/etali/PLAN.md` "Open".
- cEDH decks are judged in pods; goldfish results come second.
- Gleaming Splendor and Faerie Mastermind are activated in a loop only when the loop draws every opponent out. Smothering Tithe and Splendor alone can't (2026-12-22). The draw-out check waits for a deck that can: a Faerie Mastermind deck with Training Grounds or Biomancer's Familiar, or the Zirda deck that comes later.

## Tasks

In this order (Pontus, 2026-12-22).

| # | Task | Model | What | Status |
|---|---|---|---|---|
| 1 | Pontus's own cEDH decks | Opus, P | cEDH Gale is in `decks/cedh-gale/` (shared code in `shared/`, lists in `lists/`). One deck is kept, gale-haunted-undying (Pontus, 2026-12-29); the six others are archived (not registered, their last numbers in their `PLAN.md` and in this file at commit `3c69bc7`). It wins 39.2% vs bluefarm, etali, brigid (1,000 games, 2026-12-28) and 35.9% vs brigid, kefka, sisay (2,000 games, 2026-12-29). Its stopped wins are looked into (2026-12-29, its `PLAN.md`): nothing to change. Over the seven cEDH pods (500 games each, 2026-12-29, with Endurance, Lavinia, Silence against others, a free Mindbreak Trap and Exotic Orchard by the rules): Gale 37.5% (39.5 before, same seeds), Blue Farm 29.5 (30.6 on 6,000 games since Necropotence and Necrodominance are played better, 2026-12-30: its `PLAN.md`), Brigid 28.2 and Sisay 26.2 (+1.4 each since they try each land, 2026-12-31: `engine/game/README.md`, `land-for-this-turn.ts`), Kefka 24.6, Etali 16.9 (17.7 -> 21.1 on 4,000 games since its loop and flips are fixed, 2026-12-30: its `PLAN.md`), Witherbloom 11.9 (11.6 -> 13.1 on 8,000 games since its Sprout Swarm line and land choice, 2026-12-30: its `PLAN.md`). Why Gale is still high: its `PLAN.md`, "Is the win rate real?". The Zirda deck comes later. **Starts:** now. **Split points:** one deck at a time. **Parallel:** none. | in progress |
| 2 | Witherbloom: watch games with Pontus | P, then Opus | The last item of step 13's Witherbloom task. Its rules are confirmed (2026-12-21) but it is the weakest of the seven cEDH decks (about 13%, its `PLAN.md`). Left: watch some games together, then maybe small fixes from what Pontus sees. Tools: `npm run sim -- witherbloom -n 3000 --diag`, `--hands`, `--trace`. **Starts:** when Pontus plays the deck again (2026-12-29: he plays Gale for now). | parked |
| 3 | Sisay's board search into the engine (roadmap step 14.4) | Opus | `decks/sisay/loops.ts` (about 1,400 lines) tries what the board can do instead of naming combos. It moves into the engine only when another deck needs a search instead of named lines. `docs/combo-lines.md` has what the decks share. | waits for a deck that needs it |
| 4 | Two decisions about how we work together | P | Branches and pull requests instead of commits on `main` (written so in `CONTRIBUTING.md`), and whether the six archived Gale decks are deleted (`docs/code-smells.md` row 4). **Starts:** now. | open |
| 5 | Code smells, rows 2 to 9 | M, any agent | `docs/code-smells.md`. **Starts:** now; row 4 after P. **Split points:** each row, and in row 2 each file. **Parallel:** all rows, as long as two people are not in the same file. Good first tasks: rows 7, 6 and 5. | open |

## How to read this plan

Each task names a tier. The Claude models are examples: with another agent, pick a model of about the same strength.

| Model | Tier | What it gets |
|---|---|---|
| Claude Haiku 5.5 | S (small) | Mechanical work with exact steps. No design choices. A command says if it worked. |
| Claude Sonnet 5.5 | M (medium) | A feature or fix with a clear goal, in patterns the code already has. Small choices only. |
| Claude Opus 5.5, or Fable 5.2 | L (large) | Design, work across many files where judgement is needed, or writing that other models will follow. |
| **P** | Pontus | A decision or input. Tasks marked "after P" wait for it. |

Rules for every task:

- Read `AGENTS.md` first (rule 0 names, KISS). For the engine also `engine/README.md` and `engine/card-rules/README.md` (the hooks, choices and dispatchers), for the page also `app/web/AGENTS.md`.
- One task is one branch and one pull request, in commits that each pass ([CONTRIBUTING.md](CONTRIBUTING.md)). `npm run format`, then `npm run verify` must end with VERIFY OK (`verify --quick` while working).
- Ask Pontus eco or full power before any task that runs simulations (`verify` with regress checks counts).
- Before changing pod code, save a fixed-seed pod run (`npm run pod -- gale meren samfrodo aesi edgar -n 200 --no-log`) and compare it afterwards; `--regress check` does not cover pod mode. `verify` also compares that run with `regress_baseline/pod.txt`; re-record it (`node scripts/verify.mjs --eco --record-pod`) only for a change Pontus accepted.
- A move of code must leave every deck IDENTICAL (goldfish and the pod run). A new or fixed card rule changes the results of the decks that play the card: report before / after (goldfish 4,000 games where a deck has regress, pods of 400 games otherwise; the pod noise is about 5 points) and ask before re-recording a baseline.
- A task that finds its steps do not fit the code stops and says so. It does not improvise a bigger change.
- When a task is done, set its status in the table above and add one short line under it: what was built and what the next task must know. Long write-ups go in the commit message. When a whole task is done, take it out of this file (it stays in git) and keep only what is still open.
