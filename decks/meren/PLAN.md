# Meren of Clan Nel Toth: deck plan

Golgari reanimator, bracket 2–3. The aim is a consistent deck that's fun to play: slower than Gale, winning with Gray Merchant / Lotleth Giant drains and combat. Run it with `npm run sim -- meren` (see the root README). Engine notes: the root `PLAN.md`.

## Files

- `cards.ts`: the card names and facts about them. `game.ts`: `MerenGame` (state, win check, turn steps, combat, tutors). `triggers.ts`: enter and death triggers in Meren's order (Puppeteer Clique, Sepulchral Primordial, the edicts with D'Ghor Bloodletter's mode, persist, Decode Transmissions, Deadly Brew, Dina's Guidance, Studious First-Year, Vindictive Lich and Junji are engine card rules: U1b step 5a, 2026-11-30; Meren picks the edict's sacrifice, D'Ghor's mode, Dina's Guidance's zone and Junji's mode and creature: `chooseMode`, `creatureCardToReturn`, scored in `junji.ts`). `candidates.ts`: what the AI may do now, with a score. `actions.ts`: what the abilities and spells do. The free sacrifice outlets (Viscera Seer, Umbral Collar Zealot, Woe Strider, Carrion Feeder, Yahenni), Vampiric Rites and Sakura-Tribe Elder are engine card rules (`engine/card-rules/abilities.ts`, U1b step 5a, 2026-11-29); Meren picks what they sacrifice. Before, a free outlet only sacrificed; now it also scries, surveils or grows as the card says: 86 of 600 regress seeds changed, 4,000 games win by turn 10 80.0 → 80.7%, average turn 9.32 → 9.29; the pod (Gale, Meren, Sam & Frodo, Aesi, Edgar, 400 games) 22.5 → 24.0%, all within noise; the baseline was re-recorded. `index.ts`: deck registration and --diag / --hands measures. `mulligan.ts`, `config.ts`, `tests/`.

## How the deck wins (Pontus's primer)

- Meren and other reanimation are value engines for a big tempo swing.
- Main kill: Gray Merchant of Asphodel (each opponent loses life equal to your devotion to black). Lotleth Giant hits one opponent for the number of creature cards in your graveyard.
- Twilight Diviner doubles both (a token copy of a creature that enters from a graveyard). Saw in Half on your own Gray Merchant gives two copies.
- Forced sacrifice as board control, where it's value for you and bad for opponents.

## Simulation rules (agreed 2026-11-04)

- **Win:** 2 opponents dead, or 100+ damage dealt in total. The table also shows when the first opponent dies.
- **Opponents have no creatures.** Edicts and removal only count for what they do for you (feeding Meren, death triggers). A creature stolen from an opponent's graveyard (Breach the Multiverse, Puppeteer Clique, Sepulchral Primordial, Junji) is a vanilla 5/5 token.
- **Your life counts:** you start at 40, self-damage (Phyrexian Arena, Infernal Grasp, Diresight, Decode Transmissions, Grim Servant...) and life gain (Gray Merchant, Disciple of Bolas, Vampiric Rites) count, and you lose at 0.
- **Combat:** flyers always connect. Of the other attackers, opponents block half (rounded down), the biggest ones. Crackback: attacking with nothing left home costs you as much life as you dealt; each untapped creature kept home cuts that by a third (confirmed 2026-11-04). Spore Frog never attacks; if it's out, everything else may attack and it's sacrificed before your next turn (no crackback). If attacking with everything wins, the AI always does it. Otherwise it picks the biggest attack that keeps you above 10 life.
- **Logs:** the Archidekt "Start Your Engines!" tracker is Meren's experience counter (this deck only); tokens from the misc zone are yours ("Demon" = a stolen 5/5).

## Results so far (decklist.txt as given)

With the turn planner (2026-11-04), 3,000 games: win by turn 8 / 9 / 10 / 12: **18.2 / 44.3 / 71.2 / 94.4%**, average turn 9.6. First opponent dead by turn 9: 77.5%. The AI never died in 2,000 games (average life at the win: 83, lowest 8).

Before the planner: 11.3 / 35.1 / 64.0 / 92.4%, average 9.9. The planner is worth about 7 points by turn 10. It makes runs about 10 times slower (11 s per 3,000 games), which is still fast.

Your logged game (won turn 9, `logs/game1_t9_gray_merchant.txt`): the AI with the same draws also wins on turn 9 (turn 10 before the planner).

## Card ranking and cut tests (2026-11-04, before the planner)

