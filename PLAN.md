# Plan: step 13, cEDH decks

Step 12 was cleaned up 2026-12-06. U1, U1b, U1c, U2, U3 and U4 are done (U4's design and build notes are in git: `PLAN.md` at commit `9b787a2`); their full write-ups, with every before / after number, are in git: `PLAN.md` at commit `cc29da9` (U1c, U2, U3), `6e06a7b` (U1b step 5), `f249fb6` (U1 and U1b steps 1 to 4), and each commit message. The results per deck are in the decks' `PLAN.md`. What they left in the code: every card rule is one object in `engine/card-rules/` (`ENGINE.md` "Card rules"); a half of a card not modelled yet is a `// CHECK WHEN ANOTHER DECK PLAYS IT:` comment, fixed when a deck that needs it comes along (`/add-deck` checks them card by card).

The friends' decks (Helga, Ardyn, Teval, Thantis, DnD, Azula) are **pod-only**: no goldfish tuning, no swap tests, no card rounds for them unless the owner asks (Pontus, 2026-11-15).

## Decided by Pontus (2026-12-06), not tasks

- The app's new pages at 390 px were not checked in a browser; phones are nice to have, not a requirement.
- Gale: `decklist.txt` is the deck Pontus will build and stays the baseline until he has the cards; `lists/speed.txt` is the fastest list and the plan for it, not adopted.
- Codie's last cards and its turn-5 question stay in `decks/codie/PLAN.md`.
- Azula's pilot (B7) stays parked in `decks/azula/PLAN.md`.
- Cards not fully modelled (Kiri-Onna's enter bounce, Siren Stormtamer against Vindictive Lich) are `CHECK WHEN ANOTHER DECK PLAYS IT` comments or "Not modelled" lines in a deck's `PLAN.md`; `/add-deck` reads them when a deck plays the card.
- Where the analyzer and the viewer read a real log's line differently (U2's table, in git at `cc29da9`): kept as they are; making them agree would be a task of its own.

## Step 13: cEDH decks (Pontus, 2026-12-06)

**Why.** Pontus's group keeps creeping up in power: a "bracket 4" deck at one seat is played at 50% and at another at 60%, and that irritates people. His idea is that everyone brings 1 or 2 cEDH decks, the group plays 1 or 2 cEDH games each game night, and the other brackets (2, 3, 4) rotate. Five cEDH decks are known: Pontus's two (Sisay, Weatherlight Captain, with a 14-card sideboard, so really two lists, and a Witherbloom deck), the three decks he suggested to three friends, and a fifth friend's deck. Later Pontus wants to build his own off-meta cEDH decks and check them with the simulator.

**What is modelled, and what is not.**

- **Modelled:** combo lines found by a search or solver (as in Gale, Codie and Aesi), fast mana, rituals, tutors and free interaction as engine card rules, and the measures below.
- **Measures for a cEDH deck.** Against opponents who do nothing, a good cEDH deck often wins on turn 2 to 4, so that number alone says little. The measures are:
  - the fastest win;
  - the win with protection, meaning the turn the deck can go for it while holding 1 or 2 free or cheap answers;
  - interaction held up: per turn, the share of games with a counterspell or removal in hand and the mana for it;
  - the tutors spent before the win, and how often the deck wins without its main combo.
- **The interactive goldfish.** One opponent setting: the opponents still do nothing, but they hold cEDH answers (Force of Will, Swords to Plowshares...) drawn at a fixed rate and cast them at a win attempt. It reuses the pod's answer table (`engine/game/answers.ts`) and `winAttempt`. Its main number is how often the deck wins through a table that holds N answers. Waiting for the right moment is a plain rule: go for it when the table holds the fewest answers.
- **Stax:** at first only counted (how many stax pieces are on the battlefield by turn N). They get real effects on other decks only when the friends' decks play in the pod, and only for the pieces those decks play.
- **Not modelled:** deals, politics, table talk. The reports say so.

**Tasks** (the tiers are in "How to read this plan" below):

| Task | Model | What | Status |
|---|---|---|---|
| C1 | P | Sisay's list with its sideboard (Archidekt export), how it wins (main line and backups), what Pontus wants to learn from it. | open |
| C2 | Opus | Sisay as a goldfish deck (`/add-deck`, the full path). `decklist.txt` is the main list; the sideboard version is `lists/<name>.txt` in the same folder, so one deck with two lists. Copy the structure from Codie (solver) or Gale (kill search), whichever fits the win. The cards both lists need get engine rules; `CHECK` comments on the cards are read and fixed. | after C1 |
| C3 | Sonnet | The cEDH measures above as `diagMetrics` that any deck can use (shared code in the engine, not in Sisay's folder). | done (see the notes) |
| C4 | Opus design, Sonnet build | The interactive goldfish: an opponent setting with answers drawn at a fixed rate, cast at a win attempt; the report gives the win rate through N answers. | after C2 |
| C5 | P, then Opus | The Witherbloom deck: the same as C1 and C2. | after C4 |
| C6 | P, then Sonnet per deck | The friends' four decks as pod-only decks (`/add-deck`, the light path), then a cEDH pod. Stax pieces they play get real effects then. | after C4 |
| C8 | Sonnet | The app's rank report (Simulate, `--rank`): hovering a card's name shows its image, as on the deck page. Pontus does not know every card of the friends' lists. | open, any time |
| C9 | Opus | Check `--rank` against Pontus's play (2026-12-06): in Edgar the two altars rank 2nd and 3rd worst, and in Gale Bubbling Muck ranks 2nd worst, but in real games they are among the strongest cards. Find out why before anyone trusts the ranking for cuts. Possible causes to rule out: the AI plays the card badly or late (read `--trace` games where it is drawn early), the card's engine rule is missing a half (`CHECK` comments), or the measure itself (seen by turn 4, correlation only) cannot see a card that wins only with others. Fix the cause, or say in the report and README what the ranking cannot show. | open |
| C7 | later | Building Pontus's own cEDH decks with the simulator (compare lists, the interactive goldfish, the measures). Planned once C2 to C6 show what is useful. | — |

**C1 answers (Pontus, 2026-12-06):** the lists are `decks/sisay/decklist.txt` (Matthew Swaney's classic list, the one Pontus has proxied) and `decks/sisay/lists/swaney_new.txt` (his list since September 2026: 14 cards swapped; harder to interact with, more flexible, harder to play). The win: endless mana and endless untaps of Mount Doom (1 damage to each opponent per activation); combat counts too. More win lines may come later (a Bowmaster line). `max_turn` 10. Sisay is activated at the end of the opponents' turns (`opponents_end_step` on). Goldfish opponents never pay for Smothering Tithe; in a pod each deck decides (Rhystic Study, Esper Sentinel and Mystic Remora the same). What to learn, in this order: classic against new, which hands to keep, what to fetch first, traced games to learn the lines from. The primer Pontus has is not the rules: it names Ertai, Drana and Linvala (in neither list), and Imposter Mech copies only an opponent's creature; the cards' own text is followed.

**C2 build order** (one commit each, each passing `npm run verify -- --eco`):

| Step | What | Status |
|---|---|---|
| C2a | The skeleton: both lists, the deck registered, cards played generically. | done |
| C2b | The mana, as engine card rules: fetch lands (they find any land with one of their two basic land types; Azula plays one, pod-only, its numbers may move), the lands of the list (Ancient Tomb, Gaea's Cradle, Starting Town, Mount Doom's mana, Tarnished Citadel, Gemstone Caverns' luck counter, Forbidden Orchard), the fast mana (Mana Vault, Lotus Petal, the Moxen, Chrome Mox, Mox Diamond, Mox Amber, Mox Opal), the mana creatures (Noble and Ignoble Hierarch, Delighted Halfling, Avacyn's Pilgrim, Deathrite Shaman), and the sources that make several mana or grant mana abilities (Bloom Tender, Selvala as any colours, Kinnan's extra mana, Esika, Cryptolith Rite, Enduring Vitality, Katilda, Badgermole Cub, Relic of Legends, Shang-Chi, Loki's Scepter), the Treasure makers (Smothering Tithe, Lotho, Tataru Taru, The Cabbage Merchant). The engine's mana kinds have one mana a tap or n colourless: a kind for "n mana in any combination of colours" is new. | done |
| C2c | Sisay: her power bonus and her ability (WUBRG, at instant speed and in the end step window; the deck picks the legend through a choice hook), the fetch order as data with a setting, and the tutors (Demonic, Vampiric, Enlightened, Imperial Seal, Green Sun's Zenith, Chord of Calling, Eladamri's Call, Nature's Rhythm, Summoner's Pact, Neoform, Ranger-Captain of Eos, Formidable Speaker). | done |
| C2d | The untaps and the win: Ioreth, Marvin (all activated abilities of our other creatures: new in the engine), "as though they had haste" (Tyvar, Shang-Chi; not haste), Samut's haste, Derevi, Emiel, Teferi, Who Slows the Sunset, Formidable Speaker, Deadpool's text swap, Mount Doom's damage. The loop check asks what the board can do, not which named combo is out: two untappers that untap each other (with haste or permission), a round that makes more mana than it costs, and a third untap for Mount Doom. Three rounds are played for real, then the rest is shortcut; the damage goes through `damageOpponent`. Tests for each rule. | done (Deadpool not yet: see the notes) |
| C2e | The numbers: the second measure is the win while holding a free counterspell (`play()` and `metrics`); first numbers for both lists (3,000 games, then 16,000 for decisions), the mulligan rule from `--hands`, the regress baseline, the deck's `PLAN.md`, README. | done (the new list doesn't win yet: see the notes) |

**C2 passes before C4** (Pontus, 2026-12-06: the AI plays far from his own goldfish games, which never went past turn 6 without protection, or turn 7 holding it; get Sisay close to right first). One pass per prompt, each with a commit, `verify -- --eco`, and 300 to 500 games timed against the other decks. The yardstick: the average winning turn and the win by turn 6 and 7, with and without protection.

| Pass | What | Status |
|---|---|---|
| C2f | The early turns: trace the slow and no-win games, list the misplays, fix the biggest (seed 3: Sisay not cast from turn 3 to 8 with Command Tower and three lands; Emiel and Rhystic Study held for turns). | open |
| C2g | The second kill: Deadpool's text swap (an engine change: two permanents exchange text boxes, as Deadpool enters), sacrifice Sisay with Deadpool's text (each other player draws a card), recast her, blink Deadpool (Emiel) to swap again: with endless mana the opponents draw their libraries out. Only under a Silence effect (they would draw free interaction). The goldfish opponents' library sizes (a decked opponent counts as beaten, as for Aesi). | open |
| C2h | The kill turn: games where a win was a turn earlier (what to fetch and tutor first, which loop to go for, holding up protection for the win turn). | open |
| C2i | The new list's lines (which pieces untap Mount Doom and blink Deadpool without Derevi and Emiel: Pontus). | open |

C2b notes: new mana kinds `A3` (three of any colours, Selvala) and `+WG` (one of each, Bloom Tender, Gaea's Cradle); new hooks `onOurPermanentTappedForMana` with `extraManaWhenTapped` (Kinnan, Badgermole Cub), `grantsManaAbility` (Esika, Cryptolith Rite, Enduring Vitality, Katilda, Relic of Legends), `doesNotUntapInOurUntapStep` (Mana Vault), `isSacrificedForMana` (Lotus Petal); the rules in `engine/card-rules/mana-sources.ts`, tests in `mana-sources.test.ts` (`npm run pod -- --test`). Other decks: Edgar's Bloodstained Mire was a land that tapped for colourless and now fetches (Edgar by turn 9 41.7 -> 43.1%, by turn 10 67.7 -> 68.9%, 4,000 games, same seeds); Selvala makes any colours instead of colourless (Helga, Thantis) and Azula's Polluted Delta fetches; pods of 400 games (Helga, Thantis, Azula, Edgar): 39.0 -> 40.8, 18.0 -> 16.5, 4.5 -> 5.0, 38.0 -> 37.3%, within the noise. Left for C2c and later: Shang-Chi's mana (only for creature abilities: Sisay's), Gemstone Caverns' luck counter (Codie plays it: a change for Codie, ask first), Delighted Halfling's coloured mana for legendary spells ({C} for now), Badgermole Cub's earthbend, Tataru's and Forbidden Orchard's opponent side.

C2c notes: the rules in `engine/card-rules/tutors-onto-battlefield.ts`, tests in `tutors-onto-battlefield.test.ts` (`npm run pod -- --test`) and `decks/sisay/tests/sisay.test.ts`. New in the engine: the choice `cardToPutOntoBattlefieldFromLibrary` (default: the card we want most on the battlefield) and `costsDueAtNextUpkeep` (Summoner's Pact: paid first thing in the upkeep, or the game is lost). The deck: `fetch-order.ts` holds the two orders as data (`--set fetch_order=1` the primer's, `2` the Ioreth line first); Sisay and the X searches take the first card of the order they can find, the tutors to hand or top take it when Sisay can't fetch it herself (not out yet, or it costs her power or more). Sisay's search and the instant tutors (Vampiric, Enlightened, Eladamri's Call, Chord of Calling) are used only in the end step window; with Sisay out and a legend to find, WUBRG is kept untapped on our turn for it. Other decks: none plays these cards, so they stay IDENTICAL. Not modelled yet: Chord's convoke, Nature's Rhythm's harmonize, Ranger-Captain's sacrifice; Formidable Speaker always discards (the card we want least) for its creature. The win rate printed so far is combat only (the combo comes in C2d).

C2d notes: the rules in `engine/card-rules/untappers.ts` (Ioreth's two untaps, Formidable Speaker's, Marvin with the activated abilities of our other creatures, Tyvar and Shang-Chi's "as though they had haste" (mana abilities too, not attacks), Samut's haste, Derevi's untap as she enters and on combat damage, Emiel's blink, Teferi, Who Slows the Sunset's +1, Tyvar's +1, Mount Doom's damage), tests in `untappers.test.ts` (`npm run pod -- --test`). New in the engine: the choice `permanentsToUntap`, `mayActivateAsThoughHaste`, `abilityOfPermanent` (Marvin), and a creature with haste now taps for mana the turn it enters (it didn't before: no other deck's results moved, checked with `--regress check`). The loops are the deck's (`decks/sisay/loops.ts`): a short search on copies finds a mana round (the pieces come back as they were, with more mana) and a damage round (the same, with the opponents lower); with endless mana Sisay fetches what she can first; three damage rounds are played for real, then the rest is shortcut. The pieces' own mana is kept out of payments while a round is played, a blink only counts when the creature that enters untaps what was planned (not a tutor's enter trigger), and the loop's mana comes in the colours the pool has least of. Tests: four boards in `sisay.test.ts` (a win, a round that makes no more mana than it costs, summoning sick without and with Tyvar). First numbers (300 games, classic list): a win by turn 10 in 56.0% (37.7% with combat only after C2c, 2,000 games). Not modelled yet: Deadpool's text swap (needs a permanent's rules swapped for another's: a bigger engine change, ask first), Emiel's {G/W} counters, Shang-Chi's mana for creature abilities, Marvin copying mana abilities, Derevi tapping the opponents' permanents, Tyvar's -2, Teferi's -2 and -7. Speed: a Sisay game takes about 0.1 s (300 games in 30 to 60 s in eco mode), the search being most of it.

C2e notes: the second number is the win while holding a counterspell we could cast then (`game.ts`: Force of Will, Pact, Fierce Guardianship, Mental Misstep free; the others with the mana left); `--diag` adds the share won by the loop and the slow tail. Classic list, 500 games: win by turn 8 / 10 29.0 / 53.4%, holding a counterspell 38.4% by turn 10; 8,000 games 57.4%. The mulligan rule stays "keep 2 to 5 lands" (`--hands`: 0 or 1 land is worse than a mulligan; a pickier rule was no better). Baseline `regress_baseline/sisay.json`. A fix on the way: the loops were played again on every planner step once found, flooding the log (1,293 blinks in a game, logged runs of 16,000 games failed); now once per board, and 300 games take about 10 s (Gale 8 s, Edgar 9 s). The new list (`lists/swaney_new.txt`) has no win yet: Ioreth and Marvin alone make endless mana but can't untap Mount Doom (Ioreth's second untap is for legendary creatures), and it has no Derevi or Emiel; its kill uses cards not modelled yet (ask Pontus which line), and it runs about 20 times slower meanwhile. Runs for cEDH decks: 300 to 500 games, timed against the other decks (Pontus, 2026-12-06).

C3 notes: a deck sets `cedhMeasures: true` and adds `cedhMetrics({ winTurnOf, protectedByTurns, heldUpOnTurns, mainComboField })` (`engine/tools/diag-metrics.ts`) to its `diagMetrics`. The engine records, only in a `--diag` run (`engine/game/cedh-measures.ts`, fields on `Game`): at the first win, how many protection cards we could cast together (0, 1, 2+; free ones first, mana paid at once, Force of Will's pitch not counted twice); at the end of each of our turns, before the opponents' end step, whether we could cast one; the tutors cast before the win (a nonland spell that searches the library for a card, not a land search). Protection is a counterspell or instant removal of the pod's table, plus a table of its own for these measures only (Pact of Negation, Mental Misstep, Deflecting Swat with the commander out free; Flusterstorm, Swan Song, Force of Negation and Mindbreak Trap at their mana on our turn, Veil of Summer, Silence, An Offer You Can't Refuse): the pod doesn't cast those yet (C4). The first win now goes through `recordFirstWin` everywhere (the engine's three places, Aesi and Mike; Codie moves its win a turn on, as before): every deck IDENTICAL. Sisay's second number is unchanged (its own counterspell check). Sisay classic, 300 games: fastest win turn 5; win by turn 8 / 10 holding 1+ protection 18.7 / 43.3%, 2+ 7.3 / 23.3%; interaction held up at the end of turns 2 / 4 / 6: 29 / 58 / 72% of the games going on; 1.97 tutors cast before a win; no win without the loop. Same speed (300 games in 12 s).

Notes:

- Start with Sisay's main list; the sideboard list goes in the same task because it is the same deck. Its 14 cards need rules too, so the two lists can be compared with `--compare`.
- Each new card rule must leave the other decks IDENTICAL, or report before / after (the rules below).

## Order

C1 (Pontus), then C2, C3 and C4, then C5 and C6. C8 and C9 are separate from cEDH and can be done any time; C9 before any cut is chosen from a ranking.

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
