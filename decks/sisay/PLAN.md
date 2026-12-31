# Sisay (Sisay, Weatherlight Captain): deck plan

Five-colour legends combo, cEDH (bracket 5), Pontus's own deck. Sisay fetches legends until two untappers make endless mana, then Mount Doom is untapped again and again, or (under a Silence effect) Deadpool's text makes the opponents draw their libraries out. Three lists: `decklist.txt` (the Swaney classic), `lists/pontus_mixed.txt` (his own mix, below) and `lists/swaney_new.txt` (Swaney's newest list since 2026-12-09, with Fleet Captain Christopher Pike and Worldly Tutor; the results before that date are of his September list, which it replaced). Run it with `npm run sim -- sisay` (see the root README); the cEDH plan is step 13 of the root `PLAN.md`.

## Files

- `index.ts`: deck registration, the two numbers' names, `--diag` measures.
- `config.ts`: the settings (`max_turn` 10, `opponents_end_step`, `fetch_order`).
- `cards.ts`: card names, `VALUE` (how much the AI wants each card out), `HOLD` (never cast in a goldfish game), the counterspells.
- `SOULTRADER_LINE` in `game.ts` (on `engine/game/combo-line.ts`): when the tutors and the planner go for Soultrader.
- `fetch-order.ts`: what Sisay fetches first, plain data; `--set fetch_order=1` the primer's order, `2` the Ioreth line first.
- `game.ts`: `SisayGame`: the two numbers, what to fetch and tutor for, the colours, the loop overrides.
- `candidates.ts`: everything the AI may do now, with a score.
- `loops/`: the win (one file per step, `index.ts` first): a short search on copies finds a mana round and a Mount Doom round; else the Deadpool draw-out.
- `mulligan.ts`: which hands to keep (plain data).
- `tests/sisay.test.ts`: Sisay's search, the tutors, the loop boards, Deadpool and the draw-out.
- The card rules are the engine's: `engine/card-rules/mana-sources.ts` (C2b), `tutors-onto-battlefield.ts` (C2c), `untappers.ts` (C2d), Deadpool in `copies.ts` (C2g).

## How the deck wins (Pontus, 2026-12-06)

- Endless mana from two untappers that untap each other and a mana source (Ioreth and Marvin, Derevi and Emiel, with Tyvar or Shang-Chi for summoning sickness), then endless Mount Doom untaps: 1 damage to each opponent per round.
- Combat damage counts too.
- The Deadpool draw-out (2026-12-06): with endless mana and no Mount Doom round, only under a Silence effect (Silence, Teferi, Time Raveler, Ranger-Captain of Eos, Lavinia, Deafening Silence, Veil of Summer): Emiel blinks Deadpool, who exchanges text boxes with Sisay; she sacrifices herself with his text ({3}: each other player draws a card), goes to the command zone and is cast again; repeated until the opponents' libraries are empty.

## Simulation rules (agreed 2026-12-06)

- **Opponents:** 3 goldfish at 40 life. **Win:** all three at 0, by turn 10 (`max_turn` 10).
- **Second number:** the win protected: Teferi, Time Raveler on the battlefield as the combo starts, or a counterspell we could cast at that moment: Pact of Negation, Fierce Guardianship (Sisay out), Mental Misstep (more than 2 life), Force of Will (another blue card to exile) for free; Flusterstorm, Force of Negation, Mindbreak Trap, Swan Song with the mana left.
- **Sisay** is activated at the end of the opponents' turns, with the mana kept from our turn (`opponents_end_step`).
- **Goldfish opponents never pay for Smothering Tithe.**
- **Two busy opponents** (`busy_opponents` 2, Pontus 2026-12-07, C2l): from our turn 3, two of the three opponents cast two spells each turn, one noncreature: Lotho makes a Treasure for each, The Queen of Dale recruits for each, The Cabbage Merchant makes a Food (two Foods tap for one mana). The third casts nothing. A discard keeps the pieces of the win (value 90) and the counterspells (value 70).
- **Loops:** three rounds are played for real, then the rest is shortcut; the damage goes through `damageOpponent`. The draw-out: the opponents' libraries (92 cards at the start, one fewer each turn) are counted; one with none left is out. Goldfish games only for now.
- **Sisay** goes to the command zone when she would go to the graveyard (a deck rule for now: the engine sends a dead commander to the graveyard).
- **Counterspells, removal and protection** are held (no targets in a goldfish game). Imposter Mech is cast in a pod only, to copy an opponent's creature with an enter trigger.
- **Not modelled:** Emiel's {G/W} counters, Agatha's Soul Cauldron's exile and the abilities it gives (only its "any colour for creatures' abilities" is), Marvin copying mana abilities, Derevi tapping the opponents' permanents, Teferi's -2 and -7, Chord's convoke, Nature's Rhythm's harmonize, Ranger-Captain's sacrifice outside the draw-out, Delighted Halfling's coloured mana for legends, Tataru's and Forbidden Orchard's opponent side. Played generically (by type and cost): Colossal Skyturtle, Esper Sentinel, Gran-Gran, Lavinia, Mystic Remora, Teferi, Time Raveler's +1 and -3 (his lock on the opponents' spells is modelled, goldfish games only), Wan Shi Tong, Boseiju and Otawara (as lands); in the new list also Chatterfang, Warren Soultrader, Liliana the Faultless, Deafening Silence; Fleet Captain Christopher Pike's "No" (tap two of the opponents' creatures). Mana Vault is used once (its {4} untap in the upkeep is not modelled).

## How the AI plays

- **Mana first:** fast mana and mana creatures by `VALUE`, then Sisay.
- **Sisay aggressively** (Pontus, 2026-12-06): her search is offered on our own turn (score 90, above every spell but Sisay herself and the loops) and in the end step window, whenever we can pay WUBRG; nothing is held back for the end step (`hold_wubrg` 0). What she fetches makes the mana for the next search, and a land, an artifact, Kinnan, or a creature with Samut, Tyvar or Shang-Chi out helps the same turn. The setting's other rules, for comparison: 1 keeps WUBRG for the end step unless a fetched creature taps at once, 2 unless the fetch helps this turn. 500 games, by turn 6 / 7 / 8 / 10: rule 1 21.0 / 43.8 / 65.6 / 89.4%, rule 2 23.4 / 45.8 / 67.8 / 90.2%, rule 0 36.2 / 62.0 / 81.2 / 93.4%.
- **Lands:** white first while Sisay waits in the command zone; Crop Rotation only for Gaea's Cradle (three creatures) or Mount Doom (a loop may be on the board), never for a fetch land (the engine leaves a fetch land put onto the battlefield uncracked).
- **The 9-mana line** (C2l): when the fetch order's pick for Sisay leaves no second search, each legend of the order is tried on a copy of the game, searching again while it can, and the one that gives the most searches is fetched (Shang-Chi before Selvala with WUBRG + WUBR: his GG pays the next search and feeds Selvala's {G}).
- **The planner's look-ahead** skips the loops (the real game tries them first): nine times faster, a few points slower (C2f).
- **What to fetch:** Sisay, Green Sun's Zenith, Chord of Calling and the X searches take the first card of the fetch order they can find. A tutor to hand or top takes it when Sisay can't fetch it herself (not out, or it costs her power or more), else the card wanted most out.
- **The loops** (`loops/`): when the board may hold a loop (Mount Doom or Sisay out, and two untappers, or a blink and a creature with an enter trigger), a depth-4 search on copies looks for a round that leaves the pieces as they were with more mana. With endless mana, Sisay fetches what she can first; then a Mount Doom round that lowers the opponents. The pieces' own mana is kept out of payments while a round is played. The loops are tried once per board (turn and battlefield): without a Mount Doom round, playing the mana again changed nothing and filled the log (one game had 1,293 blinks).
- **The loops come first** (C2h): Sisay's `plan` takes the loop play before the planner compares plays (its look-ahead games skip the loops, so it dropped them whenever another play could be made). A damage round waits until a mana round still works after it (Selvala's {G}); the loop search tries sources of any colour first (Gaea's Cradle makes green only, Mount Doom needs {B}{R}).
- **Shang-Chi** (C2h): his mana (two of one colour) pays our creatures' abilities: with Ioreth and Marvin untapping him and each other, endless mana for Sisay's search, Emiel's blink and Selvala. **Agatha's Soul Cauldron**: Sisay's WUBRG may be paid with any mana.
- **Turn 2** (C2h): while Sisay waits in the command zone, white sources are tapped last for generic mana. **Deadpool** is held (cast only in the draw-out).
- **The Deadpool draw-out** (`loops/draw-out.ts`): when the loops find endless mana and no Mount Doom round, Sisay fetches what is missing (Emiel, then Lavinia or Teferi, Time Raveler when no Silence effect is at hand, Deadpool last: his exchange costs Sisay her search); a Silence effect is put in place (one out already works, Ranger-Captain is sacrificed, Silence or Veil of Summer is cast); then the rounds. Deadpool never exchanges outside this line.
- **Ioreth and Marvin alone don't kill:** Ioreth's second untap is for two legendary *creatures*, so Mount Doom (a land) needs the "untap one" the mana round already uses. The classic list wins from there by fetching Derevi and Emiel (a test checks this).

## First results (2026-12-06)

Classic list (`decklist.txt`), 500 games, eco mode (noise about ±2 points):

| Win by turn | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| Win | 3.8 | 14.0 | 29.0 | 41.4 | 53.4% |
| Win holding a counterspell we could cast | | | | | 38.4% |

- Every win by turn 10 is a Mount Doom loop (53.4%); combat alone never got there. 90th-percentile game: no win by turn 10.
- 8,000 games (the mulligan comparison below): 57.4% by turn 10, 39.3% holding a counterspell, average winning turn 8.29.
- **New list (`lists/swaney_new.txt`): no win in 50 games.** It has Ioreth and Marvin but no Derevi or Emiel, so it gets endless mana and no Mount Doom round (above). Its kill is through cards not modelled yet: to ask Pontus.
- **Speed** (eco, 300 games): Sisay classic about 10 s, Gale 8 s, Edgar 9 s. The new list about 190 s (50 games in 31 s): it searches again on every new board, for a kill it can't find. Runs for cEDH decks: 300 to 500 games (Pontus, 2026-12-06).
- Logged runs of 16,000 games failed ("Invalid string length") before the once-per-board fix; use `--no-log` for big runs.

## After C2f (the early turns, 2026-12-06)

Classic list, 500 games, eco (52 s; Gale about 13 s):

| Win by turn | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| Before C2f | 6.4 | 27.0 | 50.8 | | 78.6% (after the first fix only; 3.8 / 14.0 / 29.0 / 41.4 / 53.4% at C2e) |
| After C2f, WUBRG held for the end step | 18.0 | 42.2 | 64.2 | 80.2 | 88.8% |
| After C2f, Sisay aggressively (`hold_wubrg` 0) | 36.2 | 62.0 | 81.2 | 89.2 | 93.4% |
| The same, holding 1+ protection | | | 61.4 | | 72.6% |

Fastest win turn 4; interaction held up at the end of turn 4: 49% of the games going on; 1.93 tutors before a win; 65 s for 500 games. Pontus's own goldfish games: always by turn 6 without protection, by turn 7 holding it. Still a gap: C2g (the Deadpool kill) and C2h (the kill turn).

## After C2g (the Deadpool draw-out, 2026-12-06)

Classic list, 500 games, full power (16 s; Gale 9 s):

| Win by turn | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| After C2f | 36.2 | 62.0 | 81.2 | 89.2 | 93.4% |
| After C2g | 37.0 | 63.6 | 82.6 | 89.6 | 93.4% |
| The same, holding 1+ protection | | | 64.8 | | 74.8% |

15.6% of the wins are the draw-out (`--diag`), mostly on turns the game was won anyway: within the noise (±2). Game 7 of `--trace 7`: Mount Doom out, but the endless mana was green only (Gaea's Cradle) and Mount Doom needs {B}{R}: the draw-out under Teferi, Time Raveler won instead. Tutors before a win 2.42 (1.93 after C2f).

## After C2h (the kill turn, 2026-12-07)

Classic list, 500 games, eco (25 s):

| Win by turn | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| After C2g | 37.0 | 63.6 | 82.6 | 89.6 | 93.4% |
| After C2h | 45.2 | 70.6 | 85.6 | 91.0 | 94.9% |
| The same, holding 1+ protection | | | 65.0 | | 73.6% |

The slow tail (90th percentile) is turn 9 (no win by turn 10 before); 1.84 tutors before a win; the draw-out 1.1% of the wins (most boards that lacked a Mount Doom round now find one). The biggest gain was the loops being taken at all when other plays were possible.

## After C2i (the new list's pieces, 2026-12-07)

New engine rules: Chatterfang, Warren Soultrader, Liliana the Faultless, Deathrite's drain, Gran-Gran's loot (when she taps for an ability or attacks, not for mana), Agatha's Soul Cauldron in full. New loops: the Squirrel Treasures (Soultrader, Chatterfang and Liliana: endless mana of any colour, life-neutral; without Liliana, Treasures for 1 life each pay Sisay's search for her), Deathrite's drain as a damage round (each round for real: it needs an instant or sorcery card), and the abilities the Cauldron gives count as loop pieces.

| Win by turn | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| Classic, 500 games (25 s) | 45.8 | 71.2 | 86.2 | 91.4 | 95.0% |
| New list, 300 games (128 s) | 0.0 | 0.0 | 0.0 | 0.0 | 2.0% |

The new list makes endless mana (Formidable Speaker, Ioreth, Marvin, Selvala) and Sisay fetches every legend, but Ioreth and Marvin are only two copies of "untap two legends": each round leaves one of them tapped once an untap goes to Mount Doom, Deathrite or the Speaker (not legends). A third copy kills on a hand-built board (Ioreth exiled with the Cauldron, +1/+1 counters on two legends, Marvin: Mount Doom; the same with Deathrite and 20 instants). The AI doesn't build the third copy yet: which card makes it is Pontus's question (below).

## After C2j (the new list's untap lines, 2026-12-07)

Pontus's game 2 and the Discord's lines: Gran-Gran loots whenever she becomes tapped (for mana too); Soultrader starts the Squirrels with a spare creature; with endless mana and no damage round, Deadpool enters as Badgermole Cub (earthbend on Mount Doom: a legendary creature, so Ioreth and Marvin take turns untapping it), else he takes Ioreth's text box and she sacrifices herself (or Neoform sacrifices her), the Cauldron exiles her and Katilda's counters give her untaps to every creature. With three or more such legends the round is built: one untaps Mount Doom (or Deathrite), the next untaps it and the third, the third untaps the second.

| Win by turn (500 games) | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| Classic (8 s) | 46.0 | 71.4 | 86.2 | 91.6 | 95.2% |
| New list after C2i | 0.0 | 0.0 | 0.0 | 0.0 | 2.0% |
| New list after C2j (76 s) | 18.8 | 38.2 | 50.4 | 64.8 | 77.0% |

The new list: fastest win turn 4, a quarter of its wins by combat (C2k models that line properly), holding 1+ protection by turn 10 55.2%. It is still well behind the classic list.

## After C2k (combat, 2026-12-07)

Pontus's rule: each opponent blocks one attacker sent at it (the setting `blockers_per_opponent`, 1); an attacker's damage goes to its own opponent only, and the biggest attackers go at the opponents closest to dead first. With endless mana and no damage round, Katilda's counters for ever (Ioreth's copies untap her; Ioreth and Marvin taking turns is enough, she is a legendary creature), then the attack: six attackers with haste (Samut) or no summoning sickness kill all three.

