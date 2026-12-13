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

**What is modelled.** Combo lines found by a search or solver, fast mana, rituals, tutors and free interaction as engine card rules; the cEDH measures (`--diag`: the fastest win, the win holding protection, interaction held up, tutors spent); the interactive goldfish (opponents who hold the playgroup's answers and cast them at a win attempt, `engine/game/goldfish-answers.ts`); the pod, where the decks play each other. Stax pieces get real effects only for the pieces the five decks play (task 5). **Not modelled:** deals, politics, table talk.

## Tasks

| # | Task | Model | What | Status |
|---|---|---|---|---|
| 1 | Etali's pod crash | Sonnet | One game of `npm run pod -- etali kefka kinnan sisay -n 200` (seed 135) is skipped with "not in list: Worldly Tutor" from `decks/etali/candidates.ts` (around line 116: a hand candidate's action casts a card that has left the hand by then). Reproduce with that seed, find why the card left the hand, fix it (in the deck if it is the deck's, in the engine if a shared path), add a test. 30 min. | done 2026-12-12: the check for "mana cards, then Etali" left Lion's Eye Diamond counting for Mox Opal, so the Diamond threw the hand away and Etali couldn't be paid |
| 2 | Kefka's pass | Opus | Pontus (2026-12-09): wins around turn 4-5; the sim wins 21.5% by turn 5 and 48% by turn 7. (1) Trace the slow games: tutors to Thassa's Oracle + Consultation / Tainted Pact from turn 2-3, fast mana first. (2) Win line 2: Underworld Breach + Lion's Eye Diamond + Brain Freeze (or the self-mill into Oracle); win line 3: Vivi Ornitier's damage with the Breach loop. (3) Kefka's discards against real pod hands; Harmonic Prodigy; the draw engines (Rhystic Study, Mystic Remora, Necropotence (not modelled yet), Faerie Mastermind, The One Ring: Kefka only needs to activate it). (4) Underworld Breach's escape in the engine, then Etali uses it too. | **Starts:** now. **Split points:** (a) the slow games and small fixes; (b) Underworld Breach's escape in the engine, then Breach + Lion's Eye Diamond + Brain Freeze (Etali moves: report it); (c) Vivi Ornitier, Necropotence and the draw engines; (d) Kefka in the pods. **Parallel:** Brigid (task 3) from now, in its own worktree. Part (a) done 2026-12-13: by turn 6 41.6% -> 45.2%. Part (b) done 2026-12-13: Breach's escape and storm in the engine, the loop in `decks/kefka/breach-loop.ts`; goldfish by turn 10 88.4% -> 91.6%, pod within noise (Kefka out first in 65% of pod games: part d). Numbers in decks/kefka/PLAN.md. Part (d) first step done 2026-12-13: the combo no longer waits for the opponents' hands (pod 1,000 games 22.9% -> 25.0%); "out first" fixed (only a player out before the round the game ended); the cEDH decks' combo pieces are countered as they are cast (`podComboPieces`, +50 weight; Sisay's pieces are not cast, so it stays on top). (c) done (2026-12-13): Vivi Ornitier's mana, Necropotence, Storm-Kiln Artist (already the engine's) and Samut's split second (engine `hasSplitSecond`), all within noise in goldfish and pod (this pod holds few counterspells). |
| 3 | Brigid's pass | Opus | Pontus (2026-12-09): the list is from a cEDH video where it won on turn 4; the sim has endless mana by turn 5 in 28.7% of games. (1) Trace the slow games: Brigid's flip timing, the dorks, Gaea's Cradle (and Crop Rotation), the creature count the loops need; a mulligan rule. (2) The tutors and untappers: Ranger of Eos and Recruiter of the Guard have engine rules now; Stoneforge Mystic, Eladamri's Call, Enlightened Tutor's targets, and Quirion Ranger, Scryb Ranger, Seedcradle Witch, Wirewood Symbiote, Flash Thompson. (3) About 20% of the games have endless mana and no Ballista: Staff of Domination's draw, Duskwatch Recruiter, Finale. (4) Protection on the combo turn in the pod: Grand Abolisher, Voice of Victory, Silence, Orim's Chant and Veil of Summer have engine rules now (`engine/card-rules/protection.ts`); Brigid's AI must cast them before going for the win; Ranger-Captain of Eos's sacrifice is not modelled yet. | open |
| 4 | Kinnan's pass | Opus | Pontus (2026-12-09): wins around turn 3-4 against no interaction; the sim averages turn 8. (1) The win rule: the primer's Pili-Pala + Biomancer's Familiar loop does not work by the cards' text (Pili-Pala is untapped for mana, so Kinnan never triggers); the first pass uses Deadeye Navigator + Great Oak Guardian. Pontus asks his friend which lines the deck really uses, then they are modelled. (2) Finale of Devastation (X >= 10, the rule Brigid's pass wrote) and the clone backups: the clones (Clever Impersonator, Phantasmal Image, Flesh Duplicate, Gigantoplasm) now copy our creature with the best enter trigger (`engine/card-rules/copies.ts`); Kinnan needs them to copy the missing piece of a combo. Seedborn Muse, Nyxbloom Ancient. (3) Speed: trace the slow games; Kinnan first, then dorks; a mulligan rule as the primer says (2+ mana sources and Kinnan on turn 1-2). | waits for Pontus's go: the friend may bring another deck |
| 5 | Stax in the pod | Opus | Stax and the opponents' triggers in the pod, for the pieces the five decks play: Drannith Magistrate (Sisay, Etali and Brigid's commander casts), Vexing Bauble (free spells: Etali's casts, Force of Will), Opposition Agent, Defense Grid, Tax Collector, Collector Ouphe, Damping Sphere, Root Maze, Soulless Jailer, Void Winnower (and the Kinnan sideboard's Trinisphere, Thorn of Amethyst); and the triggers on another player's spells and draws in a pod (Lotho, The Queen of Dale, Esper Sentinel, Mystic Remora, Smothering Tithe: today goldfish settings or not seen in a pod). Each rule a test; every non-cEDH deck IDENTICAL. (Grand Abolisher and Voice of Victory are done: protection.ts.) | open |
| 6 | The cEDH pods | Opus | Run each pod, with the win share, the average win turn, the first one out, the win attempts stopped and the interaction cast: (1) Sisay, Brigid, Etali, Kinnan (the pod Pontus is most likely to play, about 2026-12-20, Pontus 2026-12-13); (2) Sisay, Kefka, Kinnan, Etali; (3) Sisay, Brigid, Kefka, Kinnan; (4) Brigid, Kefka, Etali, Kinnan. Sisay with both lists where it matters. | after tasks 2 to 5 |
| 7 | Card images in the rank report | Sonnet | The app's rank report (Simulate, `--rank`): hovering a card's name shows its image, as on the deck page. Pontus does not know every card of the friends' lists. | open, any time |
| 8 | Check `--rank` against real play | Opus | Pontus (2026-12-06): in Edgar the two altars rank 2nd and 3rd worst, and in Gale Bubbling Muck ranks 2nd worst, but in real games they are among the strongest cards. Find out why before anyone trusts the ranking for cuts. Causes to rule out: the AI plays the card badly or late (read `--trace` games where it is drawn early), the card's rule is missing a half (`CHECK` comments), or the measure itself (seen by turn 4, correlation only) cannot see a card that wins only with others. Fix the cause, or say in the report and README what the ranking cannot show. Before any cut is chosen from a ranking. | open, any time |
| 9 | Pontus's own cEDH decks | later | Building them with the simulator (compare lists, the interactive goldfish, the measures). Planned once tasks 2 to 6 show what is useful. | later |

## Order

Kefka (2), then Brigid (3), one deck per prompt. Kinnan (4) waits: its player is choosing between Kinnan, the top cEDH Blue Farm list and a Magda deck (Pontus, 2026-12-13); a new deck goes in with `/add-deck`. Then 5 (stax); then 6 (the pods) last. The first cEDH game night is in about a week (Pontus, 2026-12-13). Tasks 7 and 8 are separate from cEDH and can be done any time; 8 before any cut is chosen from a ranking.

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