Ranking: 6,000 games. It shows how much sooner you win when you've seen the card by turn 4. This is correlation, not proof. Your Removal and Protection sections aren't judged (interaction does nothing against goldfish opponents, like Gale's counterspells), except Saw in Half, which is a combo piece here.

- **Best:** Sol Ring (+0.96 turns), Liliana the Repentant (+0.68), Grist (+0.63), Sakura-Tribe Elder (+0.63), Phyrexian Arena (+0.40), Priest of Forgotten Gods (+0.37), Satyr Wayfinder (+0.36), Llanowar Elves (+0.30), Fauna Shaman (+0.30), Buried Alive (+0.26). The speed comes from mana and from filling the graveyard.
- **Worst:** Timeless Witness (−0.46), Eternal Witness (−0.39), Junji (−0.26), Morbid Opportunist (−0.26), Garruk's Packleader, Village Rites, Decode Transmissions, Puppeteer Clique, Songs of the Damned (−0.22 each).

Cut test: each of those nine replaced by a Swamp, 5,000 games, noise about ±2 points.

| Cut → Swamp | Win by T8 | by T10 | by T12 |
|---|---|---|---|
| Timeless Witness | +1.7 | +1.8 | +0.7 |
| Eternal Witness | +1.2 | +2.2 | +0.1 |
| Junji | +1.2 | +1.6 | −0.4 |
| Morbid Opportunist | +1.4 | +0.7 | +0.4 |
| Garruk's Packleader | +1.2 | +0.4 | +0.6 |
| Village Rites | +1.3 | +0.9 | +0.3 |
| Decode Transmissions | +1.1 | +0.5 | +0.3 |
| Puppeteer Clique | +1.4 | −0.1 | −0.2 |
| Songs of the Damned | +0.3 | +1.4 | +0.3 |

All within noise: a Swamp does about as well as each of them, so none speeds up a goldfish game, but none clearly hurts either.

- **Cut candidates:** the two Witnesses are the clearest. Their real value is getting back answers, which a goldfish game can't see, so judge them like the removal.
- **Keep, or add more of:** mana (Sol Ring, Sakura-Tribe Elder, Llanowar Elves) and graveyard filling (Liliana, Satyr Wayfinder, Buried Alive, Fauna Shaman).

## Opening hands (`--hands`, 8,000 hands; the basis of the MULLIGANS section in `PRIMER.txt`)

3–4 lands win about a turn sooner than 0–1 lands (a one-lander is worse than a mulligan to 6). A green source is worth about 0.7 turns, a ramp piece or a graveyard filler / tutor about 0.35 each. Best cards in the opening 7: Sol Ring (+1.0), Liliana the Repentant, Sakura-Tribe Elder, Grist, Priest of Forgotten Gods.

**Mulligan rule** (`mulligan.ts`): keep 3–5 lands with a green source, or 2 lands with green and a ramp piece / graveyard filler / tutor; after the free mulligan 2–6 lands with green. It wins by turn 10 in 71.9% of 12,000 games against 69.9% for the old "keep 2–5 lands" (average turn 9.63 against 9.66).

**Lands (2026-11-07):** the check, fast and battle lands (Woodland Cemetery, Blooming Marsh, Vernal Fen), the snarl and Bojuka Bog / Mosswort Bridge now enter tapped when their condition fails, Llanowar Wastes deals its damage, and Tainted Wood makes coloured mana only with a Swamp. Twilight Mire is still played as a dual. Effect: win by turn 8 / 10 / 12 now 17.5 / 71.9 / 95.2% (was 18.6 / 72.5 / 95.5), first opponent dead by turn 10: 93.2%. The AI with your logged game's draws wins on turn 9 in 90% of runs.

## Consistency measures (`--diag`, 16,000 games, 2026-11-07)

`npm run sim -- meren --diag -n 16000 [--eco]` (lists in `index.ts`, definitions at the top of it; same slow-start definition as Aesi: less than 60% of the mana of one land per turn spent, i.e. under 9 mana by turn 5 or under 13 by turn 6).

- Win by turn 8 / 10 / 12: 17.6 / 71.9 / 95.2%. The 90th-percentile game wins on turn 12.
- **Slow start: 10.7%** (under 9 mana by turn 5: 8.5%; under 13 by turn 6: 8.9%). Average mana spent: 13.1 by turn 5, 18.5 by turn 6 (Aesi's package list: 15.5 / 24).
- Meren comes down on turn 4.0 on average; still not out, game still going: 18.4% after turn 4, 6.5% after turn 5, 3.5% after turn 6.
- **The engine is slow to start:** nothing has come back from a graveyard by the end of turn 5 in 71% of games (49% by turn 6), and Meren's experience averages 0.75 after turn 5 and 1.7 after turn 6. A thin board (under 3 nonland permanents) after turn 5: 17%.
- **Card draw** (2026-11-18, `--diag`): cards in hand at the end of turns 5 / 6 / 8, "out of cards" (1 or fewer in hand, game still going) at turns 6 / 8, cards drawn by turns 6 / 8 (draw steps included). decklist.txt: hand 5.3 / 5.1 / 4.8, out of cards 1.7 / 4.5%, drawn 7.0 / 10.6.
- **"No meaningful impact"** (Pontus's definition, 2026-11-18; `noImpact` in `index.ts`): the game is still going at the end of turn 5 / 6 and Meren's engine isn't running: Meren isn't on the battlefield, or nothing has come back from a graveyard and she has under 2 experience. **68.9% / 43.5%** (the first definition, nothing reanimated and under 3 nonland permanents, gave 15.9% / 4.3%). The new one is much stricter: by turn 5 the engine runs in about a third of the games.

## Known limits of the simulation

- The planner only chooses spells and abilities; attacks still follow the fixed combat rule, and the end-step Meren loop follows fixed priorities.
- Removal (Heartless Act, Infernal Grasp) is never cast, since goldfish opponents have no creatures.
- The log analyzer's per-turn kill check doesn't apply to this deck (no kill search, no life totals in the log); the AI replay with your draws is the useful part.

- Ophiomancer's Snake is a 1/1 black Snake with deathtouch (as on Scryfall), made at the beginning of **each** upkeep, ours and the opponents', if we control no Snakes (2026-11-15). The engine hook is `opponentUpkeep()`: goldfish calls it before our upkeep, a pod calls it at every other deck's turn start. Goldfish results are IDENTICAL (0 of 600 seeds differ); only the tests changed, so the baseline was re-recorded.

## Hand playtests and the opponents' turns (2026-11-23)

Pontus played two games of each playtest list by hand (`playtests/`, Archidekt logs with notes). Wins on turns 9 and 8 (list 1), 8 and 9 (list 2), 9 and 7 (list 3), average 8.3. The AI with the same opening hands and draws (`--analyze`, 200 replays each, the rest of the library random) averages 8.5: it keeps pace, and these draws were better than usual (the simulator's average is 9.4). Only list 3 game 2 is clearly ahead of the AI, won by a play on an opponent's turn. Log slips that change a result: Grist's +1 in an end step (list 2 game 1, a loyalty ability is sorcery speed; Grist entered in that end step from Protean Hulk), Massacre Wurm damage to imagined creatures (list 3 game 1); both games are won anyway.

**What was new: plays on the opponents' turns.** The simulator acted only on our own turn. Now the engine calls two deck hooks at each other player's turn, `opponentUpkeep` and `opponentEndStep` (goldfish: one upkeep and one end step for each living opponent between our turns; a pod: the real turns). Meren uses them (`opponents-turns.ts`, setting `opponents_turns`, 0 = the old play):
- Twilight Diviner and Morbid Opportunist ("once each turn") are fresh in each opponent's turn.
- Ophiomancer's Snake is sacrificed to a free outlet in every end step: an experience counter each turn, 4 a round instead of 1.
- Junji is sacrificed (to Greater Good for the cards, or a free outlet) so it returns Gray Merchant; Gray Merchant on the battlefield goes first so Junji brings it straight back, and Diviner copies it there. At our end step Junji is kept for this when Diviner has already copied something that turn.

**Junji's death choice** (`junji.ts`, was a fixed order): one comparison of the two modes in battlefield-value points. The creature mode: the best non-Dragon creature card in any graveyard (ours, or an opponent's in a pod), its value, +15 when its enter trigger is one we want again, x1.5 when Diviner copies it, -40 when we are at 10 life or less. The discard mode: 10 for each life an opponent loses (2 each, so 60 against three goldfish opponents, the old threshold), +50 when it kills one, and in a pod 8 for each card discarded (at most 2 per opponent). Tests in `meren.test.ts`. Not done: Pontus's Plaguecrafter pick (Junji returns an edict creature to sacrifice our Gray Merchant so Meren returns it), too narrow to code.

Results, 16,000 goldfish games (±1.1), "old" = before this change:

| List | by T8 old → new | by T10 old → new | Experience end of T6 | Same with opponents_turns=0 (by T8 / T10) |
|---|---|---|---|---|
| 1 original | 17.5 → 17.8 | 71.3 → 71.4 | 1.74 → 1.74 | 17.6 / 71.2 |
| 2 proposed | 23.0 → 23.9 | 78.1 → 78.7 | 1.87 → 2.09 | 22.9 / 78.1 |
| 3 proposed + draw | 23.9 → 24.7 | 79.9 → 80.4 | 1.90 → 2.12 | 23.7 / 79.9 |

Pod, list 3 against Helga, Edgar and Teval, 8,000 games (±1): Meren wins 33.5% → 34.0%.

**Verdict.** The plays are right but small in the numbers: under +1 point everywhere, inside the noise. The Snake is the part that shows (lists 2 and 3 have Ophiomancer: experience +0.2 at turn 6, Morbid Opportunist draws 2.1 → 2.5 cards in list 2). The new Junji choice alone (opponents_turns=0) changes nothing measurable in goldfish. The off-turn Junji line needs Junji, an outlet and Gray Merchant together, which is rare (about 1 game in 100 in list 3 before the end-step rule). The pod and `decklist.txt` regress baselines were re-recorded (20 of 600 goldfish seeds changed). The earlier Junji swap tests (Massacre Wurm for Junji) used the old fixed order.

### Why "no impact" (`--diag` breakdown, 2026-11-23, 16,000 games each)

Each no-impact game has one cause: Meren not out; Meren out but she only returned creatures to the hand (mana value above her experience); Meren out with no creature card in the graveyard at her end steps. For the last two together: how often no free sacrifice outlet was out at the end of the turn, and how often Meren came down that same turn.

| % of all games | List 1 T5 | List 2 T5 | List 3 T5 | List 1 T6 | List 2 T6 | List 3 T6 |
|---|---|---|---|---|---|---|
| No impact | 67.2 | 62.7 | 63.8 | 41.7 | 37.1 | 37.7 |
| Meren not out | 7.1 | 5.9 | 5.7 | 3.8 | 3.1 | 3.0 |
| Meren out, only returned to the hand | 42.1 | 42.4 | 44.3 | 29.7 | 28.3 | 29.3 |
| Meren out, no creature card in the graveyard | 17.9 | 14.4 | 13.8 | 8.2 | 5.7 | 5.4 |
| (of Meren-out ones) no free sacrifice outlet | 68.5 | 63.9 | 63.7 | 62.6 | 56.3 | 56.1 |
| (of Meren-out ones) Meren came down that turn | 16.6 | 14.9 | 15.1 | 6.3 | 5.3 | 5.5 |

**Reading.** Two thirds of the no-impact games are Meren returning a creature to the hand because her experience is too low: she is working, as card advantage, but not as reanimation. In most of the Meren-out games there is no free sacrifice outlet, so nothing dies and the experience stays low. An empty graveyard is the smaller cause (6–8% of games at turn 6), and Meren arriving late is rare.

**Three levels** (Pontus, 2026-11-23: returning to the hand counts, as lower impact). `--diag` now prints full impact (Meren out, something reanimated or 2+ experience), low impact (Meren only returned creatures to the hand) and no impact (Meren not out, or nothing in the graveyard for her); the old "no impact" measure is replaced. Games still going, 16,000 each:

| % of all games | List 1 T5 | List 2 T5 | List 3 T5 | List 1 T6 | List 2 T6 | List 3 T6 |
|---|---|---|---|---|---|---|
| Full impact | 32.8 | 37.3 | 36.2 | 58.0 | 62.5 | 62.0 |
| Low impact | 42.1 | 42.4 | 44.3 | 29.7 | 28.3 | 29.3 |
| No impact | 25.1 | 20.3 | 19.5 | 12.0 | 8.8 | 8.3 |

The lever for moving low to full is a sacrifice outlet early (Pontus: more outlets, and a balance of outlets and fodder, like Woe Strider which is both).

### Outlet round: six sacrifice outlets (2026-11-23)

Pontus's candidates, cuts suggested from a fresh `--rank` of `decklist.txt` (16,000 games: Eternal Witness −0.29 turns, Timeless Witness −0.23, Songs of the Damned −0.19, Garruk's Packleader −0.15, Puppeteer Clique −0.12, Mosswort Bridge the lowest land) and approved by him. Rules for the new cards in `engine/game/sacrifice-outlets.ts` (Yahenni, High Market, Evolutionary Leap, Fiend Artisan, Sidisi, Promise of Aclazotz with its adventure Foul Rebirth), Meren's choices in `candidates.ts` and `game.ts`. Meren's end step and the opponents' turns now use any outlet in this order: a free creature outlet, High Market, Evolutionary Leap ({G}), Vampiric Rites ({1}{B}); before, only free creature outlets fed Meren, so Vampiric Rites was never used there and the base row is a little better than earlier ones (73.4 against 71.3 by turn 10). Base `decklist.txt`, 16,000 goldfish games each, same seeds, `--diag`, noise about ±2 points as printed (±1.1 by the usual rule at 16,000). Prices: one printing's euro price in Scryfall's data of 2026-11-13, check Cardmarket before buying.

| List | Win by T8 | by T10 | by T12 | Full impact T5 / T6 | No free outlet (Meren out, below full) T5 / T6 |
|---|---|---|---|---|---|
| decklist.txt | 18.3 | 73.4 | 95.6 | 32.5 / 58.0 | 68.8 / 62.4 |
| Yahenni for Eternal Witness (€0.30) | +0.8 | +1.2 | +0.2 | +0.1 / +0.7 | −5.4 / −5.9 |
| Evolutionary Leap for Timeless Witness (€1.30) | −0.1 | +0.0 | +0.0 | +0.0 / +0.4 | +0.1 / −0.0 |
| Fiend Artisan for Songs of the Damned (€5.24) | +0.7 | +2.1 | +0.4 | +0.1 / +0.2 | −0.3 / −0.3 |
| Sidisi for Garruk's Packleader (€0.25) | +0.6 | +0.4 | −0.1 | +0.4 / +0.7 | −0.1 / −0.4 |
| Promise of Aclazotz for Puppeteer Clique (€0.45) | +0.6 | −0.5 | −0.3 | −0.3 / −0.9 | −1.3 / −2.8 |
| High Market for Mosswort Bridge (€0.88) | +0.5 | +0.3 | +0.1 | +0.4 / +0.2 | −0.2 / −0.0 |
| all six together | **+4.1** | **+3.8** | +0.2 | +0.3 / +1.0 | −7.5 / −9.6 |

How the AI used them (2,000 logged games of the six together): Promise of Aclazotz's end-step sacrifice 636 times, Sidisi 416 activations, Fiend Artisan mostly fetches Gray Merchant, Twilight Diviner or Viscera Seer, Foul Rebirth cast 93 times (the enchantment from exile 68), Evolutionary Leap 138 activations, High Market as an outlet only 5 times (it is the backup after a free outlet, and is usually tapped for mana by then).

**Verdict.** All six together win sooner: +4.1 points by turn 8 and +3.8 by turn 10, beyond the noise; the slow tail is a turn shorter (the 90th-percentile game wins on turn 11). Alone, each swap is within the noise except Fiend Artisan (+2.1 by turn 10, at the edge): the gain comes from having several outlets, not from one card. They do **not** move Meren's early engine: full impact at turn 5 / 6 is +0.3 / +1.0 although a free outlet is out much more often. With an outlet out, what is missing is fodder: the AI only sacrifices tokens and creatures whose death is worth something. Pontus decides; `decklist.txt` is unchanged, the combined list is kept as `lists/outlets_all_six.txt`.

### Fodder at Meren's end step (2026-11-24)

The outlet round showed that outlets alone don't move the early engine: the AI only sacrificed tokens and creatures whose death is worth something. New (`sacrificeOneMerenReturnsAtOnce` in `game.ts`, setting `end_step_fodder`, 0 = the old play): with an outlet, Meren's end step also sacrifices one creature when its experience counter is free. Either she returns it at once (mana value at most her experience after its death, nothing in the graveyard ahead of it), so it is back with its enter trigger again (a creature whose enter trigger we want first: Wood Elves, Satyr Wayfinder); or its death lets her return a better card to the battlefield that would only go to the hand (mana value exactly her new experience, worth more than the creature: Llanowar Elves for Grave Titan at 5 experience). Tests in `meren.test.ts`.

`decklist.txt` (today's list), 16,000 goldfish games, same seeds, `--diag`, noise about ±2 points:

| Measure | Off | On |
|---|---|---|
| Win by turn 8 / 10 / 12 | 21.0 / 76.3 / 96.1% | 25.2 / 79.4 / 96.6% (+4.2 / +3.1 / +0.5) |
| Full impact by turn 5 / 6 | 34.6 / 60.5% | 42.0 / 66.8% (+7.4 / +6.3) |
| Low impact by turn 5 / 6 | 41.4 / 28.1% | 35.8 / 22.7% |
| No impact by turn 5 / 6 | 24.0 / 11.1% | 22.3 / 10.1% |
| Experience at end of turn 5 / 6 | 0.89 / 2.05 | 1.14 / 2.57 |
| Out of cards at turn 8 | 4.7% | 5.2% |

**Verdict.** The biggest single gain for the early engine so far: full impact by turn 5 is up 7 points, mostly from low impact (returns to the hand become returns to the battlefield). It is on by default. "No free outlet" in the Meren-out games below full impact rose (64.5 → 72.5% at turn 5): with an outlet out, more of those games now reach full impact, so the ones left over are mostly the ones without an outlet.

Also on 2026-11-24: the rare planner error (`planBestOption`, about 1 game in 8,000 to 16,000 skipped) is fixed. Building the candidate list test-pays rituals and mana rocks on a snapshot and restores it, but the snapshot did not restore life: a pain land tested in a payment cost real life, so the next list (with Grave Researcher's "mana value below life − 10" check) could be shorter than the one the planner chose from. The snapshot now restores life (and `died`) and the mana spent (`spent`, read by the slow-start measure). 80,000 goldfish games and an 8,000-game pod run had no error after it.

## Next ideas

- `decklist.txt` changed on 2026-11-24 (`SWAPS.md`). The older test lists are built on the list before it and still have both Witnesses and Mosswort Bridge: `lists/proposed.txt` and its variants, the three `playtest_*.txt` lists, `lists/outlets_all_six.txt`. They are history; a new proposal starts from today's `decklist.txt`.
- The remaining outlet candidates (Evolutionary Leap, Fiend Artisan, Sidisi, Promise of Aclazotz) have rules and can be tested against today's list when Pontus wants them.
- A fresh `--rank` on today's list when there are new cut ideas (the last one is from 2026-11-23, before the swaps).

## Swap tests (moved here from `lists/SWAPS.txt` on 2026-11-14; the lists were removed, see git history)

Test lists compared with `decklist.txt` (checked with a diff):

- `lists/proposed.txt` (was `b3.txt`): out Eternal Witness, Timeless Witness, Songs of the Damned, Puppeteer Clique, Solemn Simulacrum; in Carrion Feeder, Stitcher's Supplier, Wood Elves, Ophiomancer, Skull Prophet.
- `lists/proposed_marauder_and_elves.txt` (was `a3.txt`): the adopted list, plus out Village Rites and Rune-Scarred Demon; in Fleshbag Marauder, Fyndhorn Elves.
- `lists/proposed_solemn_kept.txt` (was `b3x.txt`): the adopted list with Solemn Simulacrum kept and no Skull Prophet (four cuts, four adds: Carrion Feeder, Stitcher's Supplier, Wood Elves, Ophiomancer).

Tried and dropped: Zulaport Cutthroat (drain, not the plan), Elvish Mystic (replaced by Ophiomancer), Sylvan Caryatid (replaced by Skull Prophet), cutting Twilight Diviner and Sepulchral Primordial (list C3: fewer wins).

### T6: answers to a wide board (2026-11-18)

Pontus's request: D'Ghor Bloodletter and Massacre Wurm, to give Meren something against go-wide tables (Edgar). Cuts picked by Claude, as Pontus asked: Decode Transmissions and Junji, the Midnight Sky (both near the bottom of the ranking above, both in both lists). Tested on `decklist.txt` and `lists/proposed.txt` (lines replaced in place), 4,000 games per list, same seeds, default settings. Goldfish noise about ±2.2, `--diag` ±2, pod ±2. Prices: Scryfall bulk data of 2026-11-13, check Cardmarket before buying.

Rules added first (T6): the engine gives Massacre Wurm its -2/-2 and its "that player loses 2 life", and a pod -X/-X until end of turn (by toughness, so indestructible doesn't help). Meren chooses D'Ghor Bloodletter's mode. The -1/-1 is used when it kills 2+ opposing creatures, or when Meren can sacrifice the Bloodletter (with an outlet that survives the -1/-1) and return it at the end step for a second -1/-1 that would kill them. Otherwise it uses the edict. In goldfish it's always the edict (no opposing creatures).

| List | Win by T8 | by T10 | by T12 | Avg turn | No impact T5 / T6 | Pod win (20% even) | Pod out first | Edgar's pod win |
|---|---|---|---|---|---|---|---|---|
| decklist.txt | 18.1 | 71.5 | 95.1 | 9.63 | 68.5 / 43.9 | 16.2 | 22.1 | 10.0 |
| D'Ghor Bloodletter for Decode Transmissions (€0.02) | −0.1 | −0.5 | −0.2 | 9.64 | | +0.1 | 0.0 | 10.4 |
| Massacre Wurm for Junji (€2.67) | −0.6 | −0.6 | −0.5 | 9.64 | | +1.2 | −0.5 | 9.7 |
| both | −0.5 | −1.0 | −0.6 | 9.65 | −1.5 / −1.4 | +1.2 | −0.3 | 9.9 |
| lists/proposed.txt | 21.9 | 77.9 | 96.0 | 9.41 | 65.5 / 39.8 | 19.3 | 21.6 | 9.4 |
| D'Ghor Bloodletter for Decode Transmissions | +0.4 | −0.3 | 0.0 | 9.42 | | −0.7 | +0.2 | 10.0 |
| Massacre Wurm for Junji | +0.5 | −1.5 | −0.3 | 9.43 | | +0.8 | 0.0 | 9.4 |
| both | +0.9 | −1.7 | −0.5 | 9.43 | −1.3 / −0.6 | +0.5 | +0.1 | 9.9 |

Pod: `npm run pod -- gale meren:<list> samfrodo aesi edgar -n 4000 --no-log`. In the logged games the Bloodletter's -1/-1 killed 2 to 13 creatures at a time, and the Wurm drained on most opposing deaths.

**Verdict:** every swap is within noise, in goldfish, in `--diag` and in the pod. Neither card measurably helps or hurts here, so none was rerun at 16,000. What the simulator doesn't see: the opponents' AIs don't play around a sweeper or hold creatures back, and Meren's attack and blocking rules are still the fixed ones, so a cleared board isn't pressed as hard as a player would. Pontus decides. Aside: `proposed.txt` beats `decklist.txt` by about 3 points in the pod (19.3 against 16.2, above the ±2 noise at 4,000) and by 3–4 points on the impact measure. That's worth knowing while deciding on the proposed list.

**Second round (2026-11-18), after the rules fixes** (Wight of the Reliquary's land ability, Village Rites and Disciple of Bolas choices, Junji's pod modes: opponents discard two, or a stolen 5/5 from an opponent's graveyard). Pontus's pairs: Massacre Wurm for Garruk's Packleader, D'Ghor Bloodletter for Unearth. 4,000 games per list, same seeds; the pod is the same five-player table. Card draw columns from `--diag` (hand and "out of cards" = 1 or fewer in hand, game still going).

| List | Win by T10 | Avg turn | No impact T5 / T6 | Cards drawn by T8 | Out of cards T8 | Pod win | Pod out first |
|---|---|---|---|---|---|---|---|
| decklist.txt | 72.8 | 9.60 | 67.3 / 42.4 | 10.62 | 4.5 | 17.1 | 22.1 |
| Massacre Wurm for Garruk's Packleader | −0.7 | 9.60 | +0.0 / −0.2 | −0.22 | +0.4 | +0.8 | −0.4 |
| D'Ghor Bloodletter for Unearth | −0.4 | 9.61 | +1.6 / +0.7 | −0.02 | +0.1 | −0.7 | +0.3 |
| both | −1.0 | 9.62 | +1.7 / +0.6 | −0.22 | +0.5 | +0.2 | 0.0 |
| lists/proposed.txt | 79.5 | 9.38 | 63.8 / 38.1 | 10.63 | 7.0 | 20.4 | 22.0 |
| Massacre Wurm for Garruk's Packleader | −0.7 | 9.39 | +0.1 / +0.6 | −0.23 | +0.6 | +1.5 | 0.0 |
| D'Ghor Bloodletter for Unearth | −0.6 | 9.39 | +1.3 / +0.5 | −0.03 | +0.2 | −1.0 | +0.1 |
| both | −1.1 | 9.40 | +1.3 / +1.0 | −0.27 | +0.8 | +0.5 | +0.1 |

**Verdict:** all within noise again (goldfish ±2.2, `--diag` ±2, pod ±2). Garruk's Packleader draws about 0.2 cards by turn 8 on average, so cutting it costs very little draw. Unearth's cut costs nothing measurable. Hand size counts the removal the AI holds in goldfish (never cast there), so goldfish hands look fuller than at the table. Pontus decides.

### T6: card draw round (2026-11-18)

Pontus's request: "build all these cards in, make them reusable, cut Garruk's Packleader and Morbid Opportunist for sure, try every card in a slot and measure how many cards each draws on average in the games where it shows up". Base `lists/proposed.txt`. Rules first (engine `engine/game/card-draw.ts`, tests in `card-draw.test.ts` and `meren.test.ts`): the sacrifice spells, Midnight Reaper, Moldervine Reclamation, Corpse Augur, Tireless Tracker with Clues, Skullclamp, Greater Good, Ayara, Elvish Visionary, Grim Backwoods, and Night's Whisper's 2 life (the engine was missing it; no other deck's results changed). Meren chooses what to sacrifice: an expendable creature, else a Treasure then a Clue (Deadly Dispute, Costly Plunder); up to 3 creatures and never under 15 life (Plumb); Skullclamp only on a 1-toughness creature it doesn't mind losing; Greater Good only for a creature with power 4+ that Meren can return. Prices: Scryfall bulk data of 2026-11-13, check Cardmarket before buying.

Each card was put into Garruk's Packleader's slot (line replaced in place), 4,000 games, same seeds, default settings (goldfish ±2.2, `--diag` ±2). "Played in" is the share of games where the card was cast or entered the battlefield; "drew" is the cards it drew in those games, over the whole game (a Clue's draws count for Tracker). `--diag` now reports both for every draw card.

| In for Garruk's Packleader | Win by T8 | by T10 | Avg turn | No impact T6 | Cards drawn by T8 | Played in % | It drew when played |
|---|---|---|---|---|---|---|---|
| lists/proposed.txt (Packleader) | 22.5 | 79.5 | 9.38 | 38.1 | 10.63 | 12.0 | 4.28 |
| Ayara, First of Locthwain (€5.32) | +2.3 | +2.0 | 9.30 | −0.3 | −0.16 | 21.8 | 0.77 |
| Skullclamp (€5.51) | +1.2 | +1.0 | 9.34 | −1.5 | +0.36 | 19.5 | 4.71 |
| Deadly Dispute (€0.54) | +0.9 | +1.0 | 9.34 | −0.9 | +0.08 | 16.5 | 2.01 |
| Plumb the Forbidden (€0.61) | +0.6 | +0.9 | 9.35 | −1.0 | +0.15 | 15.1 | 3.01 |
| Costly Plunder (€0.13) | +0.7 | +0.7 | 9.36 | −0.7 | +0.04 | 15.3 | 2.00 |
| Night's Whisper (€0.48) | +0.8 | +0.9 | 9.35 | −0.1 | +0.13 | 16.9 | 2.01 |
| Corpse Augur (€0.14) | +0.7 | +0.4 | 9.36 | −0.2 | +0.05 | 12.9 | 3.79 |
| Grim Backwoods (€0.17, a land) | +0.8 | +0.4 | 9.35 | −0.6 | −0.12 | 15.0 | 0.16 |
| Midnight Reaper (€0.28) | +0.4 | +0.6 | 9.36 | +0.3 | +0.05 | 21.4 | 3.02 |
| Elvish Visionary (€9.31) | +0.4 | +0.6 | 9.36 | −0.3 | +0.01 | 18.5 | 1.16 |
| Greater Good (€2.26) | +0.5 | +0.4 | 9.37 | −0.0 | +0.63 | 11.9 | 23.23 |
| Tireless Tracker (€0.26) | −0.3 | −0.3 | 9.40 | +0.4 | −0.13 | 18.6 | 0.83 |
| Moldervine Reclamation (€0.30) | −0.0 | +0.0 | 9.38 | +0.0 | +0.06 | 11.6 | 5.68 |

Only Ayara passed the noise at 4,000. The leaders went to 16,000 games (goldfish ±1.1), also in Morbid Opportunist's slot, and as pairs for both slots:

| 16,000 games | Win by T8 | by T10 | by T12 | Avg turn |
|---|---|---|---|---|
| lists/proposed.txt | 23.2 | 79.1 | 96.6 | 9.38 |
| Ayara for Packleader | +2.4 | +2.0 | +0.2 | 9.30 |
| Skullclamp for Packleader | +1.0 | +1.4 | +0.1 | 9.33 |
| Deadly Dispute for Packleader | +1.1 | +1.3 | +0.1 | 9.34 |
| Plumb the Forbidden for Packleader | +1.0 | +1.1 | +0.1 | 9.34 |
| Ayara for Morbid Opportunist | +2.2 | +1.8 | +0.2 | 9.30 |
| Skullclamp for Morbid Opportunist | +0.8 | +1.2 | +0.1 | 9.34 |
| Deadly Dispute for Morbid Opportunist | +0.9 | +0.8 | +0.1 | 9.35 |
| Midnight Reaper for Morbid Opportunist | +0.1 | +0.5 | 0.0 | 9.37 |
| Ayara for Packleader, Skullclamp for Opportunist | +3.4 | +3.0 | +0.2 | 9.25 |
| Ayara for Packleader, Deadly Dispute for Opportunist | +3.6 | +2.6 | +0.2 | 9.26 |
| Skullclamp for Packleader, Deadly Dispute for Opportunist | +1.8 | +1.8 | +0.1 | 9.31 |
| Ayara for Packleader, Midnight Reaper for Opportunist | +2.7 | +2.4 | +0.3 | 9.28 |

**Verdict.** Looks real at 16,000: Ayara (+2.4 by T8, +2.0 by T10, about 0.08 turns faster), and any pair with Ayara (+2.4 to +3.6 by T8). Skullclamp, Deadly Dispute and Plumb the Forbidden are at the edge of the noise (about +1 by T8, +1.1 to +1.4 by T10): a small gain, not proven. The rest are within noise. Ayara is no draw card here: it draws 0.77 cards when played. What helps is its drain (1 life each time a black creature enters, and 1 gained), and the simulator wins by damage. What counts for card draw: Skullclamp draws the most for its slot among the clean cards (4.71 cards in the games it is played, about 2 per use), Corpse Augur 3.8 and Midnight Reaper 3.0 (Reaper costs 1 life per card, Augur X life), Deadly Dispute and Costly Plunder exactly 2 (net +1 after the spell and a creature, but the Treasure helps), Moldervine Reclamation 5.7 but only in 11.6% of games (5 mana). Tracker and Grim Backwoods draw under 1 card (Clues cost {2}, Backwoods {2}{B}{G} and a land slot). Greater Good's 23 cards is misleading: it discards 3 each time (net power minus 3) and loops a returned Grave Titan, and the win turn didn't improve. None of them moved the "out of cards" or hand-size measures beyond noise, so the smoothing the deck wants isn't visible in goldfish, where Packleader's loss (about 4 cards in the games it is played) is replaced one for one. Not run in the pod: these cards don't change interaction. What goldfish can't see: Ayara needs BBB (the sim does pay it from the B sources the deck has), and Corpse Augur and Reaper cost life that a pod punishes. Pontus decides; `decklist.txt` and `lists/proposed.txt` are unchanged.

### T6: card draw round 2 (2026-11-19)

Pontus's changes after round 1: no Ayara (it is the commander of his other deck, and her gain was drain, not draw), no drain cards. Seven cards: Skullclamp, Corpse Augur, Plumb the Forbidden, Midnight Reaper, Deadly Dispute, Night's Whisper, Greater Good. Three cuts: Garruk's Packleader, Morbid Opportunist and Unearth (Unearth can go to Gale; Persist is the better one here). New: card-flow measures in `--diag` (cards discarded, cards milled, net cards = drawn minus discarded, cards left in the library, life, creature cards in the graveyard), a smarter Greater Good (see below), and the pod at Helga, Edgar, Teval. Base `lists/proposed.txt`, default settings, same seeds. Prices as in the first table (Scryfall bulk data of 2026-11-13: Skullclamp €5.51, Greater Good €2.26, Plumb €0.61, Deadly Dispute €0.54, Night's Whisper €0.48, Midnight Reaper €0.28, Corpse Augur €0.14); check Cardmarket before buying.

Greater Good: it discards to feed the graveyard (Pontus: a form of mill, like Liliana). The discard is chosen by `greaterGoodDiscardValue`: a land beyond 7 on the battlefield first, then creature cards (Meren and reanimation bring them back), most of all one Meren can return at once, spells last. It stays out with under 15 cards in the library, and at Meren's end step it sacrifices a big creature Meren returns right away. Surveil and other discards keep the old values (the first version changed surveil too and moved the base list; that was caught by `--regress check` and fixed, the base rows below match the earlier base, 79.5 at turn 10).

**Each card in each of the three slots, 4,000 games** (goldfish noise ±2.2): difference to the base in wins by turn 8 / by turn 10, slot Packleader | Opportunist | Unearth. Base: 22.5 / 79.5, no impact T6 38.1.

| In for | Packleader | Opportunist | Unearth | No impact T6 (P / O / U) | Played in % | Cards it drew when played |
|---|---|---|---|---|---|---|
| Skullclamp | +1.2 / +1.0 | +1.0 / +1.1 | +0.6 / +1.1 | −1.5 / −1.9 / +0.4 | 19.5 | 4.71 |
| Deadly Dispute | +0.9 / +1.0 | +1.1 / +1.0 | +0.6 / +1.0 | −0.9 / −1.7 / +0.5 | 16.5 | 2.01 |
| Plumb the Forbidden | +0.6 / +0.9 | +0.7 / +0.6 | +0.9 / +0.5 | −1.0 / −1.7 / +0.5 | 15.1 | 3.01 |
| Night's Whisper | +0.8 / +0.9 | +0.6 / +0.8 | +0.5 / +1.2 | −0.1 / −0.9 / +1.4 | 16.9 | 2.01 |
| Corpse Augur | +0.7 / +0.4 | +0.5 / +0.5 | +0.4 / +0.5 | −0.2 / −0.9 / +1.2 | 12.9 | 3.79 |
| Midnight Reaper | +0.4 / +0.6 | −0.1 / +0.5 | +0.1 / +0.1 | +0.3 / −0.2 / +1.9 | 21.4 | 3.02 |
| Greater Good | +0.2 / +0.5 | +0.6 / +0.5 | +0.1 / +0.3 | −0.1 / −0.9 / +1.5 | 11.8 | 22.4 (net 10.0 after its discards) |

Everything is within noise. Taking Unearth out costs about 1.5 points on the no-impact measure (more games without a returned creature by turn 6) with every card, the other two slots don't.

**Card flow** (`--diag`, 4,000 games, Packleader slot; base: 10.63 cards drawn by turn 8, 0.50 discarded, 8.34 milled, net 10.12, 70.19 cards left in the library, 1.65 creature cards in the graveyard at turn 6):

| In for Packleader | Drawn by T8 | Discarded | Milled | Net | Library left | Creature cards in graveyard T6 |
|---|---|---|---|---|---|---|
| Skullclamp | +0.36 | +0.11 | −0.03 | +0.25 | −0.29 | +0.03 |
| Deadly Dispute | +0.08 | −0.03 | +0.03 | +0.11 | −0.12 | 0.00 |
| Plumb the Forbidden | +0.15 | 0.00 | +0.03 | +0.15 | −0.20 | +0.01 |
| Night's Whisper | +0.13 | 0.00 | −0.05 | +0.13 | −0.08 | −0.04 |
| Corpse Augur | +0.05 | +0.03 | −0.15 | +0.01 | +0.14 | +0.02 |
| Midnight Reaper | +0.05 | −0.03 | −0.16 | +0.08 | +0.12 | −0.03 |
| Greater Good | +0.75 | +0.68 | −0.08 | +0.06 | −0.65 | −0.02 |

The deck already mills 8.3 cards by turn 8 (Entomber, Salvage, Wayfinder, Liliana, Skull Prophet...), so Greater Good's 3 discards a use barely change the graveyard: it draws about 6 and discards 3 in the games it is played (net 10 cards over the whole game, 11.8% of games), but the games where it shows up were already strong. The library stays above 10 cards at turn 8 in 99.6% of games for every list (decking is not a problem).

**Decide: 16,000 games** (goldfish ±1.1) and the pod (`npm run pod -- meren:<list> helga edgar teval -n 4000 --no-log`, 25% is an even share, ±2). Pairs are in the Packleader and Opportunist slots, triples also take Unearth's:

| List | Win by T8 | by T10 | by T12 | Avg turn | No impact T6 (4,000) | Net cards T8 (4,000) | Pod win | Pod out first |
|---|---|---|---|---|---|---|---|---|
| lists/proposed.txt | 23.2 | 79.1 | 96.6 | 9.38 | 38.1 | 10.12 | 30.9 | 27.4 |
| Skullclamp for Packleader | +1.0 | +1.4 | +0.1 | 9.33 | | | +0.6 | +0.1 |
| Deadly Dispute for Packleader | +1.1 | +1.3 | +0.1 | 9.34 | | | +0.4 | +0.1 |
| Plumb the Forbidden for Packleader | +1.0 | +1.1 | +0.1 | 9.34 | | | +0.2 | +0.2 |
| Night's Whisper for Packleader | +0.8 | +0.9 | +0.1 | 9.35 | | | +0.3 | +0.1 |
| Greater Good for Packleader | +0.5 | +0.9 | 0.0 | 9.36 | | | 0.0 | +0.3 |
| Corpse Augur for Packleader | | | | | | | +0.2 | +0.3 |
| Midnight Reaper for Packleader | | | | | | | −0.4 | +0.8 |
| Skullclamp + Deadly Dispute | +1.8 | +1.8 | +0.1 | 9.31 | −3.0 | +0.25 | | |
| Skullclamp + Greater Good | +1.1 | +1.6 | +0.1 | 9.32 | −2.3 | +0.23 | | |
| Deadly Dispute + Greater Good | +1.2 | +1.5 | +0.1 | 9.32 | −1.8 | +0.09 | | |
| Greater Good + Plumb the Forbidden | +1.2 | +1.4 | +0.1 | 9.33 | −1.8 | +0.07 | | |
| Skullclamp + Dispute + Greater Good (Unearth out too) | +1.5 | +2.3 | +0.3 | 9.30 | −1.7 | +0.35 | +0.6 | +0.7 |
| Skullclamp + Dispute + Plumb (Unearth out too) | +2.0 | +2.5 | +0.4 | 9.30 | −2.3 | +0.40 | | |

**Verdict.** Looks real at 16,000, but small: Skullclamp, Deadly Dispute and Plumb the Forbidden each add about 1 point by turn 8 and 1.1 to 1.4 by turn 10 (just above ±1.1), and the combinations add up: Skullclamp with Deadly Dispute +1.8 / +1.8, the triples with Unearth out +1.5 to +2.0 by turn 8 and +2.3 to +2.5 by turn 10 (the best: Skullclamp, Deadly Dispute and Plumb the Forbidden). Night's Whisper is at the edge too; Greater Good, Corpse Augur and Midnight Reaper are within noise alone. In the pod nothing changes beyond noise (30.5 to 31.5 against 30.9), also for the cards that cost life (Reaper, Augur, Plumb, Whisper). On the card draw problem: the best lists draw about 0.3 to 1.2 more cards by turn 8 (Skullclamp, Greater Good) and keep life about 0.7 higher, but net cards are +0.1 to +0.4 and the "out of cards" and hand-size measures don't move beyond noise; the deck's draw problem isn't visible in goldfish. Skullclamp is the best clean draw (2 cards a use, and it turns tokens into cards). Not tested: Greater Good with a Meren-less loop of its own, and Unearth in Gale. Pontus decides; `decklist.txt` and `lists/proposed.txt` are unchanged.

### T6: card draw round 3, the three swaps in both lists, in the pod (2026-11-19)

Pontus's request: Skullclamp, Deadly Dispute and Greater Good in for Garruk's Packleader, Morbid Opportunist and Unearth, in both `decklist.txt` and `lists/proposed.txt` (lines replaced in place: Skullclamp for Packleader, Deadly Dispute for Opportunist, Greater Good for Unearth), played in the pod, plus a ranking of the cards for each list and for both together. Pontus's remarks: Skullclamp is dear (€5.51 in the bulk data, over €10 in his shop), Plumb the Forbidden is left out (see below), Greater Good should be able to take creatures with 3 or more power. Greater Good now sacrifices a creature of power 3 or more (`GREATER_GOOD_MIN_POWER`): 17 creatures of the proposed list qualify besides Meren and Packleader (Grave Titan, Protean Hulk, Rune-Scarred Demon, Lotleth Giant, Junji, Primordial, Butcher; and the enter-trigger creatures Meren returns: Shriekmaw, Plaguecrafter, Demon's Disciple, Grim Servant, Vindictive Lich, ...). With power 3 it is a rummage (3 cards for the 3 discarded) that fills the graveyard and gives Meren an experience counter; at power 5 or 6 it is +2 or +3 cards.

Pod: `npm run pod -- meren:<list> helga edgar teval -n 4000 --no-log` (25% is even, noise ±2; the other three at their home lists), goldfish at 16,000 games (±1.1).

| List | Pod win | Pod out first | Pod avg round | Goldfish win by T8 | by T10 | by T12 | Avg turn |
|---|---|---|---|---|---|---|---|
| decklist.txt | 25.2 | 28.9 | 9.00 | 18.1 | 72.9 | 95.4 | 9.60 |
| decklist.txt with the three swaps | 25.9 | 31.1 | 8.98 | 19.4 | 75.5 | 96.0 | 9.53 |
| lists/proposed.txt | 30.9 | 27.4 | 8.96 | 23.2 | 79.1 | 96.6 | 9.38 |
| lists/proposed.txt with the three swaps | 31.7 | 28.0 | 8.89 | 24.6 | 81.6 | 97.1 | 9.31 |

**What the original cuts do in a pod** (Eternal Witness, Timeless Witness, Songs of the Damned, Puppeteer Clique, Solemn Simulacrum out; Carrion Feeder, Stitcher's Supplier, Wood Elves, Ophiomancer, Skull Prophet in): `proposed.txt` wins 5.7 points more in the pod than `decklist.txt` (30.9 against 25.2, above the ±2 noise), and with the three swaps 5.8 points more (31.7 against 25.9). In goldfish it is +5.1 by turn 8. So the cuts hold up in a pod, where Witnesses and Solemn should shine. The ranking below agrees: in the decklist with the swaps, games where Meren has seen Eternal Witness (−6.9) or Timeless Witness (−5.1) by turn 4 are worse than games without them, Solemn Simulacrum −3.1, and the new cards (Stitcher's Supplier +5.9, Ophiomancer +5.6) are among the better ones. (It is correlation: see the note under the tables.)

**The three swaps:** +1.3 / +2.6 (T8 / T10) in the original, +1.4 / +2.5 in the proposed list in goldfish, above the noise, and +0.7 and +0.8 in the pod, within noise (±2). The pod ranking is less friendly to them: Skullclamp −3.6 (original) and −0.5 (proposed), Greater Good −0.9 and −2.3, Deadly Dispute −0.1 and +1.0. Seeing a draw card by turn 4 is not a better game in the pod (possibly because "seen" is not "played", and a hand that needs cards may be a slower hand; not checked), and noise per card is ±1.4, so only Greater Good in the proposed list is near a real minus. Nothing says the swaps hurt in the pod; nothing says they help there.

**Plumb the Forbidden** (not in these lists): your doubt is right. It drew 3.0 cards when played (one for the spell, one per creature sacrificed) and costs 1 life per card; in goldfish it was +1.0 / +1.1 at 16,000, the same as Deadly Dispute (+1.1 / +1.3), which draws 2 for one creature and makes a Treasure without the life loss. In the pod neither moved anything. Deadly Dispute does the same job more simply.

**The ranking** (new: `npm run pod -- meren:<list> helga edgar teval -n 16000 --no-log --rank [--rank-save file]`, and `npm run pod -- --rank-merge file1 file2` for the two lists together) is in [POD_RANKING.md](POD_RANKING.md): one table for each list and one for both together. How to read it: the pod win rate of Meren in the games where it had seen the card by the end of its fourth turn, minus the games where it had not. It is biased (a ramp card or Sol Ring seen early is a faster game; held removal such as Beast Within, Infernal Grasp and Heartless Act shows as very negative, probably because it sits in the hand in games with no good target; not checked). Use it for the clear things: Spore Frog (+13), Sol Ring (+12), Sakura-Tribe Elder (+8), Twilight Diviner, Grist and Protean Hulk (+6 to +7) help, and the Witnesses, Heartless Act, Infernal Grasp and Beast Within are at the bottom. Check any cut with a swap test, as always.

Pontus decides; `decklist.txt` and `lists/proposed.txt` are unchanged.

### T6: without Skullclamp, and Songs of the Damned back in (2026-11-19)

Pontus's questions: a list of `proposed.txt` without Skullclamp; does Greater Good run better in the original list because Songs of the Damned turns its discards into ritual mana; and a list with Songs back in for the lowest-ranked of the five adds (Wood Elves, −0.5 in the pod ranking). Lists (lines replaced in place): "no Skullclamp" = Deadly Dispute for Morbid Opportunist and Greater Good for Unearth, Garruk's Packleader stays; "three" = Skullclamp for Packleader as well; "Songs" = Songs of the Damned for Wood Elves. Goldfish 16,000 games (±1.1); pod `meren:<list> helga edgar teval` at 16,000 games (±1.1; the 4,000-game runs gave the same picture within ±2).

| List | Win by T8 | by T10 | by T12 | Avg turn | Pod win (16,000) | Pod out first |
|---|---|---|---|---|---|---|
| lists/proposed.txt | 23.2 | 79.1 | 96.6 | 9.38 | 30.5 | 27.1 |
| three swaps (Skullclamp, Deadly Dispute, Greater Good) | +1.4 | +2.5 | +0.5 | 9.31 | +0.5 | +0.9 |
| no Skullclamp (Deadly Dispute, Greater Good) | +0.7 | +1.6 | +0.4 | 9.34 | +0.3 | +0.4 |
| proposed, Songs for Wood Elves | −0.3 | −1.1 | −0.2 | 9.41 | −0.3 | −0.3 |
| three swaps, Songs for Wood Elves | +1.0 | +1.8 | +0.3 | 9.32 | +0.2 | +0.9 |
| no Skullclamp, Songs for Wood Elves | +0.5 | +0.8 | +0.2 | 9.35 | −0.2 | +0.4 |

**Songs of the Damned does not explain it.** With Songs in, each list is a little worse (−0.4 to −1.1 by turn 10 in goldfish, within noise to just above it, and −0.3 to −0.5 in the pod). The difference between the original and proposed list for Greater Good is inside the noise of the ranking (−0.9 against −2.3 with ±1.4 each); in goldfish the three swaps gain the same in both lists (+1.3 / +2.6 original, +1.4 / +2.5 proposed). Songs only gets cast when the graveyard holds 4 creature cards (the AI's rule: `candidates.ts`), and the graveyard has 1.7 creature cards on average at turn 6, so it rarely does anything. Wood Elves is better than its pod rank says: in goldfish `--rank` seeing it by turn 4 is +3.3 points by turn 10 and 0.12 turns faster.

**Dark Ritual and fast mana.** Goldfish `--rank` (16,000 games, `proposed.txt`): Sol Ring +0.65 turns faster and +9.7 points by turn 10, so fast mana matters a lot; Dark Ritual −0.01 turns and −1.6 points, so it does nothing measurable. The engine casts a ritual only when it lets the AI cast something it otherwise couldn't that turn (`ritualCandidatesThatHelp`, `engine/game/planner.ts`), and in the pod ranking Dark Ritual is −2.5 in `proposed.txt`. A cut test (Dark Ritual out for a card Pontus names) would tell whether a better card does more; not run.

**Verdict.** The three swaps without Skullclamp still add +0.7 by turn 8 and +1.6 by turn 10 (just above the noise at turn 10); Skullclamp adds about another +0.7 / +0.9. In the pod nothing is beyond noise. Songs in for Wood Elves is not an improvement. Pontus decides; `decklist.txt` and `lists/proposed.txt` are unchanged.

### T6: rituals that make several plays, and Rise of the Dark Realms (2026-11-19)

Pontus's question: does the AI only look at one big cast when it has a ritual? Answer: yes. `ritualCandidatesThatHelp` (`engine/game/planner.ts`) cast a ritual only when the best play it makes affordable scores 60 or more and beats the best play we could already pay for; with Dark Ritual, 3 lands, a 1-mana and a 3-mana creature it did not cast the ritual, although it would have made both plays. New: a deck can ask (`ritualsEnableSeveralPlays`, Meren does, setting `ritual_several_plays=1`, `0` = the old rule) for a ritual that lets it make one more play worth at least 40 in total; it is then cast first. Only Meren uses it, so no other deck changes. Result, 16,000 games: nothing measurable (decklist.txt 72.9 → 73.1 by turn 10, proposed.txt 79.1 → 78.9, pod win 30.5 → 30.2; the ritual changes 28 of 600 seeds). Dark Ritual is simply cast in few games, and the extra play it makes is a small one. I kept the new rule on: it plays the card as a player would. Fast mana that adds a lot (Sol Ring, +9.7 points by turn 10) is another thing.

Rise of the Dark Realms ({7}{B}{B}, nine mana): the engine already put every creature card of our graveyard onto the battlefield; new: in a pod the creature cards in the opponents' graveyards come too, as stolen 5/5s (like Sepulchral Primordial), and Meren casts it with 4 or more creature cards in the graveyard (`RISE_MIN_CREATURES`). Tests in `meren.test.ts`. Not tested in a list yet: it needs a card to take out, which Pontus names.

### T6: real stolen creatures, Dark Ritual traced, Rise of the Dark Realms in a list (2026-11-19)

Pontus's requests: (1) creatures taken from graveyards are the real cards in a pod, chosen by value, and a vanilla 5/5 only in goldfish; (2) go over how Dark Ritual is played; (3) Rise of the Dark Realms in for Rune-Scarred Demon (in both lists).

**(1) Done.** `MerenGame.stealCreatures(perOpponent, total)`: in a pod it takes the creature cards with the highest value from the opponents' graveyards (new arena calls `creatureCardsOfGraveyard`, `takeCreatureCardFromGraveyard`; the card leaves the graveyard and enters as our token, marked `STOLEN_MARK` so it is never fodder); without a pod (goldfish, and the planner's copies) a vanilla 5/5 for each opponent. Used by Sepulchral Primordial (one from each opponent), Puppeteer Clique (one), Junji (one), Rise of the Dark Realms (all). Breach the Multiverse keeps its 5/5 Zombie copies. In a pod Sepulchral Primordial now gets nothing from an empty graveyard (before: a 5/5 for each opponent always), so Meren's pod win rate is about 1 point lower than in the earlier tables (29.7 for `proposed.txt` at 16,000 games, was 30.5); the goldfish results are unchanged.

**(2) Dark Ritual is played, and mostly well; it is just a small card here.** From 1,500 logged games of `proposed.txt`: it is cast in 17% of games; in 15 games only was it still in the hand at the end of turn 4 and not cast. When cast: turn 1 in 27 games (Buried Alive, Liliana, Diviner, Priest, Arena...), turn 2 in 72 (61 of them Meren on turn 2), turn 3 in 21 (13 with Meren), and later for big turns (Gray Merchant + Saw in Half, Rune-Scarred Demon, Hulk + Plaguecrafter). With it in the deck against a Swamp in its place (16,000 games, `--diag`): Meren comes down 0.09 turns sooner on average, "no Meren by turn 4" is 0.9 points lower, 1.4 more mana spent by turn 5 and the no-impact measure 1.4 points better, but the win rate is the same (turn 8: 23.1 against 23.0, turn 10: 78.9 against 79.0). So it speeds up the start, as a good ritual should; what it doesn't do is win sooner, because a Swamp also is a land drop and the deck wins in turn 9 to 10 on its payoffs. Two changes made on the way (earlier today): a ritual is also cast when it lets the AI make one more play (`ritual_several_plays`), and the cut test (`--cut "Dark Ritual" "Sol Ring" --replace Swamp`) shows Sol Ring is worth −2.5 by turn 8 when cut, Dark Ritual −0.2. Not found: a case where it sits unused or is cast for nothing. If the log of a game shows a ritual that should have been cast, send it and I look at that turn.

**(2b) Removal ranked about −12 in the pod: two causes, one real (2026-11-19).** (a) Beast Within was cast on Meren's own small tokens as a sacrifice outlet (a goldfish idea); it is now held like Heartless Act and Infernal Grasp, so only the pod's answer logic casts it, on an opponent's permanent. This moved nothing measurable (pod win 29.7 → 29.9, ranking −12.9 / −12.3). (b) The pod made Meren keep mana open from round 5 for the cheapest instant-speed answer in hand, which costs plays on our own turn. New setting `hold_opponent_power` (Meren only): hold only while one opponent's creatures have this much power in total. `proposed.txt`, pod, 8,000 games each (±1): 0 (the old rule) 29.9% wins, 6 30.0, 12 30.7, 20 32.1, 30 33.1, never 34.8; the removal rankings went from −12 to −3 to −5 with no hold. The held mana did not buy more answers (answers used per game 0.15 against 0.16). Default is now 30. Not done: lands as a Beast Within target (the shared answer table has none; Helga and Thantis would change too). One pod game in 8,000 (seed 4336) hits a planner error (`planBestOption`, a rollout with a different candidate list); it happens on the code before these changes as well.

**(3) Rise of the Dark Realms ({7}{B}{B}) for Rune-Scarred Demon**, 16,000 games, goldfish (±1.1) and the pod at Helga, Edgar, Teval (±1.1). "Swaps" = Deadly Dispute for Morbid Opportunist and Greater Good for Unearth. Goldfish counts the opponents' graveyards as one vanilla 5/5 each, so Rise is estimated generously there.

| List | Win by T8 | by T10 | Avg turn | Pod win | Pod out first |
|---|---|---|---|---|---|
| decklist.txt | 18.1 | 73.1 | 9.60 | 24.7 | 30.0 |
| decklist.txt, swaps | +0.7 | +2.0 | 9.55 | −0.4 | +0.8 |
| decklist.txt, swaps, Rise for Rune-Scarred Demon | +0.1 | +0.4 | 9.59 | −0.7 | +1.2 |
| lists/proposed.txt | 23.1 | 78.9 | 9.38 | 29.7 | 27.9 |
| proposed.txt, Rise for Rune-Scarred Demon | −0.8 | −1.8 | 9.43 | −0.5 | +0.4 |
| proposed.txt, swaps | +0.9 | +1.8 | 9.34 | +0.2 | +0.5 |
| proposed.txt, swaps, Rise for Rune-Scarred Demon | +0.2 | +0.1 | 9.37 | −0.2 | +0.9 |

**Verdict.** Rise does not help in either list: it takes back the whole gain of the swaps in goldfish (+1.8 → +0.1 by turn 10, below the noise), in the pod nothing is beyond noise. It is cast in only 7.5% of games (nine mana, and four creature cards in the graveyard); Greater Good, which fills the graveyard, is cast in about 14% and doesn't change that: the graveyard holds 1.8 creature cards on average at the end of turn 6. Rune-Scarred Demon (a six-mana body that tutors the best card) does more in the same slot. Pontus decides; `decklist.txt` and `lists/proposed.txt` are unchanged.