| Win by turn (500 games) | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| Classic (8 s) | 44.6 | 70.6 | 86.2 | 92.4 | 95.6% |
| New list after C2j | 18.8 | 38.2 | 50.4 | 64.8 | 77.0% |
| New list after C2k (100 s) | 24.4 | 46.4 | 64.0 | 77.2 | 87.8% |

The new list: 11.2% of its wins after endless counters, a third of its wins in combat, holding 1+ protection by turn 10 60.8%.

## Pontus's game 1 (`logs/game_1_ioreth_marvin_no_prot.txt`, 2026-12-07)

On the draw, no mulligan: Esika, Tundra, Enlightened Tutor, Volcanic Island, Mana Confluence, Scrubland, Relic of Legends. A turn-4 win: T1 Mox Amber and Enlightened Tutor for Sol Ring; T2 Sisay; T3 Relic of Legends and Sisay's search; T4 Shang-Chi and Ioreth, then Ioreth, Marvin and Shang-Chi make the mana for Derevi, Selvala, Emiel and Mount Doom.

- **Rules slips** (Pontus had read Sisay's search as "mana value up to her power"): on T3 she was 2/2 (Mox Amber and the Cauldron are colourless) and could only find mana value 0 or 1, so Agatha's Soul Cauldron (2) was not a legal fetch, nor Shang-Chi (2) on T4. Mana Confluence is tapped twice without an untap; Sisay's power bonus is one too high at the end; Mount Doom is exiled and returned (Emiel blinks creatures only: Derevi untapping it is the legal way, and he had both). A legal line likely still wins on turn 4 (Ragavan on T3 makes Sisay 3/3).
- **What it showed:** the Ioreth, Marvin and Shang-Chi loop (now modelled), Agatha's Soul Cauldron paying WUBRG with Sol Ring (now modelled), and two AI misplays: Relic over Sisay on turn 2 (the payment), Deadpool cast as a creature (both fixed).
- **`--analyze`** (the AI with his hand and draws, 200 runs, eco): before C2h 0% by turn 4, 64% by turn 5; after C2h 100% by turn 5. Turn 4 isn't reachable there: in the log's order Ioreth and Shang-Chi come late, and his turn 4 used the two slips.

## Pontus's game 2, the new list (`logs/game2_swaney_new.txt`, 2026-12-07)

A turn-4 win, no mulligan. T1 Ancient Tomb, Mox Diamond (Otawara), Gran-Gran. T2 City of Brass, Shang-Chi, Badgermole Cub (earthbend on Ancient Tomb). T3 Cryptolith Rite; Gran-Gran taps for mana and loots; Sisay; she fetches Kinnan. T4 Gran-Gran loots again; Sisay fetches the Cauldron, Gaea's Cradle, Chatterfang and Warren Soultrader; Soultrader sacrifices Gran-Gran (the first Treasure and Squirrel); Sisay fetches Liliana: endless Treasures. Then every legend; Deadpool swaps text boxes with Ioreth and sacrifices her with his text ({3}: each other player draws), so Ioreth is a creature card in the graveyard; the Cauldron exiles her (a counter on Marvin), Katilda's {4}{G}{W},{T} puts a counter on each creature (Shang-Chi lets the new ones tap): every creature with a counter has Ioreth's untaps, and they untap Mount Doom for ever. No rules slips found.

What the simulator lacks for it: Gran-Gran's loot when tapped for mana; Soultrader's first sacrifice of a creature that is no token (the loop needs a Squirrel to start); Deadpool's swap with Ioreth and the sacrifice that puts her in the graveyard; the Cauldron's exile and Katilda's counters as the AI's plays (both have engine rules except Katilda's counters).

## Seed 14 and the C2l plan (2026-12-07)

Pontus asked for a turn-8 game of the new list to replay in Archidekt: seed 14 (`node dist/sim.js sisay lists/swaney_new.txt --trace 1 --seed 14`). Opening 7 on the play: Ancient Tomb, Lotho, Marvin, Gemstone Caverns, Scrubland, Force of Negation, Sol Ring. Draws: Tyvar, Enduring Vitality, Lotus Petal, Selvala, Boseiju, The Queen of Dale, Mox Amber, Command Tower. No green until Boseiju on turn 5, no blue or red until Selvala, so Sisay can't search before turn 7.

- **The AI's turn 7 is illegal:** Selvala was cast with Boseiju and Mox Amber, then tapped for mana with no {G} left (the engine nets her {G} out of X). Kinnan was fetched before Enduring Vitality (he taps for mana only through it). Katilda was tapped for mana, not for her counters, and the creatures tapped for mana couldn't attack. The AI won on turn 8.
- **Pontus's replay from turn 7** (`logs/game3_seed14_from_t7.txt`, his T0 = turn 7, T1 = turn 8) also won on turn 8: Enduring Vitality first; Sisay fetches the Cauldron, Gaea's Cradle and Shang-Chi; Tyvar +1 untaps Marvin. Turn 8: Command Tower, Ioreth, Selvala; Ioreth, Marvin and Selvala make endless mana; then Gran-Gran, Chatterfang, Mount Doom, Deadpool (Ioreth to the graveyard, the Cauldron exiles her), Katilda's counters. His other turn-7 idea: Tyvar's −2, which would have milled Mox Amber and The Queen of Dale and put her out a turn early.
- **What a real game adds:** the hand is a mulligan on the play (Gemstone Caverns makes colourless); Lotho makes about 2 Treasures per turn cycle from the opponents' second spells; The Queen of Dale recruits 2 or 3 times per cycle. A goldfish game gives neither.

The C2l tasks (Selvala's {G}, Tyvar's −2, a cEDH mulligan rule by mana sources and colours, the opponents' spells for Lotho and the Queen as settings, the 9-mana Sisay line) are in the root `PLAN.md`.

## Pontus's game 3, the new list (`logs/game3_new_chatterfang.txt`, C6a, 2026-12-10)

A turn-5 win. T1 Underground Sea, Sol Ring. T2 City of Brass, Formidable Speaker (discards Gemstone Caverns for Warren Soultrader), Gran-Gran. T3 Mana Confluence, Soultrader, the Speaker sacrificed for a Treasure, Sisay. T4 Mox Amber, The Cabbage Merchant, Teferi (Sisay 5/5). T5 two Foods help pay Sisay's search for Chatterfang; Soultrader sacrifices the Merchant to start the Squirrels; the Treasures pay for Liliana; then Pike, Ioreth, Marvin, Samut, Shang-Chi and Mount Doom. Only slips: Gran-Gran tapped by mistake, and Sisay's power counter not updated.

He played turn 1 before pressing "next turn", so the log's T0 is a whole turn. The log reader folds T0 into turn 1 (right for the other logs, wrong here and in `game3_seed14_from_t7.txt`): for `--analyze`, a copy of the log with every turn one higher was used.

What the AI lacked, all fixed:

1. The Cabbage Merchant had no rule.
2. With Soultrader out it never fetched Chatterfang to start the Treasures.
3. The step that pays for Liliana with Treasures (C2i) checked the wrong game state, so it only worked when the search could already be paid.
4. Ioreth, Marvin and Pike did not kill without a spare mana creature for Pike's second untap, or with Mount Doom already tapped.
5. Gran-Gran's loot threw away Liliana, Ioreth and other pieces.

| Win by turn (500 games) | 5 | 6 | 7 | 8 | 10 |
|---|---|---|---|---|---|
| New list before | 9.2 | 28.4 | 56.4 | 76.0 | 89.4% |
| New list after | 13.0 | 38.0 | 69.0 | 84.0 | 93.0% |
| Classic before | | 58.4 | 81.8 | 89.6 | 98.4% |
| Classic after | 28.0 | 60.8 | 83.6 | 91.4 | 98.6% |

The classic's change is within the noise (±2); the new list's 500 games took 74 s (121 s before), the classic's 14 s. Next to look at: with his opening hand the AI casts Sisay and Gran-Gran on turn 2 and holds Formidable Speaker until turn 4, where Pontus cast the Speaker on turn 2 for Soultrader; and Gran-Gran's loot threw away Teferi.

## After game 3: setting up the win (2026-12-10)

Pontus on his game 3: Formidable Speaker comes before Sisay to fetch Soultrader and to be a creature for him to sacrifice (ramp, in a way) and a spare tapper; Teferi is protection, since the opponents can't respond on our turn, and holds the table back. The other tournament lists of the newer kind run Chatterfang, Soultrader and Liliana in place of Emiel and Derevi, with The Queen of Dale and Cryptolith Rite: more ways to endless mana, a harder finish (several untappers, or Katilda's counters with Samut's haste).

1. **The Soultrader line** (`soultrader-line.ts`, since 2026-12-22 `SOULTRADER_LINE` on `engine/game/combo-line.ts`): with three mana sources the tutors fetch Soultrader; the Speaker is cast early when she fetches him; the planner's score counts him out with a creature to spare (its look-ahead games don't play combos).
2. **Sisay's reach:** a legend of a new colour is cast early when it lets her find a legend she can't find now, and the planner's score counts her power up to 5.
3. **Teferi:** valued 76 (was 30), counts for the second number, and the interactive goldfish can't cast spells at us (channel lands still work). Only a Teferi out as the combo starts counts: one fetched in the middle is too late.

1,000 games, same seeds:

| Win by turn | 4 | 5 | 6 | 7 | 8 | Protected by 8 |
|---|---|---|---|---|---|---|
| New list, after C6a | 0.6 | 12.4 | 39.7 | 67.7 | 83.1 | 53.3% |
| + the Soultrader line | 1.4 | 14.5 | 40.3 | 68.6 | 83.1 | 54.9% |
| + Sisay's reach | 1.9 | 15.5 | 41.3 | 67.7 | 83.7 | 54.1% |
| + Teferi | 1.4 | 16.1 | 41.8 | 68.6 | 83.6 | 63.4% |
| Classic, after C6a | 2.8 | 27.1 | 62.1 | 83.8 | 91.1 | 59.8% |
| Classic, now | 3.2 | 27.0 | 60.0 | 83.7 | 91.6 | 60.9% |

The new list wins by turn 5 in 3.7 points more games; from turn 7 on nothing changed, and the classic list is unchanged within the noise (±3). The new list takes 165 to 180 s for 1,000 games, the classic 26 to 32 s.

## The cEDH measures (`--diag`, C3, 2026-12-06)

Classic list, 300 games: fastest win turn 5. Win by turn 8 / 10 holding 1+ protection we could cast 18.7 / 43.3%, holding 2+ 7.3 / 23.3%. Interaction held up at the end of turn 2 / 4 / 6: 29 / 58 / 72% of the games still going. Tutors cast before a win: 1.97 on average. Wins without the Mount Doom loop: none. The protection counted here is wider than the second number's counterspells (it adds Deflecting Swat, Veil of Summer, Silence, instant removal), so 43.3% here against 38.4% for the second number.

## Opening hands (2026-12-06)

`--hands -n 8000` (raw sevens, no mulligan; average winning turn, no win counts as 11): 0 lands 9.0% of hands, 10.55; 1 land 26.7%, 10.10; 2 lands 33.5%, 9.64; 3 lands 21.7%, 9.24; 4 lands 7.6%, 9.01; 5 lands 1.3%, 8.92. A mulligan to 6: 9.80; a new free 7: 9.70. So 2 to 5 lands keep, 0 or 1 mulligan (`mulligan.ts`). A pickier first 7 (3 lands, or 2 with fast mana, or 1 with two fast mana) was no better: 57.4 against 58.1% by turn 10 (8,000 games, noise ±1.6), so the rule stays "keep 2 to 5 lands".

## The cEDH mulligan (C2l, 2026-12-09)

Pontus: judge a cEDH hand by its mana sources (lands, moxes, Sol Ring, dorks), about 3, and by colours that fit its spells. The rule format now has `sources` (lands plus the rule's `fastMana`) and the need "colours" (the hand's lands make every colour of its spells costing 1-3; a green dork needs a green land). 8,000 raw sevens of the classic list (eco; average winning turn, no win by turn 10 counts as 11; a mulligan to 6: 7.44):

| Sources | Share | Colours fit | Colours don't fit |
|---|---|---|---|
| 1 | 9.8% | 8.51 | 9.02 |
| 2 | 24.2% | 7.58 | 8.32 |
| 3 | 31.0% | 6.81 | 7.68 |
| 4 | 22.1% | 6.59 | 7.14 |
| 5 | 9.2% | 6.39 | 6.79 |

A white or green land adds nothing once the colours fit. The rule: the first two sevens keep 3+ sources with the colours, or 4+ sources; the six keeps 2+ sources. Against the old "2 to 5 lands" (`--set smart_mulligan=0`, same seeds): classic, 4,000 games, 47.9 / 74.4 / 86.6 / 92.5 / 95.5% by turn 6 / 7 / 8 / 9 / 10 (old 46.4 / 74.2 / 86.6 / 92.5 / 95.7), protection held at a win by turn 8 60.2% (old 61.6: it keeps mana over interaction); new list, 500 games, 23.8 / 47.8 / 66.8 / 80.6 / 87.6% (old 23.4 / 47.2 / 64.2 / 79.8 / 87.2). About the same speed, a little faster early; adopted as the cEDH way to judge a hand.

Best cards in the opening 7: Relic of Legends (+1.08 turns), Arcane Signet (+0.79), Ragavan, Bloom Tender (+0.66), Selvala, Green Sun's Zenith, Noble Hierarch (+0.60). Worst: Crop Rotation (−0.53), Enlightened Tutor, The Cabbage Merchant (−0.50), Mana Vault (−0.46: used once, see the rules above), the held counterspells and Redirect Lightning (dead in a goldfish game).

## Pontus's mixed list (`lists/pontus_mixed.txt`, 2026-12-11)

His own mix of the two lists: Swaney-new's untappers and Chatterfang line plus Derevi, Emiel, Lavinia, Orcish Bowmasters, Pia, Aether Ascetic and Plateau (in the slots of Forbidden Orchard, Eldritch Evolution, Avacyn's Pilgrim, Dismember, Summoner's Pact and Worldly Tutor, so the shuffle stays comparable). New rules: **Orcish Bowmasters** (enter: 1 damage to the opponent closest to dead, amass Orcs 1; with endless mana and no Mount Doom round Emiel blinks it for ever, `playBowmastersBlinks` in `loops.ts`; not modelled: the ping when an opponent draws an extra card, which matters only in the draw-out) and **Pia** (enter: discard a card, an enchantment to hand). Sisay can't fetch Bowmasters (not legendary): it must be cast from hand.

500 games, same seeds, full power (classic 14 s, Swaney-new 98 s, mixed 124 s):

| Win by turn | 6 | 7 | 8 | 10 | with protection, 8 / 10 |
|---|---|---|---|---|---|
| Classic | 59.4 | 84.6 | 92.0 | 98.2 | 63.0 / 68.0% |
| Swaney-new | 41.8 | 68.2 | 83.0 | 94.4 | 63.2 / 73.6% |
| Mixed | 53.8 | 78.6 | 87.6 | 94.4 | 53.0 / 58.0% |

The mixed list is 10 to 12 points faster than Swaney-new by turns 6 and 7 (real) and about level with the classic (4 to 6 points behind, inside the noise of ±6.3). Its own protected win (Teferi out or a castable counterspell) is 10 points under both others by turn 10, but `--diag`'s "holding 1+ protection" by turn 8 is level with Swaney-new (56.4 vs 55.6): the gap is probably the Teferi-on-board part (cause not checked). 6.8% of its wins are the Deadpool draw-out. Before / after the Bowmasters and Pia rules (300 games, same seeds): win by turn 6 / 7 / 8 / 10 55.0 / 77.7 / 86.3 / 94.3% became 57.7 / 79.7 / 87.7 / 94.3%: within noise; how often the Emiel and Bowmasters kill fires is not measured (the hand-built test shows it works). The draw-heavy-opponent half of Bowmasters is not modelled, so a goldfish can't show it.

## Open

- The Deathrite line with only Ioreth and Marvin: as counted, one untap is short each round (Deathrite isn't legendary); Pontus isn't sure either. It works with three copies.
- An earthbent land's return to the battlefield when it dies; Badgermole's extra {G} doesn't follow Deadpool's text box.
- The new list is now Swaney's newest (`lists/swaney_new.txt`, Pontus 2026-12-09: it replaced his September list, which is gone; against it −Smothering Tithe, −Wan Shi Tong, +Fleet Captain Christopher Pike, +Worldly Tutor). Pike is the second "untap two" creature (any creatures, not only legends), so Marvin, Ioreth and Pike untap each other without Deadpool or the Cauldron copying Ioreth. Their rules came with C2m (root `PLAN.md`).
- 2026-12-10 (Pontus): `lists/swaney_new.txt` has Eldritch Evolution on Redirect Lightning's line, which makes it the same 100 cards as `monolith-sisay` in `scripts/compare/decks/`. The AI casts it when it finds a combo piece, or a creature it wants more than the one it sacrifices (never a combo piece or Sisay). Measured against Redirect Lightning (1,000 games, same seeds, noise about 4.5): by turn 6/7/8/10 41.8/68.6/83.6/94.2 -> 42.6/69.2/84.0/95.0, protected by 8 63.4 -> 63.6: within noise (Redirect Lightning does nothing in a goldfish game).
- Sisay archetypes (Pontus, 2026-12-09), for later lists: **Trad** (wins by Sisay's tutor chains; both lists here are Trad: the classic with Emiel, and the "no Emiel" / "no unicorn" new list; a third Trad variant wins with a planeswalker). **Clam chowder / 5-colour soup** (the best cEDH cards of every colour, Sisay tutors once or twice a game). **Hybrid** (one Sisay chain, usually Selvala, Derevi, Emiel and Deadpool, plus the best cEDH cards). The AI is built for Trad lines; a soup or hybrid list would need more generic cEDH cards given rules and its own play.
- Mana Vault's {4} untap in the upkeep.
- A fetch land put onto the battlefield by an effect (Crop Rotation) stays uncracked: an engine gap (it may move other decks: ask first).
- Gemstone Caverns' luck counter (it makes colourless only; the simulator is always the starting player, so that is right for now).
- C2l: Selvala's {G} and Tyvar's −2 done (2026-12-09; seed 14 now wins on turn 7), the cEDH mulligan and Lotho / The Queen of Dale with two busy opponents (`busy_opponents`) and the 9-mana Sisay line (a look-ahead over the legends when the fetch order's pick leaves no second search) done (2026-12-09): classic 58.4 / 81.8 / 89.6 / 95.6 / 98.4% by turn 6-10 (500 games). C2l is done. C2m done (2026-12-09): Pike and Worldly Tutor have their rules; Ioreth, Marvin and Pike kill with Mount Doom (a built round); the new list (Swaney's newest), 500 games: 28.4 / 56.4 / 76.0 / 85.8 / 89.4% by turn 6-10, against the classic's 58.4 / 81.8 / 89.6 / 95.6 / 98.4%.
- A dead commander goes to the graveyard in the engine; Sisay's deck sends her to the command zone itself (an engine gap: it may move other decks, ask first).
- The draw-out in a pod (the table would deal every card).
- Holding protection for the win turn; turn 3 of game 1 (the AI casts Esika where Sisay could search).
- The draw-out's rounds may still spend Selvala's {G} (as the damage rounds did before C2h).
- Gemstone Caverns' pregame action (Pontus, 2026-12-07): when not on the play, it may start on the battlefield with a luck counter by exiling a card from the opening hand. With the card ranking later: which card is the weakest to exile, interaction counted (sometimes worth keeping, sometimes worth the Caverns).
- C3: the cEDH measures as shared `diagMetrics`; C4: the interactive goldfish (answers at a fixed rate): C4a, C4b and C4c done (2026-12-09, `winAttempt()`: the loop's creatures, those cast this turn as spells, every piece's activations; settings `goldfish_answers_start` and `goldfish_answers_per_cycle`); C4c: the pool is the playgroup's interaction; at its rate (2 + 0.3 a cycle) the classic wins by turn 8 in 86.6% (89.6 without answers), the new list 72.8% (76.0); the table is in the root PLAN.md.
- **Still too slow** (Pontus, 2026-12-09, after C2m): both lists win far later than his own goldfish games (they never went past turn 6 without protection, or turn 7 holding it); classic 58.4% by turn 6, the new list 28.4%. To look into after C4.
- Traced games against Pontus's play, when he has logs.

## Lands tried on copies (2026-12-31)

`tries_each_land` (`engine/game/land-for-this-turn.ts`): the deck plays the land that lets it cast the most this turn, and pays 2 life for a shock land when that helps. Its four cEDH pods, 4,000 games: 24.5 -> 25.9%.
