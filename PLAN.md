# Plan: step 12, a heavier engine, one board, missing cards and the app's missing commands

Written 2026-11-24, cleaned up 2026-12-02. The full write-ups of the done tasks are in git: U1 and U1b steps 1 to 4 in `PLAN.md` at commit `f249fb6`, U1b step 5 (5a to 5e, with every before / after number) at commit `6e06a7b`, and in each commit message. Step 11 is `PLAN.md` at commit `29f352e`, the steps before it are in `ROADMAP.md`.

Still waiting on Pontus from earlier steps: whether to adopt `decks/gale/lists/speed.txt` (step 10), and the answer from Codie's creator on how often he wins by turn 5 (T3).

The friends' decks (Helga, Ardyn, Teval, Thantis, DnD, Azula) are **pod-only**: no goldfish tuning, no swap tests, no card rounds for them unless the owner asks (Pontus, 2026-11-15).

## Order

| # | Task | What | Model | Status |
|---|---|---|---|---|
| 1 | U1 | Card rules out of the big deck files, the engine's big files split | Opus 5.5 | Done 2026-11-25 (`fdae0c3`..`9d81efb`) |
| 1b | U1b | Every card's rules in the engine, each card doing what its text says (steps 1 to 5e) | Opus 5.5 | Done 2026-12-02 (`07b7177`..`6e06a7b`) |
| 1c | [U1c](#u1c-no-card-rules-left-in-the-decks) | No card rules left in the decks | Opus 5.5 | Done 2026-12-03 |
| 1c.1 | [U1c task 1](#the-tasks-left) | Mike: its cards and abilities | Opus 5.5 | Done 2026-12-02 |
| 1c.2 | U1c task 2 | Suspend in the engine (Codie, Aesi), Codie's Brainstorm and Stock Up | Opus 5.5 | Done 2026-12-02 |
| 1c.3 | U1c task 3 | Edgar's cards | Opus 5.5 | Done 2026-12-02 |
| 1c.4 | U1c task 4 | Aesi's cards | Opus 5.5 | Done 2026-12-02 |
| 1c.5 | U1c task 5 | Aesi's abilities | Opus 5.5 | Done 2026-12-02 |
| 1c.6 | U1c task 6 | Meren's abilities | Opus 5.5 | Done 2026-12-02 |
| 1c.7 | U1c task 7 | Gale, Teval and Azula's last three, Meren's leftovers | Opus 5.5 | Done 2026-12-03 |
| 1c.7b | [U1c task 7b](#the-tasks-left) | The card rules the closing grep found; close U1c | Opus 5.5 | Done 2026-12-03 |
| 1c.8 | U1c task 8 | Re-record every baseline U1c changed, and the pod run (P approves) | any | Done 2026-12-03 |
| 2 | [U2](#u2-one-board-not-two-sonnet-55) | One board, not two (the analyzer's and the viewer's) | Sonnet 5.5 | Done 2026-12-03 |
| 3 | [U3](#u3-the-cards-not-modelled-yet) | The cards not modelled yet: Edgar, Aesi, Gale, then Codie | Opus 5.5 | |
| 4 | [U4](#u4-the-app-the-commands-it-is-missing-editing-lists-a-cards-print) | The app: missing commands, editing lists, a card's print | Opus 5.5 design, Sonnet 5.5 build | |

U2 is done (one log board in `shared/game-log-board.ts`). U3 comes after U1c, so its new card rules go straight into `engine/card-rules/`. U4 comes last.

What U1 and U1b left: every card rule is one object in `engine/card-rules/` (`ENGINE.md` "Card rules": the hooks, the choices, the rules a card rule follows). A half of a card not modelled yet is a `// CHECK WHEN ANOTHER DECK PLAYS IT:` comment (100 on 2026-12-02); they are fixed when a deck that needs them comes along (the `/add-deck` skill checks them card by card), not chased one by one.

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
- When a task is done, set its status in the table above and add one short line under it: what was built and what the next task must know. Long write-ups go in the commit message.

---

## U1c. No card rules left in the decks

Opus 5.5. U1b's last goal: the decks only decide, they never make a card do what its text says. On 2026-12-02 the decks still compared card names in about 146 places in 28 files (`grep -rn "card.name === \|name === '" decks --include=*.ts`, leaving out tests, candidates, Gale's kill search and Codie's solver). Most are strategy, which stays; some are rules (Meren's `onAttack` makes Avenger of the Fallen's mobilize Warriors; Helga's `resolveOther` still has a case for Explore, which the engine already resolves).

**The sort (2026-12-02).** Strategy, which stays: trigger orders, card values and tutor priorities, which creature attacks or stays home (Vnwxt without the Hand, Spore Frog), Gale's kill search, Codie's solver, Azula's combos, Aesi's loop planner (`loops.ts`, `land-drops.ts`), DnD's blink values and its Ephemerate shield, Edgar's choice of when to make Yahenni or the Pontiff indestructible, Sam & Frodo's sacrifice values. Goldfish stand-ins, which stay and are named as such: Meren's and Edgar's crackback, Codie's flat Mana Drain, Aesi's Eternal Dominion copies as a win and its one-token Snake army.

### The tasks left

Each task is a natural break: it ends with its commits made and its before / after numbers reported (in the commit message and the Done list below). The baselines are re-recorded once, in task 8 (Pontus, 2026-12-02), so until then `verify` reports the decks U1c changed as differing: a task checks that only the decks it touched (and those listed as differing below) differ, and that everything else passes. A task moves the card rules to `engine/card-rules/` with a test for each card; the deck keeps the choice of when to use a card (a candidate calls `activateAbility` or a `GameCore` method), the engine gets what it does. Sizes: S about a third of a session, M about half, L most of one.

1. ~~**Mike (M).**~~ Done. Living Conundrum's base 10/10 with flying and vigilance while the library is empty; Wizard Class's level (set on entering, and its level-ups: a level is not a counter, so not through `addCounters`, which a doubler doubles); Jace's starting loyalty (`startingLoyalty`) and its +1; Harmonized Trio, Spectral Sailor, Strix Lookout, Ormos's draw five and Folio of Fancies as `activatedAbilities`; Treasure Cruise's delve (`actions.ts`, `candidates.ts`, `game.ts`).
2. ~~**Suspend and Codie (S).**~~ Done. One engine suspend (a card exiled with time counters, cast free when the last one goes): Codie's Profane Tutor and Aesi's Search for Tomorrow use it. Codie's own Brainstorm and Stock Up (`spells.ts`) become the engine's rules, with a choice for the cards put back if Codie's solver needs its own.
3. ~~**Edgar (M).**~~ Done. The Vampire anthems (the lords, Vanquisher's Banner, Lord of Lineage's +2/+2) as `powerAndToughnessBonus`; Eldrazi Monument (+1/+1, flying, indestructible, its upkeep sacrifice); Twilight Prophet; Sorin's +1 (a loyalty ability); Black Market Connections (its modes a choice). Edgar's own `powerBonus`, `toughnessBonus` and `evasive` go.
4. ~~**Aesi's cards (M).**~~ Done (the ability-cost reducers moved to task 5, with the abilities they reduce). Azusa's Many Journeys (chapters), Invasion of Zendikar (two basics as it enters; defeated, Awakened Skyclave), Into the Wilds, Case of the Locked Hothouse solved at the end step, the ability-cost reducers (Biomancer's Familiar, Training Grounds, Heartstone: `reducesAbilityCostOf`), Fabled Passage's untapped basic. Aesi's loop planner (`loops.ts`, `land-drops.ts`) keeps its own model of these cards.
5. ~~**Aesi's abilities (L).**~~ Done. The ability-cost reducers first (Biomancer's Familiar, Training Grounds, Heartstone as `reducesAbilityCostOf`, with "can't reduce to less than one mana" in `manaCostNow`; Aesi's `abilityCost` and `REDUCERS` go), then Moonfolk bounce, Meloku, Patron's offering, Fertile Footsteps, Beanstalk Giant, casting from the top (the solved Case), Demolition Field, Loot's dig, Dokai, Myriad Landscape, the Zeniths on ourselves, Uyo's copies (`actions.ts`, `candidates.ts`, `game.ts`). The hardest: Aesi's planner calls these, so keep its results IDENTICAL where the card did what its text says.
6. ~~**Meren's abilities (M).**~~ Done. Fauna Shaman, Liliana's exhaust, Grist (cast and abilities), Insidious Fungus, Grim Backwoods, the Priest, Wight's land search, evoke, Eldritch Evolution, Saw in Half, Woe Strider's escape (`actions.ts`).
7. **The last three, and close U1c (S).** Syr Konrad's mill (Gale), Phyrexian Reclamation (Teval), an X spell's X paid by Azula's deck. Also three of Meren's left over from task 6: Victimize's sacrifice (`decks/meren/actions.ts`), Skull Prophet's mill and Reassembling Skeleton's return (`candidates.ts`). Then grep the decks again (`game.pay(` and card names in `game.ts`, `actions.ts`, `candidates.ts`), update `ENGINE.md` "Cards still handled outside `card-rules/`", and set U1c done.
7b. **What the closing grep found (M).** Done. Edgar's Corrupted Conviction and Diabolic Intent (`castWithSacrifice`: an `additionalCost`, `SACRIFICE_A_CREATURE`), Beseech the Mirror (`castBeseechTheMirror`), Yahenni's and Pitiless Pontiff's indestructible abilities (`EdgarGame.makeIndestructible`); Pippin's +3/+3 and haste (`decks/samfrodo/combat.ts`); Gale's Duskmantle Guildmage and Riverchurn Monument (`kill-play.ts`) and `castSelfCounter` (Gale's kill misses must stay 0). Then update `ENGINE.md` and set U1c done.
8. **Re-record (S, after P).** Done 2026-12-03 (Pontus approved): gale, meren, samfrodo, aesi, mike, edgar and `pod.txt`; `verify --full` VERIFY OK. Every baseline U1c changed and the saved pod run, in one go. Differing so far: Meren (33 of 600 regress seeds), Sam & Frodo (3), Mike (38, and its saved log), Edgar (183), Aesi (41), Gale (4; `original.txt` 3, `proposed.txt` 1), the pod run. No code change.

### Done

Done 2026-12-02: Helga and Teval (Helga's dead Explore case; Teval's own `onEnter`, `onDies`, `upkeep`, `endStep`, `onLandEnter` and `onAttack` ran only part of the engine's dispatchers, so its other cards' enter, death and end step triggers never ran: now the engine's defaults; Teval and Helga 4,000 games IDENTICAL, pod Meren, Helga, Edgar, Teval within 0.3 points). Sam & Frodo (Rapacious Guest's leave trigger and the removal on it, `removeOwnPermanentWithSpell`; the deck's copies of Cultivate and Farseek; Frodo, the Ring (`engine/card-rules/the-ring.ts`), Meriadoc's and Rapacious Guest's Food and Gollum's drain are engine rules, the deck's combat calls the attack and combat damage dispatchers; `GameCore.recordCombatHit`: 3 of 600 regress seeds differ, 4,000 games average 9.68 both, pod within the noise). Meren (Avenger of the Fallen's mobilize with a delayed sacrifice, Wight of the Reliquary's and Fiend Artisan's bonus, Ophiomancer's Snake in each upkeep; Meren's own `onAttack` and `powerBonus` are gone, so its other cards' attack triggers and static bonuses now count: 1 of 600 regress seeds differs, 4,000 games average 9.30 both, pod within the noise). Mike, task 1: Living Conundrum's 10/10 with flying and vigilance, Wizard Class's levels (no longer through `addCounters`), Jace's loyalty and its +1 and -8 (`millsOurselves`), Spectral Sailor, Strix Lookout, Shielded Aether Thief, Roil Cartographer, Commander's Sphere, Folio of Fancies (`xForFolio`), Ormos (`cardsToDiscardForOrmos`), Harmonized Trio's prepare and Treasure Cruise's delve (`castWithDelve`) are engine rules; `decks/mike/actions.ts` is gone; Mike's own `onEnter`, `onDies` and `onLandEnter` ran only part of the engine's dispatchers and are gone. 38 of 600 regress seeds differ, 4,000 games average 8.98 to 8.97; pod Mike, Codie, Azula, DnD within the noise (Mike 33.3 to 33.2%). Suspend, task 2: one engine suspend (`engine/game/suspend.ts`: the cost and time counters read from the card, `GameCore.suspend`, the time counters come off in `upkeepTriggersOfTheGame`, the card is cast free from exile like rebound: `castFromExileForFree`) for Codie's Profane Tutor and Aesi's Search for Tomorrow; Codie's own Brainstorm and Stock Up were the engine's rules again (its solver keeps its model of them). Codie and Aesi IDENTICAL. Edgar, task 3: `engine/card-rules/anthems.ts` (the Vampire lords, Stromkirk Captain's first strike, Vanquisher's Banner's +1/+1 and draw, Eldrazi Monument, Oketra's Monument, Twilight Prophet with the city's blessing, Black Market Connections at the first main phase with `blackMarketModes`, Sorin's first +1 as a loyalty ability), Edgar Markov's eminence (the hook `eminenceOnWeCastSpell`, from the command zone too), Lord of Lineage's +2/+2. Edgar's own anthems, `powerBonus`, `evasive`, `effectiveCost`, `castPerm` and upkeep cards are gone. 125 of 600 regress seeds differ (Sorin and Black Market Connections now act in the main phase, the eminence counts every Vampire spell cast): 4,000 games by turn 10 67.7 to 66.6%, average 9.94 to 9.98; pod Edgar, Ardyn, Thantis, Meren within the noise (Edgar 29.0 to 31.0%). Aesi's cards, task 4: `engine/card-rules/battles.ts` (Invasion of Zendikar's defense and two basics, `defeatBattle` casting Awakened Skyclave, `frontFaceOf` in `GameCore.putCard`; Azusa's Many Journeys; Into the Wilds with `putLandFromLibrary`), Case of the Locked Hothouse solved at the end step, Fabled Passage's untapped basic with four lands (`wildsBasicEntersTapped`, the engine's own Evolving Wilds play too). Aesi's own `upkeep`, `endStep` and `endTurn` ran only part of the engine's and now call it. Aesi IDENTICAL (600 regress seeds), the pod Gale, Meren, Sam & Frodo, Aesi, Edgar IDENTICAL; Helga 4,000 games average 10.49 to 10.48 (Fabled Passage). Aesi's abilities, task 5: the reducers, the Moonfolk (`card-rules/moonfolk.ts`), Patron's offering, adventures, casting from the top, Demolition Field, Loot, Dokai, Myriad Landscape, Blue Sun's Zenith on ourselves and Uyo's copies are engine rules; tests in `card-rules/activated-ability-cards.test.ts`. Two rules fixes change Aesi (41 of 600 regress seeds): Demolition Field and Myriad Landscape no longer pay their own ability with their own mana (23 seeds), and Uyo's copy of a kicked Grow from the Ashes is kicked (18). Aesi 4,000 games by turn 10 90.1 to 90.3%, average 8.47 to 8.48; pod Gale, Meren, Sam & Frodo, Aesi, Edgar within the noise (Aesi 20.0 to 18.0%). Meren's abilities, task 6: Fauna Shaman, Liliana's exhaust (`isExhaust`), Grist (a planeswalker with loyalty, all three abilities), Insidious Fungus, Grim Backwoods, the Priest, Wight's search, evoke and escape (`engine/game/alternative-casts.ts`), Eldritch Evolution and Saw in Half (`card-rules/creature-spells.ts`) are engine rules. What the cards now do that the deck's code didn't: Liliana's exhaust is per permanent (not once a game), Saw in Half halves toughness too and the halving stays, the Priest makes each opponent sacrifice a creature (a pod), Grist repeats its +1 on a milled Insect, Fungus's land triggers landfall, evoke and escape are casts. 2 more of 600 regress seeds differ (363: Saw in Half; 419: Liliana); Meren 4,000 games by turn 10 79.6% both, average 9.30 both; pod Gale, Meren, Sam & Frodo, Aesi, Edgar within the noise (Meren 21.0 to 21.0%). The last three and Meren's leftovers, task 7: Syr Konrad's mill (Gale routes `millEachOpponent` through its opponents), Phyrexian Reclamation, Victimize (sacrifices as it resolves, so the creature sacrificed can't be one it returns), Village Rites' sacrifice, Skull Prophet and Reassembling Skeleton are engine rules; an X spell cast with `castInstantOrSorceryWithX` resolves and is copied with its X, and Azula's deck no longer pays it; `decks/meren/actions.ts` is gone. Gale, Codie IDENTICAL; Meren 30 more seeds differ (33 in all), 4,000 games by turn 10 79.6 to 79.7%, average 9.30 to 9.31; pods of 400 within the noise (Meren 22.8 to 22.5%, with Teval and Thantis 32.0 to 33.8%; Teval 33.3 to 32.0%; Azula 7.0 to 7.3%). Found, not new: 28 of 400 games of the pod Mike, Codie, Azula, DnD crash in `planBestOption` (`engine/game/planner.ts:165`), before and after task 7. (Fixed 2026-12-03: Mike's Wash Out counted the opponents' permanents only in the real game (`inArena`), so the planner's copies listed fewer plays; it now asks `isPodGame`.) The closing grep's rules, task 7b: Corrupted Conviction, Diabolic Intent and Beseech the Mirror (its bargain and free cast), Yahenni's and Pitiless Pontiff's abilities (the pod's shield activates them), Pippin's pump, Duskmantle Guildmage, Riverchurn Monument and what our counterspells give on our own spell are engine rules. Found and fixed: **Corrupted Conviction drew nothing and Diabolic Intent searched for nothing** (Edgar sacrificed a creature for no effect). A bargained Beseech now casts the card for real (cast triggers, an instant or sorcery resolves), An Offer You Can't Refuse on our own spell gives two real Treasures also outside a kill line, and Yahenni can't sacrifice itself. Edgar 4,000 games by turn 10 66.6 to 68.3%, average 9.98 to 9.92 (all of it the two spells: without their effects 66.8%, 9.98); Sam & Frodo the same (73.3%, 9.68); Gale by turn 8 69.5% both, average 7.14 both, 0 kill misses (its differing seeds are all the Treasures); pod Gale, Meren, Sam & Frodo, Aesi, Edgar of 400 within the noise (Edgar 13.3 to 13.5%). U1c is done.

## U2. One board, not two (Sonnet 5.5)

Done 2026-12-03. The one board is `shared/game-log-board.ts`; the analyzer's `Board` (`engine/tools/log-board.ts`) is a layer on it. The viewer and `npm run logs` already used the shared board (`logs` only took the line parser from `log-board.ts`). The shared board's rules did not change: the engine replays every simulated log through them, so a change there changes the logs.

Only the analyzer has: the stack, the draw order, summoning sickness, flipped cards, the lands played from hand, the attack flag, the floating mana estimate, commander casts, trackers (`logTrackers`), `logSacOnTap` and the Game it builds for the kill finder. Only the viewer has: life, player counters, the event's mana pool, token faces, more than one player and the text of a board.

Where the two read the same line of a real log differently (kept as they were; making them agree would be a change of its own):

| Line | Analyzer | Viewer and `logs` |
|---|---|---|
| An instant or sorcery to the battlefield | onto the stack; Dark Ritual, High Tide and the like count when it leaves | a permanent |
| A permanent leaves, two of that name | the first one | an untapped one first |
| A token leaves the battlefield | gone | in the zone the line names |
| From `miscCards` | a tracker, or a token if to the battlefield; else ignored | whatever the line says |
| To `opponentsCards` | the card stays where it was | the card is gone |
| A counter line | any kind, every permanent of that name, trackers, Dark Ritual's floating mana | +1/+1 only, one permanent |

## U3. The cards not modelled yet

Opus 5.5; a single card with a clear rule may go to Sonnet 5.5. From the decks' `PLAN.md` "Open" and "Simulation rules" lists, only cards in a current list (`decklist.txt` or `lists/proposed.txt`, checked 2026-11-24). Each card is a rule in `engine/card-rules/` (with a `CHECK` comment for what it leaves out), the deck's choice of when to use it in its folder. Each card gets a test. After each deck: 4,000 games on the same seeds before / after (16,000 when the change is near the noise line), a line in the deck's `PLAN.md`, and ask before re-recording its baseline.

1. **Edgar** (William's deck: model the cards, no swap proposals): Master of Dark Rites' mana, Cabal Coffers and Urborg (today Coffers is a land that makes {B}); in the pod, its removal in `engine/game/answers.ts` (Feed the Swarm, New Blood, Kindred Dominance, Saw in Half; in a goldfish game they stay held). Culling the Weak and Songs of the Damned only if a line uses them.
2. **Aesi:** Haru-Onna returning to the hand when a Spirit is cast without Omniscience, Familiar's adapt, PuPu UFO's Town ability. (Likeness of the Seeker is no longer in a list: drop it from Aesi's "Open".)
3. **Gale:** Mana Sculpt's mana (in every Gale list). The kill search counts it, so add kill tests first; kill misses stay 0 (the regress checks them).
4. **Pod:** Siren Stormtamer's "targets you" half (`POD_PLAN.md`), with a pod test.
5. **Thantis:** Black Market (played generically today).
6. **Codie** (last; Pontus said on 2026-11-18 each is worth about a point at most): Narset's Reversal, Bring to Light, Spelltwine, Scapeshift, Splendid Reclamation, Bala Ged Recovery, and the lands Field of the Dead, Mistrise Village and Vesuva. (Crop Rotation works since U1b step 4, Mana Drain since step 5a.) After the first three or four, report the gain; if it stays within noise, ask Pontus whether to go on.

## U4. The app: the commands it is missing, editing lists, a card's print

Opus 5.5 design, then Sonnet 5.5. Roadmap step 4 lists what is still only on the command line: `--rank`, `--cut`, `--hands`, `--analyze`, editing lists, and picking the print of a card for its image.

1. **Design (Opus 5.5), then P:** where each one goes in the page (for example: the Simulate page gets a mode for rank, cut and hands; the Games page analyzes a deck's real log; the Decks page edits lists and picks prints), the API shapes in `app/api-types.ts`, and the order. Write it here and let Pontus approve it before building.
2. **Build (Sonnet 5.5), one feature per commit**, each with server tests (`npm run app -- --test`) and page tests (`ng test`), `ng build` passing, checked at phone width:
   - `--hands` and `--rank` (tables, like the report tables).
   - `--cut` (a cut test runs only when Pontus names the cards; the page only makes it easier to run).
   - `--analyze` of a real log, linked to the viewer at the turns it flags.
   - Editing lists: save as a new list in `lists/` or over an existing test list; never re-sort (the order deals the hands); never overwrite `decklist.txt` (the built deck) or `lists/proposed.txt` without asking in the page.
   - A card's print: the list of prints from Scryfall's search (not in the bulk data), and the choice kept in the decklist file in a form Archidekt imports (the design says which).
3. Update `README.md` and roadmap step 4's "Left for later" when done.
