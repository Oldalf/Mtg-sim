# Gale: deck plan

Dimir spellslinger mill combo (Gale, Waterdeep Prodigy + Scion of Halaster). Wins in one big turn by milling all three opponents. Run it with `npm run sim -- gale` (see the root README). How the deck plays, win lines and tutor targets for the table: `PRIMER.txt`. What the simulator models and its settings: `README.md`. This file keeps the AI's rules, why the list looks as it does, and what is still open (it used to be the root `PLAN.md`).

**Lists:** `decklist.txt` is the physical deck Pontus has at home (since 2026-11-15): `lists/proposed.txt` minus Drain Power, Unearth, Muddle the Mixture and Thunderclap Drake (not owned yet), replaced by Zombify (played as Unearth for now) and Reliquary Tower, Archmage's Charm and Secrets of the Dead from the original (the last two are the Secret Lair Gale print, easy to find). `lists/original.txt` is the list as first given. `lists/speed.txt` is the R5 pick (2026-11-17): `proposed.txt` with Merchant Scroll, Rain of Filth and Aetherize, for Pontus to decide on. Keep `decklist.txt` equal to what is on the table. **`lists/proposed.txt` is the adopted list** (Pontus, 2026-11-04). The other test lists from the rounds below were removed on 2026-11-14 (they are in git history); `logs/` holds Pontus's real games.

## Simulation rules

