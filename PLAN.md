# Plan: step 13, cEDH decks

Cleaned up 2026-12-12. Every task done so far (C1 to C4, C6a, the Etali pass C6b and its parts, the replay page's playable exile) is in git: `PLAN.md` at commit `8faf5e0` has their rows and notes, and each commit message has its numbers. The results per deck are in the decks' `PLAN.md` (each has an "Open" section for what is left). Earlier steps: step 12 is in git at `cc29da9` and `9b787a2`. What the code holds since: every card rule is one object in `engine/card-rules/` (`ENGINE.md` "Card rules"); half of a card not modelled yet is a `// CHECK WHEN ANOTHER DECK PLAYS IT:` comment, fixed when a deck that needs it comes along (`/add-deck` checks them card by card).

The friends' decks (Helga, Ardyn, Teval, Thantis, DnD, Azula) are **pod-only**: no goldfish tuning, no swap tests, no card rounds for them unless the owner asks (Pontus, 2026-11-15).

## Decided by Pontus, not tasks

- The app's pages at 390 px were not checked in a browser; phones are nice to have, not a requirement (2026-12-06).
- Gale: `decklist.txt` is the deck Pontus will build and stays the baseline until he has the cards; `lists/speed.txt` is the fastest list and the plan for it, not adopted (2026-12-06).
- Codie's last cards and its turn-5 question stay in `decks/codie/PLAN.md`; Azula's pilot stays parked in `decks/azula/PLAN.md` (2026-12-06).
- Cards not fully modelled are `CHECK WHEN ANOTHER DECK PLAYS IT` comments or "Not modelled" lines in a deck's `PLAN.md`; `/add-deck` reads them when a deck plays the card (2026-12-06).
- Where the analyzer and the viewer read a real log's line differently (step 12, in git at `cc29da9`): kept as they are (2026-12-06).
- Etali is done for now (2026-12-12); what is left is in `decks/etali/PLAN.md` "Open".

## Step 13: cEDH decks (Pontus, 2026-12-06)

**Why.** Pontus's group keeps creeping up in power. His idea: everyone brings 1 or 2 cEDH decks, the group plays 1 or 2 cEDH games each game night (four-handed), and the other brackets rotate. The decks: Pontus's Sisay, Weatherlight Captain (two lists) and four friends' decks (Brigid, Etali, Kefka, Kinnan), all in `decks/`. Later Pontus wants to build his own off-meta cEDH decks and check them with the simulator.

**What is modelled.** Combo lines found by a search or solver, fast mana, rituals, tutors and free interaction as engine card rules; the cEDH measures (`--diag`: the fastest win, the win holding protection, interaction held up, tutors spent); the interactive goldfish (opponents who hold the playgroup's answers and cast them at a win attempt, `engine/game/goldfish-answers.ts`); the pod, where the decks play each other. Stax pieces get real effects only for the pieces the five decks play (see "Order" for what is not). **Not modelled:** deals, politics, table talk.

## Tasks

| # | Task | Model | What | Status |
|---|---|---|---|---|
| 1 | Faster `npm run verify` | Opus | Pontus (2026-12-16): verify has grown slower. Full-power runs today took 561-637 s wall time; the steps run in parallel and three set the pace: Teval's `--test` (339-485 s), Sam & Frodo's `--test` (297-455 s) and Sam & Frodo's `--regress check` (181-275 s); Sisay's regress 76-194 s, Helga's and DnD's `--test` about 100-150 s, the pod tests 65-116 s, the app tests about 80-107 s. Find what those tests spend their time on (seed counts, the log rebuild and replay checks over 20 seeds, kill-line checks over 300-600 seeds), cut what checks nothing new, and order the long steps first. Every check stays; results IDENTICAL. | **Starts:** now (eco, Pontus 2026-12-17). **Split points:** (a) measure per check inside the slow `--test` runs; (b) cut or share the repeated work; (c) scheduling. **Parallel:** none (verify itself is the measuring tool). | done 2026-12-17: eco `verify --full` 565 s -> 429 s, all IDENTICAL. The kill-miss games run only for decks that play kill lines (Gale, Codie); the three goldfish log checks share their logged games (190 -> 120 games a deck); a mana payment works out the Food pairs and the mana-ability granters once per source chosen, not once per permanent; Sam & Frodo ranks its sacrifices once per sort (seed 24, 331 permanents: 28 s -> 10 s). Left: Sisay's regress (118 s eco) spends its time in clone and the payment search; the pod log checks could share games through playPod (about 7 s). |
| 2 | Win attempts and counters in a pod | Opus | Pontus (2026-12-16), after watching one game (`pod sisay brigid etali bluefarm`, seed 42: Blue Farm wins on turn 2). (a) Underworld Breach is the win attempt: Blue Farm and Kefka only cast it for the loop (`HOLD`), and a real table counters it then. Today it weighs as a combo piece, countered only from the biggest threat with 2+ counters held (`podWantsToCounter`); Sisay held Pact of Negation and Force of Will, let it resolve and spent both on the Oracles. (b) Safer Oracle order (Breach loop and Consultation / Tainted Pact): cast Thassa's Oracle with cards still in the library and empty it in response to its enter trigger (not to the spell), so a counter on Oracle leaves the library. Today the library goes first. (c) Bug: a counter can "stop" a win by naming a card that has already resolved (Walking Ballista, seed 238 of the same pod; Staff of Domination, `pod brigid kefka etali bluefarm` seed 228), and the win goes through anyway. (d) Idea, maybe too hard to model: with 2+ counters, sometimes spend one on a card that would win next turn or is a big setup. (e) Later: other decks may also show the win only when it is almost certain; check deck by deck which card is the real moment to counter (only one game has been watched). | **Starts:** (c), then (a). **Split points:** one commit per letter; (e) one deck at a time. **Parallel:** (b) is separate from (a), (c), (d). Pod results change: report before / after and ask before re-recording. | (c) done 2026-12-17: a countered spell of a win attempt that is on the battlefield (the deck played the win out first) goes to the graveyard, a commander to the command zone (`loseCardOurWinStoppedAt`); before, a countered Walking Ballista stayed and the next attempt won. Pod (1) 1,000 games: wins unchanged, Brigid stopped 11.1% -> 10.1%. Note: a win attempt's spells are on the battlefield when the others answer (Thassa's Oracle too), so "already resolved" can't be told from the board. (a) done 2026-12-17: Underworld Breach cast for its loop weighs as the start of the win (`Game.isCastingTheStartOfOurWin`, +100: above counter_any), so anyone who can counters it. Pods of 1,000 games: (1) Blue Farm 21.0% -> 20.5%, stopped 14.9% -> 12.3%; (4) Blue Farm 24.1% -> 23.4%, Kefka 28.9% unchanged (within noise). (b) done 2026-12-17: Thassa's Oracle comes first with the library still there and the exiler (paid first) is cast in response to its trigger (`respondToOracleTrigger`), Reanimate's line too; a countered Oracle costs no library, the win attempt names the exiler and a countered exiler puts the library back. Goldfish unchanged (Kefka T10 89.4% -> 90.5%, Blue Farm 72.5%); pods of 1,000 within noise, more attempts stopped (pod 4: Kefka 13.1% -> 17.4%, Blue Farm 12.2% -> 15.1%: Mental Misstep reaches the 1-mana exiler). (d) tried on branch `task2d` (bd40a22, not merged): counter a big spell of a caster close to winning (podClose >= 0.5) with 2+ counters; within noise, waits for Pontus. Next: (e). |
| 3 | Blue Farm's speed | Opus | Goldfish 34% by turn 6 against Kefka's 46% (2026-12-16); the AI should pilot it about as fast as its real pilot, so the pods are fair to it. To look at: the mulligan (the primer mulligans to 4 for early action; the default keeps any 2-5 lands), Ad Nauseam's life floor (10), Rain of Filth late, Necropotence's all-in turn (pay most life with Borne Upon a Wind, Valley Floodcaller or Final Fortune to use the cards the same turn), Intuition without Breach (the primer's Sevinne's Reclamation pile). **Starts:** after task 1. **Split points:** one idea per commit, each measured (goldfish 3,000, pod 2,000). **Parallel:** task 2 touches the pod's counters: not at the same time. | open |
| 4 | Card images in the rank report | Sonnet | The app's rank report (Simulate, `--rank`): hovering a card's name shows its image, as on the deck page. Pontus does not know every card of the friends' lists. | open, any time |
| 5 | Check `--rank` against real play | Opus | Pontus (2026-12-06): in Edgar the two altars rank 2nd and 3rd worst, and in Gale Bubbling Muck ranks 2nd worst, but in real games they are among the strongest cards. Find out why before anyone trusts the ranking for cuts. Causes to rule out: the AI plays the card badly or late (read `--trace` games where it is drawn early), the card's rule is missing a half (`CHECK` comments), or the measure itself (seen by turn 4, correlation only) cannot see a card that wins only with others. Fix the cause, or say in the report and README what the ranking cannot show. Before any cut is chosen from a ranking. | open, any time |
| 6 | Pontus's own cEDH decks | later | Building them with the simulator (compare lists, the interactive goldfish, the measures). Planned once the friends' decks show what is useful. | later |

## Order

1 (faster verify), then 2 (counters in a pod) and 3 (Blue Farm's speed). 4 and 5 any time; 5 before any cut is chosen from a ranking.

Done since the 2026-12-12 cleanup (rows in git, `PLAN.md` at commit `61c4473`): Etali's pod crash, Kefka's and Brigid's passes, stax in the pod (`engine/card-rules/stax.ts`; not modelled: Opposition Agent's flash in answer to a search, fetch lands held under it, Tax Collector's Arrest, Vexing Bauble's draw), Blue Farm in Kinnan's seat (`decks/bluefarm/`), the four cEDH pods (numbers in that row), the Sisay planner crash. What is left per deck is in its `PLAN.md` "Open".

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