- 3 goldfish opponents at 40 life, 92-card libraries, 30% creatures (for Konrad chains), no interaction. Opponents' cards in logs are ignored. The simulator never plays on opponents' turns, so instant-speed value (Wizards of Thay's flash) isn't counted.
- **Win:** all three opponents dead by life, decking or poison. Two measures: any kill, and a kill with counter backup (a counterspell in hand and the mana to cast it afterwards).
- **Mulligans:** the first is free (a new 7), then London. The rule is in `mulligan.ts`: keep 3–4 lands, or 2 / 5 lands when the hand has a rock, reducer, cantrip or tutor; after the free mulligan 2–5 lands (1 land with one of those); always keep at 5 cards. It changes about 5% of games and no result beyond noise (the old 2–5 rule was already close), so it is mainly there to match how Pontus mulligans.
- Counterspells rank low in every ranking (opponents do nothing): judge them separately.

## How the AI plays

- **Turn planner:** at each decision it tries its best 4 plays on copies of the game (library reshuffled, so no peeking), plays out this turn and the next, and keeps the play that kills soonest or leaves the best position. Two rollouts, not one (one was consistently worse).
- **Kill finder:** a search of this turn's lines. It only runs when the cheap pre-check (`killReachable` → `finisherReachable`) sees a possible finisher, so a finisher missing there is silently never found; the tests go through the pre-check too.
  - Lines: Guildmage + Mindcrank; Guildmage + a big mill; kicked Cacophony + Monument exhaust; Mindskinner + Konrad; **Konrad (+ Mindcrank) + a big mill**; Unearth on Guildmage / Mindskinner; Emet-Selch recasts; poison (Prologue + Expansion Algorithm); Windfall.
  - **Konrad chains** count opponents' milled creatures on average, but a real chain can fizzle. So a line that relies on it counts only if it wins at least 90% of the time against random deals (`CHAIN_MIN`, `chainProb`). Konrad + Mindcrank + unkicked Cacophony wins only about 70%; kicked, 100%.
  - **Mana:** High Tide and Bubbling Muck stack (each copy adds +1 per Island / Swamp, including a recast via Gale), and the Island or Swamp that pays for them doesn't get the bonus. Energybending makes every land an Island and a Swamp. Untaps (Frantic Search, Snap, Unwind, Turnabout, Rewind) re-tap lands with all bonuses. Only Fetid Pools and Sunken Hollow are Island/Swamp-typed.
  - **Countering your own spell to trigger Gale:** An Offer You Can't Refuse (+2 Treasures), Unwind (untap 3 lands), Counterspell, Arcane Denial, Mana Sculpt, Dispel. Outside the kill, `self_counter_dev` does it with a cheap spell when another counter stays in hand (no measurable effect, left on).
- **Gifts Ungiven:** builds the pile whose worst split (the opponent chooses) is best; ideally every split wins this turn or the next. With Gale out it also considers finding only 2 instants/sorceries so both go to the graveyard. **Keep this rule** (agreed).
- **Tutors:** pick the card that makes a kill possible this turn or next; otherwise the missing piece closest to completion, or a counterspell if a combo is assembled. Tutoring for ramp on turns 1–4 changes nothing (`ramp_tutor`).
- **Log analyzer:** tracks a floating-mana pool from the taps (each tap adds what the permanent makes with the High Tide / Muck bonuses at that moment, spells pay after reducers, a cost the pool can't cover yet is owed and paid by the next taps; the pool empties at a new turn and at combat). Not in the log, so not subtracted: activated abilities, kicker / X, Offer's Treasures, so the estimate can be one too high.

## Current state

**The adopted list** (`lists/proposed.txt`), 4,000 games: kill by turn 6 / 7 / 8 **19.9 / 51.4 / 75.3%**, with counter backup by turn 8 **57.4%**, average kill turn 7.0. The original `lists/original.txt` was 10.2 / 31.9 / 55.7% (3,000 games, counter backup by turn 8: 36.0%).

**Changes vs `lists/original.txt`:** + Prologue to Phyresis, Expansion Algorithm, Turnabout, Muddle the Mixture, Spell Pierce, Pieces of the Puzzle, Energy Tap, Drain Power, 3 Island; − Jidoor, Cut Your Losses, Traumatize, Secrets of the Dead, Academy Wall, Emet-Selch, Archmage Emeritus, Archmage's Charm, Case of the Ransacked Lab, Baleful Strix, Reliquary Tower. 37 lands + Waterlogged Teachings. The step before the rituals is in git history (before 2026-11-14).

**The home list** (`decklist.txt`, 2026-11-15), 4,000 games, same seeds, after the engine changes of step 8: kill by turn 6 / 7 / 8 **13.0 / 38.9 / 65.0%**, with counter backup by turn 8 **49.8%**, average kill turn 7.16. On the same run `lists/original.txt` was 9.5 / 31.5 / 55.7% (backup by turn 8 36.4%, average 7.23) and `lists/proposed.txt` 16.5 / 45.8 / 70.9% (53.2%, 7.07). It'll Quench Ya! (one more generic mana, any spell) is in the Spell Pierce slot, counted as a plain counterspell and not re-tested (goldfish games don't show counters). Zombify is modelled as a dearer Unearth (`unearthMaxManaValue` in `roles.ts`: any creature, but 4 mana); Pontus plays it where Unearth would go. The regress baseline for `decklist.txt` was re-recorded; the six logs are checked against the list they were played with (`logLists` in `index.ts`).

**What the tests showed** (3,000 games per list, noise about ±2.6 points; goldfish only):
- **The 4 engines are dead weight.** Cutting Secrets of the Dead, Academy Wall, Emet-Selch and Archmage Emeritus together for Islands: +6 points by turn 7 / 8. None of them beats an Island alone (Wizards of Thay too, but its flash value isn't modelled).
- **Poison** (Prologue + Algorithm) is about 18% of all kills: +2.8 / +4.3 by turn 7 / 8.
- **Untap and ritual effects are the best additions:** Turnabout (0.27 €) was the best of its round (+3.7 by turn 7); Energy Tap for Baleful Strix +4.0, Drain Power about the same. One ritual captures the gain: both together didn't help. Baleful Strix did less than an Island.
- **Keep the land count:** cutting lands hurts (37 lands about −1 / −2.3 by turn 7 / 8 vs 38 with Rewind; 36 lands about −2.3 by turn 8). Pontus has played the deck a lot at 35 + 1 and expects 37 to play better than the goldfish numbers show.
- **The Case of the Ransacked Lab slot** doesn't affect goldfish speed (all replacements within ±1). Pieces of the Puzzle was chosen: a sorcery Gale can recast, and it puts instants and sorceries in the graveyard.
- **Protection** can't be measured: it is dead in a goldfish game, expect about 1–2 points by turn 8 per slot. Peregrine Drake / Cloud of Faeries as flying blockers cost about 0.5–1 point against Rewind.

**Rain of Filth (task R1, 2026-11-17)**, in place of one card of `lists/proposed.txt`, 4,000 games per list, same seeds, noise about ±2.2 points. Rain taps every land, then sacrifices them all for {B} each, so after it only floating mana is left for a counterspell: judge it by the backup columns, since a kill that a counter cannot protect is a coin flip against any one answer.

| Replaces (why) | By T6 | By T7 | By T8 | Backup T7 | Backup T8 | Avg turn |
|---|---|---|---|---|---|---|
| nothing (`proposed.txt`) | 18.5 | 48.8 | 74.1 | 29.2 | 54.3 | 7.04 |
| Mocking Sprite (asked) | +2.4 | +2.0 | +1.0 | +0.1 | +0.6 | 6.99 |
| Wizards of Thay (worst `--rank`, flash not modelled) | +3.0 | +2.7 | +0.8 | +1.0 | +1.5 | 6.97 |
| Personal Tutor (second worst tutor in `--rank`) | +2.2 | +1.9 | +0.4 | +1.2 | +1.4 | 6.98 |
| Focus the Mind (bad in `--rank`) | +1.8 | +2.0 | -0.2 | +0.2 | -1.2 | 6.98 |
| Thespian's Stage (bad in `--rank`) | +2.1 | +2.7 | +0.9 | +0.3 | +0.8 | 6.98 |
| an Island (Rain wants lands, so the land count is the test) | +1.9 | +2.2 | +0.2 | -0.9 | -0.4 | 6.98 |

Nothing is clearly real: only Wizards of Thay and Thespian's Stage reach +2.7 by turn 7, just above the noise, and every list gains less by turn 8 and almost nothing in the backup columns, which is the measure that matters for Rain. So Rain is a small speed-up on turns 6 and 7, not a protected win. If Pontus adds it, Wizards of Thay is the best card to give up (its value here is the flash, which is not modelled). Rain without a counterspell in hand is the part to avoid at the table.

**What a slow game misses** (`--diag`, task R2, `lists/proposed.txt`, 4,000 games, 2026-11-17):

| Measure | Value |
|---|---|
| Gale out by the end of turn 3 / 4 | 71.6 / 92.3% (average turn 3.24) |
| A whole combo package at hand by the end of turn 5 | 50.1% (average turn 4.88) |
| Untapped lands and rocks at the end of turn 3 / 4 / 5 / 6 | 0.21 / 0.51 / 0.98 / 1.75 |
| No kill by turn 6: no Gale | 0.7% |
| No kill by turn 6: Gale, but a package piece missing | 35.5% |
| No kill by turn 6: Gale and a package, but no line | 45.3% |

Gale is rarely the problem. About two turns pass between having the pieces and killing, so mana on the kill turn (or Gale's recast fuel) matters more than R1's Rain of Filth result suggested, and finding the last piece is the other third. The AI taps out every turn, so in goldfish it never pays the price of holding a counterspell up: see R3 in the root `PLAN.md`.

**Holding protection and instant speed** (task R3, 2026-11-17, `lists/proposed.txt`, 4,000 games, same seeds). `hold_counter`: once Gale is out, keep the mana for the cheapest counterspell in hand untapped on our turn. `opponents_end_step`: at the end of the turn before ours, cast instants (and sorceries with flash) with the mana left over. Both off by default.

| Settings / list | By T6 | By T7 | By T8 | Backup T7 | Backup T8 | Avg turn |
|---|---|---|---|---|---|---|
| default | 18.5 | 48.8 | 74.1 | 29.2 | 54.3 | 7.04 |
| hold_counter | 13.6 | 38.0 | 65.8 | 20.8 | 46.4 | 7.17 |
| opponents_end_step | 18.5 | 48.8 | 74.1 | 29.2 | 54.7 | 7.04 |
| both | 14.0 | 40.0 | 67.3 | 22.3 | 47.7 | 7.15 |
| both, Emergence Zone for an Island | 13.6 | 39.3 | 66.7 | 21.6 | 46.7 | 7.16 |
| both, Borne Upon a Wind / Quicken / Leyline for Mocking Sprite / Personal Tutor / Thespian's Stage | 13.3 | 39.3 | 65.8 | 21.8 | 47.5 | 7.15 |

Keeping a counterspell up costs about 9 to 11 points by turn 7, and the backup measure drops with it (the setup comes later). The window alone changes nothing, since the AI taps out; with mana held up it casts 0.4 spells per game and wins back about 2 points. The flash enablers add nothing beyond noise: Wizards of Thay already gives flash and the deck has few sorceries worth casting at the end of a turn. So instant speed is not where Gale's speed is; the honest price of playing with protection up is. Not modelled: using the held counterspell (goldfish opponents do nothing), and a kill in the window.

**Speed swaps within about 15 €** (task R5, 2026-11-17, against `lists/proposed.txt`, 4,000 games, same seeds, noise about ±2.2; the second number is with `hold_counter` and `opponents_end_step` on, as at the table; prices from Scryfall's data of 2026-11-13).

| Swap (€) | By T7 | Backup T8 | Avg turn |
|---|---|---|---|
| Merchant Scroll for Personal Tutor (4.23) | +2.0 / +1.8 | +3.6 / +3.9 | 7.02 / 7.15 |
| Rain of Filth for Wizards of Thay (4.47) | +3.3 / +3.4 | +1.3 / +1.9 | 6.97 / 7.08 |
| Sapphire Medallion for Mocking Sprite (6.03) | +1.2 / +1.2 | +1.3 / +1.0 | 7.03 / 7.14 |
| Aetherize for Wizards of Thay (0.53) | +0.2 / +0.1 | -0.2 / -0.4 | 7.04 / 7.15 |
| Mnemonic Wall for Focus the Mind (0.24) | -0.8 / -1.3 | -1.3 / -2.2 | 7.04 / 7.14 |
| Merchant Scroll + Rain of Filth (8.70) | +5.6 / +5.2 | +4.9 / +5.9 | 6.94 / 7.08 |
| ... + Aetherize for Mocking Sprite (9.23) | +5.6 / +5.1 | +5.4 / +5.3 | 6.96 / 7.08 |
| ... + Sapphire Medallion for Mocking Sprite, Aetherize for Focus the Mind (15.26) | +5.6 / +5.2 | +3.5 / +4.2 | 6.92 / 7.06 |

Merchant Scroll for Personal Tutor alone at 16,000 games (2026-11-17, the trial run of `/test-swap`, noise ±1.1): by T7 +1.5 / +1.3, **backup by T8 +3.9 / +3.7**, average turn 7.05 / 7.15. The by-turn columns are just above noise; the backup gain is real.

**The pick: `lists/speed.txt`** = `proposed.txt` with Merchant Scroll for Personal Tutor, Rain of Filth for Wizards of Thay and Aetherize for Mocking Sprite (about 9.25 €). At 16,000 games (noise ±1.1): kill by turn 6 / 7 / 8 21.6 / 52.7 / 76.5% against 17.9 / 48.0 / 73.7%, **with backup by turn 8 58.9% against 53.7%**, average turn 6.97 against 7.06. Merchant Scroll finds High Tide or a counterspell, so it lifts the protected kills most; Rain of Filth lifts the speed; Aetherize costs nothing in goldfish and is there for the creature decks. Sapphire Medallion and Mnemonic Wall add nothing. With Wizards of Thay out the flash window has nothing to give sorceries flash; R3 showed that is worth little.

**In the pod** (task R6, 2026-11-17, 4,000 games per run, noise about ±1.6 points; 25% is an even share in a 4-player pod). Gale's win rate, and in brackets the share of its games where it was the first player out.

| Gale's list | With Helga, Ardyn, Teval | With Helga, Thantis, DnD |
|---|---|---|
| `decklist.txt` (home) | 31.4% (51.9%) | 26.5% (56.7%) |
| `lists/proposed.txt` | 34.9% (49.1%) | 31.3% (54.0%) |
| `lists/speed.txt` | **38.9%** (47.2%) | **35.2%** (50.8%) |
| `speed.txt` with Mocking Sprite instead of Aetherize | 38.5% (47.7%) | 35.2% (51.1%) |

Each step is worth about 4 points in both pods: home list to proposed, proposed to speed. Gale wins when it is fast (average win turn 6.9 to 7.4) and is otherwise often the first one out (about half its games, nearly all to life loss). Aetherize changes nothing measurable: the pod casts it only against a lethal or big attack (`engine/game/game.ts`), which is rare, so its slot is a free choice. The DnD / Helga / Thantis pod stops a third of Gale's win attempts (against about 11% with Ardyn and Teval).

## Pontus's real games (`logs/`)

| Game | Result | What the analysis found |
|---|---|---|
| 1 | T7 Mindskinner + Konrad | No missed kill. Led to AI fixes: Aqueduct T2 → Gale T3, rock before Scion, Windfall when the hand is mostly instants. |
| 2 | T6 Guildmage + kicked Cacophony | Led to the self-counter tricks (Offer / Unwind) and Gifts piles. The kill was set up at the end of turn 5. |
| 3 | T6 Mindskinner | No missed kill; the earliest possible (Mindskinner can't attack the turn it is cast). |
| 4 | T7 kicked Cacophony → Konrad → Mindcrank loop | Found a simulator bug (the pre-check didn't know Konrad + mill); fixed. Turn 6 is "no kill" (the unkicked chain wins about 68%), turn 7 a kill, as played. |
| 5 | T6 Guildmage + Cacophony with 2 High Tides + Muck | Led to stacking High Tide / Muck and the floating-mana tracker. The analyzer finds the kill right after Wishclaw fetches Cacophony. |
| 6 | T9 Guildmage + Singularity Rupture (a stuck game, adopted list) | No kill missed. Land drops missed on turns 5–6 (a Swamp sat in hand); from turn 7 the graveyard had no sorcery for Gale. The AI with the same draws kills by turn 7 in 46%, mostly from sequencing. |

More logs help most when they show a line the simulator hasn't seen, or a stalled game (turn 9+). A sixth game with the same line adds little. Run `npm run sim -- gale --analyze logs/<file>.txt -d lists/proposed.txt` on each.

## Thunderclap Drake in the kill search (step 11, T3, 2026-11-18)

The kill search can sacrifice Thunderclap Drake ({2}{U}) when Gale has been cast: the next spell from hand is copied once per Gale cast, the copies resolving before it (after Gale's recast). Only spells whose copy resolves exactly as the search counts it are copied (Cacophony, Traumatize, Cut Your Losses without casualty, the rituals, High Tide, Muck, Turnabout, Frantic Search, Drain Power); nothing else is cast while copies wait. The rule is the engine's (`engine/game/spell-copies.ts`); kill-play makes the copies with the search's rules (`resolveThunderclapDrakeCopies`). Tests: two kill checks and one line played for real (`tests/kills.test.ts`).

16,000 games each, same seeds, default settings, eco; before / after the change (noise about ±1.1, but on the same seeds the change only moves games where a Drake line is found):

| list | by T6 | by T7 | by T8 | backup T7 | backup T8 | avg turn |
|---|---|---|---|---|---|---|
| `proposed.txt` | 17.9 / 18.0 | 48.0 / 48.1 | 73.7 / 73.9 | 28.2 / 28.2 | 53.7 / 53.8 | 7.06 / 7.06 |
| `speed.txt` | 21.6 / 21.7 | 52.7 / 52.8 | 76.5 / 76.7 | 33.1 / 33.1 | 58.9 / 58.9 | 6.97 / 6.97 |

Verdict: within noise; the Drake is a cost reducer first. Its sacrifice costs {3} in all ({2}{U} plus the {1} it no longer saves), so a copy pays off only when it finishes a kill (a second Cacophony against small libraries). `decklist.txt` doesn't play the Drake, so its results don't change.

Found on the way (for T5): `--test` checks kill misses on `decklist.txt` only. On `proposed.txt` and `speed.txt` there were already 12 and 22 kill misses in 2,000 games before this change (9 and 23 after; none of them in a line that sacrifices the Drake): Singularity Rupture or Expansion Algorithm short of mana after Signets, Fellwar Stone or Rain of Filth, the "kill-search mana leftovers" below.

## Why Gale is the first one out in the pod (step 11, T4, 2026-11-18)

2,000 logged pod games, `lists/speed.txt` against Helga, Ardyn and Teval (full power). Gale went out first, to life loss, in 901 games (45%):

- **When:** round 7 in 502 of them, round 6 in 205, round 8 in 150 (round 5 or earlier: 8).
- **Who:** Teval takes 24.8 of Gale's 40 life per game on average, Ardyn 11.3, Helga 8.9, nearly all of it in combat (drains: Ardyn 2.6). Two or three players attack Gale in 796 of the 901 games, about 5 attacks per game. Gale ends its last turn at 17.5 life on average, and the biggest single hit it takes averages 23.7: one round of attacks finishes it.
- **Why the attacks go to Gale:** an attacker picks the opponent where its attack does the most damage that gets through (+1000 for a kill, `planAttack` in `engine/game/game.ts`), plus up to 12 for the biggest threat (`threatPreference`, "leader"). Gale has almost no creatures, so nothing is blocked and every attacker's best plan is Gale; once Gale is low, the kill bonus finishes it.
- **What Gale held:** at the end of its last turn, a counterspell in most of these games (Spell Pierce 154, Dispel 148, Counterspell 145, Unwind 139, An Offer 123, Mana Sculpt 110, Arcane Denial 88), Aetherize in 33 and a creature card in 60. Gale casts 0.22 answers per game against the others, the same as in the games it survives: its counterspells wait for its own win. In these games it never got that far (0.03 win attempts per game, against 0.74 in the others).

So Gale dies because it is slow in those games and is the open target, not because one deck singles it out. Its counterspells sit in hand while the creatures that kill it are cast.

**What Pontus chose (2026-11-18), and what it does.** Pontus: Aetherize should be used sooner (bouncing a big board costs that player turns and leaves them open to the others); countering an opponent's threat is worth it when Gale is in danger; blockers are fine; Gale never attacks unless forced (goad, Thantis), the Mindskinner combo aside; the attackers' rule stays. Built (`decks/gale/game.ts`, `config.ts`; the engine hooks `podWantsToCounter` and `biggestAttackNextTurn` are IDENTICAL for every other deck):

- Gale's creatures never attack in a pod (only the Mindskinner, and creatures the engine forces to attack).
- In danger = the biggest opposing board would leave Gale at `chump_life` (20 for Gale, 10 for the others) or less next turn. Then Gale counters an opponent's creature spell or a spell of weight 60+, and keeps Aetherize's mana open.
- Aetherize is worth a counterspell in a pod (kept, not discarded: 17 discards in 2,000 games instead of 152).
- `chump_life` 20: Gale casts blockers and chump-blocks with its cheap creatures earlier.

4,000 games, same seeds, `lists/speed.txt`; goldfish games are IDENTICAL (none of this happens outside a pod). Gale's win rate (first out in brackets):

| | With Helga, Ardyn, Teval | With Helga, Thantis, DnD |
|---|---|---|
| Before | 38.6% (47.3%) | 35.0% (51.0%) |
| **After** | **50.3% (30.6%)** | **44.6% (37.2%)** |

Which part does it (Helga, Ardyn, Teval; each part turned off on its own): without the counters 50.2% (30.9%), without the Aetherize changes 50.1% (31.1%), with Gale attacking again 39.4% (46.0%), with all three off (only `chump_life` 20 left) 38.7% (47.4%). **Nearly all of it is not attacking:** Gale's attacks tapped its few creatures, so it had no blockers and was everyone's best target. The counters (0.35 answers per game, from 0.22) and Aetherize happen, but rarely enough to change little.

## Planner speed and kill-search mana (step 11, T5, 2026-11-18)

**Planner speed.** New engine setting `planner_close` (0 = off, the default for every deck): the planner only compares plays whose score is within this much of the best one, and when only one is that close it plays it without rollouts. Scores run 0 to 100. 16,000 games, same seeds, `decklist.txt`, full power (noise about ±1.1); time is the whole run on 16 cores:

| setting | by T6 | by T7 | by T8 | backup T7 | backup T8 | avg turn | time |
|---|---|---|---|---|---|---|---|
| default (planner always) | 14.7 | 42.6 | 69.1 | 25.2 | 50.6 | 7.13 | 224 s |
| `planner_close=10` | 13.3 | 43.6 | 70.5 | 25.8 | 52.0 | 7.16 | about 159 s (−29%) |
| `planner_close=25` | 14.6 | 43.1 | 69.8 | 25.4 | 51.4 | 7.13 | about 178 s (−21%) |

(The `--set` runs play the default games first; their time is the total minus the default's 224 s.) Both are within noise; 10 sits at the edge on by T6 (−1.3) and by T8 (+1.4). **Pontus chose 25 (2026-11-18): Gale's default** (`config.ts`; the engine default stays 0).

**Kill-search mana leftovers.** The three in the old Open list came from the outside-mana counters that `SearchMana` (`engine/game/search-mana.ts`) replaced: it taps each source once, when a payment needs it. Tests show all three hold now (`tests/kills.test.ts`: a Signet's mana spent on High Tide is gone; a Sunken Hollow that paid for High Tide adds nothing after Muck, 7 -> no and 9 with a 4th Island; and two lines played for real, where the game taps what the search tapped). No change was needed.

**The kill misses on `proposed.txt` and `speed.txt`, all fixed.** With `planner_close` 25 there were 11 and 32 in 2,000 games; now 0 and 0 in 4,000 (and 0 in 300 seeds on `decklist.txt`). Each was a place where the search counted mana the game could not make, or the game tapped differently from what the search planned:

1. Curious Homunculus's instant-only mana sits in the search's pool from the start, so spending it recorded no tap; the game paid from the recorded lands and kept the Homunculus, short later (seeds 332, 371). Now the payment records a tap of an instant-only source.
2. The search fed that mana to a filter land's {1} (an ability): Konrad "paid" from 4 lands + Homunculus (seed 1847). A filter is never fed instant-only mana now.
3. Rain of Filth in the search tapped a filter land without feeding it (a phantom mana, seed 874), and left an unfed one untapped after sacrificing it. Now the others are tapped first and feed it; every land is gone after.
4. Rain of Filth in the game tapped lands in battlefield order with "short of {B}": a filter could be tapped with an empty pool, or eat the blue the line needed (seed 360). Now it matches the search: other lands first, then the filter fed colourless, black, blue.
5. Under Energybending, a pain land (Underground River) got no High Tide / Muck bonus in the game (seed 565); and the search recorded every land as "any colour", so the game could not find the planned land. The bonus now applies to pain lands too; the search records a land's own kind.
6. The colours of flexible sources (Command Tower, Arcane Signet, Sunken Hollow, an Energybent land, a filter) were chosen anew by the game, often differently from the search (seeds 856, 1250, 1459, 1704). The search now records the colour each one made (`PaymentRecord.colours`) and the game makes the same; it taps every planned source, also when the cost is paid already (the search floats the rest, seed 1698), filters last.
7. Windfall in the goldfish game made the opponents discard but never draw (seed 1416). They now draw as many as the biggest hand, as the search counts it (pods unchanged: the arena handles that).

Tests: `engine/game/search-mana.test.ts` (Homunculus tap, filter feeding, Rain of Filth, recorded colours), `tests/kills.test.ts` (Rain of Filth with a filter land played for real, Windfall's draws). Every other deck IDENTICAL; the pod run changes only through Gale's games (with `planner_close` 0: Gale 34.5% -> 35.0% wins in 200 games). Without the planner change, the fixes alone change 12 / 7 / 14 of 600 regress seeds on `decklist.txt` / `original.txt` / `proposed.txt`.

**Gale's results after T5** (`planner_close` 25 and the fixes), 16,000 games, same seeds, full power; before / after (before: `decklist.txt` from the planner table above, the other two from the Thunderclap Drake table, both the code before T5):

| list | by T6 | by T7 | by T8 | backup T7 | backup T8 | avg turn |
|---|---|---|---|---|---|---|
| `decklist.txt` | 14.7 / 14.7 | 42.6 / 43.1 | 69.1 / 69.7 | 25.2 / 25.3 | 50.6 / 51.3 | 7.13 / 7.13 |
| `proposed.txt` | 18.0 / 17.2 | 48.1 / 47.6 | 73.9 / 73.5 | 28.2 / 28.1 | 53.8 / 54.5 | 7.06 / 7.08 |
| `speed.txt` | 21.7 / 20.9 | 52.8 / 52.9 | 76.7 / 77.0 | 33.1 / 32.9 | 58.9 / 59.8 | 6.97 / 6.99 |

All within noise; the win with counter backup by T8 is up about 0.7 to 0.9 everywhere (lines that missed before now win). `decklist.txt` took 193 s instead of 224 s.

## Open

- Pontus's goldfish feedback on the adopted list; whether to add a protection card, and for what.

## U3: Mana Sculpt's mana (2026-12-03)

Mana Sculpt is an engine rule (`card-rules/cost-and-mana.ts`): with a Wizard out (Gale, Guildmage, Baral, Wizards of Thay), countering our own spell gives {C} equal to the mana spent on it as our next main phase begins (main phase 2 when it was cast in main phase 1), the same delayed mana as Mana Drain (`addColourlessManaAtNextMainPhase`). In a pod, an opponent's spell gives its mana value. The kill search doesn't count it: a kill is one main phase, and the mana comes in the next. `weCounteredOurOwnSpell` now takes the countered spell and the mana spent on it.

4,000 games, same seeds: identical (by turn 8 69.5%, average 7.14; 0 of 600 regress seeds differ, kill misses 0). The self-counter outside a kill is rare and the mana comes after it. Pod of 400 (with Meren, Sam & Frodo, Aesi): Gale 29.8 → 30.5%, within noise. Only the regress baseline's saved test output differs (the new test).
- Housekeeping: `lists/` holds `original.txt`, `proposed.txt` and `speed.txt`; older test lists and cut tests are in git history.
