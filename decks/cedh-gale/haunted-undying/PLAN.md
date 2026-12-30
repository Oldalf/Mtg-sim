# gale-haunted-undying

Gale + Haunted One, undying Spellseeker lines (cEDH, pod-only). First from HappyNap's "Gale, Undying" (`../lists/haunted-moxfield.txt`; Mana Crypt and Jeweled Lotus are banned now), rebuilt 2026-12-23. List: `decklist.txt`, primer: `primer.md`.

## How it plays
- The wins come from the shared line search (`../shared/line-search.ts`, played by `line-player.ts`), which all the Gale decks use. This deck adds undying, ways to tap Gale and sacrifice spells.
- The search also picks tutor targets and land drops that win this turn or next, and tells the planner when a position wins next turn (`line_look_ahead_positions`).
- `mulligan.ts`: a way to find or make the win is required in a seven or a six.

## What the search showed (cheapest win found, both commanders out unless said)
| Start | Mana |
|---|---|
| Dark Ritual + Demonic Tutor, no Haunted One | 3 |
| Demonic Tutor, no Haunted One | 7 (6 with Energy Tap) |
| Spellseeker, Springleaf Drum | 5 (4 with a deeper search) |
| Spellseeker, Gale attacks | 6 (5 with a deeper search) |

- The original's ending (Scholar of the Ages, Persist, Sacrifice, Torment of Hailfire) saves about 1 mana for about 8 slots: left out at first, in `decklist.txt` since 2026-12-26 (see The Scholar loop).
- Three random line cards, 7 mana: 12% win with no Gale, 33% with Gale, 40% with Haunted One too.

## Results (pod vs bluefarm, etali, brigid, eco)
An even share is 25%. Newest numbers: see Pass 3. This table is from before the engine fixes and the extra lands (see More mana).

| Change (1,000 games) | Win rate | Kept |
|---|---|---|
| Line search off / on | 13.4 / 20.7% | on |
| Looking ahead (500 games, on / off) | 21.8 / 22.2% | yes: no gain measured, but it fixed a missed turn-3 win |
| gale_earliest_turn 1 or 2, go_unprotected_turn 2 or 3 | 20.3 to 21.0% | no effect |
| Plan mulligan | 20.9 -> 21.5% | yes (noise, wins earlier) |
| Out Energy Tap, Unearth, Saw in Half; in Duress, Ledger Shredder, Counterspell | 22.1% | no (noise): these cards are not measurably better than others |
| Out 4 counters and disruption; in Coldsteel Heart, Mox Opal, The One Ring, Dig Through Time | 21.3% | no |
| Out 5 creatures and utility; in Archaeomancer, Micromancer, Viscera Seer, Ledger Shredder, Duress | 21.7% | no |

## Open
- The pod's opponents answer the final win, seldom a tutor in the middle of a line. A real table would stop more of the long lines, so the short ones (Ritual + Tutor) are worth more than the numbers say.
- Not in the search: Lim-Dûl's Vault, a bargained Beseech the Mirror, Baral cast in the line, creatures cast to be sacrificed. Snapcaster Mage, Merchant Scroll, Yawgmoth's Will and Relic of Legends are not in the list.

## Is the win rate real? (2026-12-29)
Pontus doubts that a homebrew beats the meta decks. A top deck wins about 29% of its decided tournament games (Kinnan, cedhstats.org); no numbers were found for Gale. Seven pods, 500 games each:

| Version | All its pods | brigid, kefka, sisay | kefka, bluefarm, etali | witherbloom, etali, sisay | witherbloom, bluefarm, brigid |
|---|---|---|---|---|---|
| Before | 39.5% | 37.6% | 29.6% | 49.4% | 41.4% |
| Missing rules added | 37.5% | 34.0% | 28.2% | 48.4% | 39.2% |

- The rules that were missing all helped Gale, by about 2 points together: Endurance, Lavinia, Silence and Ranger-Captain against another player's win, and Mindbreak Trap was never free.
- Everyone holding mana from round 3 or 2 stops more wins, but the games get longer and Gale tries again: it won no less (+0.5 and +1.4 points, measured in a build with a bug that milled every player, so only the direction counts). Not adopted.
- What is left: the pods with Witherbloom are soft, and Gale has the best AI at the table. Its search finds wins a person would miss, so it tries to win in about 47% of games by round 5, Blue Farm in 24%. Without the search it won 23.8 instead of 29.6% against kefka, bluefarm, etali.
- Not fixed: with Consultation and Reanimate for Oracle, the line casts Consultation first; a countered Reanimate then decks us. Reanimate first, Consultation in response to the trigger, costs the same. Wishclaw Talisman never helps the opponent who gets it.

## More mana (2026-12-23)
After the engine fixes of the same day (Vexing Bauble no longer counters the library exiler we paid for, the combo's two spells are paid together, mana held for a counterspell may pay for a win, Pact of Negation costs {3}{U}{U} at the next upkeep), go_unprotected_turn 2 for all the Gale decks. 2,000 games each, pod vs bluefarm, etali, brigid:

| List | Win rate | Average win turn |
|---|---|---|
| lists/before-mana.txt | 24.9% | 5.1 |
| lists/before-pass-3.txt: six lands, Beseech the Mirror, Wishclaw Talisman in; Merchant Scroll, Dark Confidant, Snapcaster Mage, Windfall, Toxic Deluge, Fact or Fiction, Frantic Search, Thoughtseize out | **27.9%** | 4.8 |

Steps at 1,000 games: two lands 25.8%, four 26.8%, with go_unprotected_turn 2 27.7%, six 28.3%, six and the two tutors 29.8%. The One Ring and Necrodominance: 25.9%, no.

Found by reading lost games: in 300 games, 45 were lost after a turn that ended with Oracle and a library exiler in hand (35 after the fixes, mostly short of mana). Most of the early "finds no pieces" verdict was this.

## Pass 3 (2026-12-23)
Pod A: bluefarm, etali, brigid. Pod B: brigid, kefka, sisay. All eco; noise about 2 at 2,000 games, 3 at 1,000.

| Version | Games per pod | Pod A | Pod B |
|---|---|---|---|
| Before (lists/before-pass-3.txt, old AI) | 2,000 | 27.9% | 23.1% |
| New AI, old list | 1,000 | 37.0% | 30.5% |
| + Step Through, Shred Memory, Solve the Equation for Orcish Bowmasters, Snap, Saw in Half | 1,000 | 39.6% | 32.5% |
| + Starting Town, Exotic Orchard for Shipwreck Marsh, Fetid Pools | 1,000 | 40.4% | 32.9% |
| + a tutor with one piece in hand takes the other piece | 1,000 | 41.7% | 33.7% |
| + Dizzy Spell for Unearth | 2,000 | 40.8% | 34.6% |
| + Misdirection for Opposition Agent: `decklist.txt` | 2,000 | **41.5%** | **35.0%** |

The last three card steps are each within the noise; the whole is not.

- About 90% of the lost games never reached a win attempt. The biggest cause was misplays: pieces and tutors were valued as junk (pitched, imprinted, put on the bottom), lands drawn mid-turn stayed in hand, Muddle was cast as a blank, Beseech was never bargained, mana was held for answers from turn 5, Gale recast Demonic Consultation and decked us.
- The other cause was a missing piece with no tutor in hand, so cheap tutors came in for the weakest cards: transmute (Shred Memory finds Oracle, Tainted Pact or Demonic Tutor; Dizzy Spell finds Demonic Consultation) and wizardcycling (Step Through finds Oracle or Spellseeker).
- No gain (1,000 games): Vexing Bauble (35.4 / 30.1%), Bauble and Defense Grid (34.9 / 30.0%), both against 36.0 / 29.9%; go_unprotected_turn 3 (42.4 / 34.1% against 42.3 / 34.2%).
- Energy Tap stays; it was not tested on its own.
- Open: in pod B 38% of the win attempts are still stopped, mostly by free counterspells on the exiler. The line search does not know transmute, Beseech, Wishclaw or Lim-Dûl's Vault.
- Engine bug, not fixed here (every deck has it): a fetched land enters untapped even when it should be tapped (Undercity Sewers, Sunken Hollow; `crackFetchLand` in `engine/game/land-play.ts`). With a trial fix this list won 43.2 / 34.5%, without it 43.3 / 34.1% (same 1,000 seeds).

## Lands and mulligans (2026-12-25)
Pontus: other cEDH lists run under 30 lands; is it the mulligan? Win rate in pod A / pod B, 1,000 games each, same seeds:

| List | Rule now | Looser | Fast mana (first seven) | Fast mana (first two hands) |
|---|---|---|---|---|
| 32 lands (`decklist.txt`) | 44.4 / 36.0 | 43.2 / 36.4 | 44.0 / 36.9 | 42.8 / 35.7 |
| 28, for Mox Opal, Rain of Filth, Chain of Vapor, Orcish Bowmasters | 40.0 / 33.8 | 38.1 / 32.7 | 38.9 / 33.1 | 37.6 / 31.5 |
| 28, for Mox Opal, Rain of Filth, Coldsteel Heart, Coalition Relic | 40.4 / 34.3 | - | 39.4 / 33.7 | - |
| 26, also for Opposition Agent, Into the Flood Maw | 36.7 / 31.8 | 35.2 / 30.7 | 36.1 / 31.6 | 35.2 / 29.7 |

Looser: a seven with two mana sources and a plan is kept. Fast mana: a hand must make three mana by turn 2. No rule closes the gap, and mana cards do not replace the lands. Limits: the cards that came in were my picks, and the AI digs and mulligans less cleverly than a person. gale-scepter-mill plays the same with 28 and 31 lands.

## A closer look (2026-12-26)
1,000 games per pod with `lists/before-scholar.txt`: 44.4 / 36.0%.

- Every win is Oracle. Haunted One was cast in 15% (pod A) and 11% (pod B) of the wins, Gale in 35% and 31%; the Spellseeker undying line is about 1%.
- Lost games without a win attempt (442 / 430 of 1,000): 137 / 119 ended with both pieces in hand, a turn or some mana short; 118 / 118 with one piece and a tutor; 104 / 115 with one piece and no tutor.
- 16 lost or odd games read: no clear misplay. Turns that end with a tutor we could pay for are few (about 200 of 4,000, mostly turn 1 with a tapped land).

## The Scholar loop (2026-12-26)
`scholar-loop.ts`. Pontus took it into `decklist.txt` the same day; the list without it is `lists/before-scholar.txt`: Scholar of the Ages, Persist, Sacrifice, Torment of Hailfire for Misdirection, Snuff Out, Timetwister, Thought Vessel (the Scholar IN / OUT categories of the import list). 1,000 games per pod, same seeds:

| Version | Pod A | Pod B | Wins by Torment (A / B) |
|---|---|---|---|
| `lists/before-scholar.txt` | 44.4% | 36.0% | - |
| `decklist.txt` | 44.0% | 36.3% | 0.7 / 0.8% |
| the same, `--set scholar_loop_first=1` | 44.2% | 33.8% | 6.1 / 5.0% |

- The package costs nothing, and seldom wins: it needs three cards and four mana, Oracle two cards and three mana.
- Looking for it first is worse in pod B (36 games lost, 11 won, on the same seeds).
- The others may answer the loop once, as Persist or Reanimate is cast. They have no graveyard hate in the simulator, which flatters the loop.

## Another background (2026-12-26)
Scion of Halaster for Haunted One in `lists/before-scholar.txt`, nothing else changed, 1,000 games per pod, same seeds: 45.2 / 36.1% (against 44.4 / 36.0%); in today's list with the Scholar cards 44.5 / 36.3%. No measurable difference, so the background is a matter of taste. Passionate Archaeologist does nothing here: Gale casts from the graveyard, not from exile, and red without black loses Demonic Consultation, Tainted Pact and the black tutors.

With Scion, Springleaf Drum, Energy Tap, Holdout Settlement and Survivors' Encampment out for Mox Opal, Rain of Filth, Cavern of Souls and Shipwreck Marsh (`lists/scion-fast.txt`): 43.3 / 34.6%, with the Scholar cards too 42.3 / 34.7%. No gain, rather a small loss: those four cards also pay for the Oracle win.

Mana to win with Spellseeker in hand and Gale out, the cheapest the search found (30,000 positions). With Haunted One, Gale also attacks:

| Spellseeker and | With Scion | With Haunted One |
|---|---|---|
| nothing else | 10 | 6 |
| Culling the Weak, Reanimate, Dark Ritual or Diabolic Intent | 6 | 4 |
| Entomb | 8 | 4 |

The Scholar loop needs no background, and Spellseeker finds each of Entomb, Persist and Sacrifice.

Again on `decklist.txt` of 2026-12-27, only the background changed, 4,000 games per pod, same seeds, eco: Haunted One 37.4 / 33.9%, Scion 37.4 / 33.9%. Still no difference.

## The land base (2026-12-26)
Pontus: skip the undying lines (four cards), keep the Scholar loop, look at the lands. (The code plays both backgrounds again since Pontus's structure, below.) `lists/proposed.txt` as of commit e12e5f1 waits for his yes.

Rules added first: Gemstone Caverns starts on the battlefield for a player who doesn't go first; Sink into Stupor and Sea Gate Restoration may enter untapped for 3 life; Clearwater Pathway, Prismatic Vista, Multiversal Passage.

What 4,000 logged games said about the 32 lands:
- About a third of the turn-1 lands enter tapped. On turns 1 and 2: Drowned Catacomb 96%, Choked Estuary 88%, Sunken Hollow 50%, Undercity Sewers always (but it is fetched, and surveils).
- With three lands out after turn 3 the deck wins 41 / 34%, with two 35 / 29%, with one 15 / 16%. Lost games that end with both pieces in hand mostly lack mana, seldom a colour. Few lands are left over in hand.

2,000 games per pod, same seeds, all with Scion (noise about 2):

| Lands | Pod A | Pod B |
|---|---|---|
| Today's 32 | 42.4% | 37.1% |
| Clearwater Pathway, Forbidden Orchard for Holdout Settlement, Survivors' Encampment | 41.9% | 37.3% |
| also Multiversal Passage, Prismatic Vista, Cavern of Souls for Choked Estuary, Drowned Catacomb, Sunken Hollow | 43.2% | 37.9% |
| the same, 34 lands (Shipwreck Marsh, Urborg for Energy Tap, Springleaf Drum) | 43.4% | 37.1% |
| the same, 30 lands (Misdirection, Thought Vessel for Pathway, Orchard) | 42.1% | 36.5% |
| the 32, and Sink into Stupor for Cyclonic Rift: `lists/proposed.txt` as of commit e12e5f1 | 43.3% | 37.9% |

The first and the last again, more games (6,000 in pod A, 4,000 in pod B, noise about 1.3 and 1.5): 41.8 / 35.8% against **43.5 / 37.2%**. A small gain, in both pods.

Limits: Forbidden Orchard's Spirit tokens for an opponent are not modelled; the lands were not tested one by one (too small to measure).

## Pontus's structure (2026-12-26)
Pontus: the Oracle package, the Spellseeker package, Hullbreaker Horror with our rocks, Brain Freeze, Mnemonic Betrayal, Griselbrand reanimated for cards, the three flash enablers (Borne Upon a Wind, Emergence Zone, Valley Floodcaller), and the rest from the top Dimir decks. 28 to 30 lands, none that enters tapped, no Rain of Filth.

Win rate, 2,000 games per list and pod, eco (pod A: bluefarm, etali, brigid; pod B: brigid, kefka, sisay). Noise about 2 points.

| List | Pod A | Pod B |
|---|---|---|
| The main list before (the Scholar loop, 32 lands) | 41.9% | 36.5% |
| `lists/proposed.txt` as of commit e12e5f1 (Scion, 32 lands) | 43.3% | 37.9% |
| Flash enablers and 28 lands (`lists/flash-haunted.txt` without the next row's cards) | 40.0% | 34.1% |
| and Hullbreaker, Brain Freeze, Betrayal, Phyrexian Altar (`lists/flash-haunted.txt`) | 37.6% | 33.1% |
| the same with Scion | 37.1% | 33.5% |
| and Griselbrand for Diabolic Intent, Haunted One / Scion | 36.4 / 36.1% | 33.3 / 33.6% |
| The structure with 13 Dimir staples for the Scholar loop and our own cards (`lists/structure-haunted.txt`) | 35.6% | 32.8% |
| the same with Scion | 36.5% | 33.1% |
| without Griselbrand (Diabolic Intent) | 35.9% | 32.3% |
| Shred Memory, Step Through, Baral, Preordain for Toxic Deluge, Wan Shi Tong, Faerie Mastermind, Snuff Out | 38.2% | 33.8% |
| 30 lands (Tarnished Citadel, Prismatic Vista for Mindbreak Trap, Toxic Deluge) | 37.8% | 34.3% |
| **Both, and Dizzy Spell for The One Ring (`lists/structure-tuned.txt`)** | 41.5% | 35.5% |

- `decklist.txt` is the tuned list since 2026-12-26 (Pontus). It is level with the list before it. Its wins are still Oracle: 2 of 433 were the Hullbreaker mill (pod A, 1,000 games).
- Scion or Haunted One, and Griselbrand or Diabolic Intent: no measurable difference.
- Griselbrand (`griselbrand.ts`): Entomb, Reanimate and a flash enabler in the end step before our turn came together in 2 or 3 of 1,000 games. In our own main phase he draws while 15 life stays.
- The lists from `structure-haunted` on were run after two fixes: the AI keeps its bounce spells and Toxic Deluge as answers, and casts Betrayal from hand only without a win in hand and with enough to take. The rows above them were not rerun.
- The simulator undervalues the flash enablers: it looks for no win on an opponent's turn.
- Not tried: Urza's Saga (7 of the lists Pontus sent; not in the simulator) and Lion's Eye Diamond (6; the AI has no play for it here).

## One-card swaps (2026-12-26)
Pontus: Sacrifice, another wizardcycling card, the cost reducers of the bracket 4 deck, and are the transmute-only cards worth it? One card in the same slot of `decklist.txt`, same seeds, 2,000 games per pod (A: bluefarm, etali, brigid; B: brigid, kefka, sisay), eco. The last column is the change over both pods with its noise.

| Swap | Pod A | Pod B | Change |
|---|---|---|---|
| `decklist.txt` | 41.5% | 35.4% | |
| Diabolic Intent for Dizzy Spell | 41.5% | 35.6% | +0.1 ± 0.6 |
| Vedalken Aethermage for Dizzy Spell | 41.5% | 35.5% | +0.1 ± 0.5 |
| Geist of Saint Thalia for Dizzy Spell | 40.8% | 35.0% | -0.6 ± 0.5 |
| Sacrifice for Dizzy Spell | 40.2% | 35.2% | -0.7 ± 0.6 |
| Mind Stone for Dizzy Spell | 40.6% | 34.6% | -0.8 ± 0.6 |
| Nightscape Familiar for Dizzy Spell | 40.4% | 34.8% | -0.9 ± 0.5 |
| Geist of Saint Thalia for Shred Memory | 40.6% | 35.0% | -0.6 ± 0.6 |

- A card that finds a piece of the win beats ramp and cost reduction here. Diabolic Intent and Vedalken Aethermage are as good as Dizzy Spell.
- For the test the line search learned Sacrifice, the AI sacrifices Griselbrand for mana once he has drawn, and it wizardcycles Vedalken Aethermage.

### Second round: which slots are weakest?
Diabolic Intent in each suspect's slot (change over both pods; the noise is about ±0.6, so the order is rough): Necropotence +0.9, Borne Upon a Wind +0.9, Mox Opal +0.8, Valley Floodcaller +0.7, Praetor's Grasp +0.7, Grim Monolith +0.6, Deadly Rollick +0.6, Orcish Bowmasters +0.5, Brainstorm +0.5, Swan Song +0.4, Springleaf Drum +0.4, Griselbrand +0.3. The flash enablers stay (Pontus): at the time the simulator played no win on an opponent's turn; see the last section.

The other cards in the weak slots:

| Swap | Change |
|---|---|
| Vedalken Aethermage for Mox Opal | +1.1 ± 0.6 |
| Vedalken Aethermage for Necropotence | +0.7 ± 0.6 |
| Rain of Filth for Necropotence | +0.5 ± 0.6 |
| Rain of Filth for Mox Opal | +0.4 ± 0.5 |
| Geist of Saint Thalia for Mox Opal | +0.2 ± 0.5 |
| Geist of Saint Thalia for Grim Monolith | +0.2 ± 0.4 |
| Sacrifice for Mox Opal | +0.2 ± 0.5 |
| Sacrifice for Grim Monolith | -0.1 ± 0.5 |
| Nightscape Familiar for Mox Opal | -0.1 ± 0.5 |
| Rain of Filth for Dizzy Spell | -0.8 ± 0.6 |

Necropotence was misplayed: at cleanup the AI threw away every land and counterspell and kept seven tutors, and it paid down to 18 life. Now it keeps a hand that can win (`cleanup-hand.ts`) and 26 life: `decklist.txt` +0.7 ± 0.5, games with Necropotence cast won 25% -> 37%. Keeping 30 life is worse (-0.5 ± 0.4). The Necropotence rows above are from before this fix.

Two or three swaps together, with the fixed AI:

| List | Pod A | Pod B | Change |
|---|---|---|---|
| `decklist.txt` | 41.9% | 36.2% | |
| Diabolic Intent for Mox Opal, Vedalken Aethermage for Praetor's Grasp | 43.0% | 37.5% | +1.2 ± 0.8 |
| the same, Aethermage for Dizzy Spell, Rain of Filth for Grim Monolith | 42.5% | 37.8% | +1.1 ± 0.9 |
| the same, Aethermage for Dizzy Spell | 42.8% | 37.1% | +0.9 ± 0.8 |
| the same, Aethermage for Necropotence | 42.7% | 37.1% | +0.9 ± 0.8 |

- The four lists are equal within the noise; all beat `decklist.txt`. Pontus chose Diabolic Intent for Mox Opal and Aethermage for Dizzy Spell (2026-12-27): it keeps Praetor's Grasp, and it is `decklist.txt` now (the rows above are against the list before).
- Rain of Filth for Grim Monolith in that list, 6,000 games per pod (2026-12-27): 41.2% -> 41.5% and 36.4% -> 36.8%, +0.4 ± 0.3. Barely above the noise.

## Wins on the opponents' turns (2026-12-27)
Built (`wins_on_opponents_turns`, `engine/game/instant-speed.ts`): the Oracle win with Borne Upon a Wind or Emergence Zone in any opponent's end step, or in response to an opponent's win attempt. 2,000 games per pod, same seeds: 42.8% -> 42.8% and 37.1% -> 37.2%, 3 games more in 4,000.

- Why so little: at 2,550 win attempts of the others we had held Oracle and an exiler at the end of our last turn 606 times, but Borne with them only 38 times, and it takes five mana left over. With both pieces and three mana the deck has already won in its own turn.
- So the simulator does not undervalue the flash enablers by much. Not played: keeping mana open for the window, tutors or rituals inside it.

## Ways to tap Gale without attacking (2026-12-27)

Pontus's game: Necropotence on turn 6, then no win found in the end step. Gale can't attack there, so nothing gives undying. Mana needed for a win, Gale and Haunted One out, no attack possible (line search):

| Hand | nothing | Energy Tap in hand | Springleaf Drum out |
|---|---|---|---|
| Spellseeker | 10 | 5 | 5 |
| Diabolic Intent | no win to 10 | 6 | 6 |
| Spellseeker, Diabolic Intent | 6 | 5 | 3 |
| Demonic Tutor | 7 | 6 | 6 |

Same seeds, 2,000 games per pod, eco:

| Swap | Pod A | Pod B | Change |
|---|---|---|---|
| `decklist.txt` | 39.1% | 35.1% | |
| Energy Tap for Praetor's Grasp | 39.1% | 35.0% | -0.1 ± 0.4 |
| Energy Tap for Brainstorm | 38.5% | 35.1% | -0.3 ± 0.5 |
| Holdout Settlement for Tarnished Citadel | 39.6% | 35.4% | +0.4 ± 0.3 |
| Holdout Settlement and Energy Tap (Praetor's Grasp) | 39.5% | 35.4% | +0.4 ± 0.5 |

- Muddle the Mixture on turn 4 with Gale out and 7 mana next turn: Demonic Tutor, not Thassa's Oracle (Consultation, Gale recasts the Tutor for Oracle).
- Transmute is only at sorcery speed, also after Borne Upon a Wind.

Pontus wants both. Holdout Settlement for Tarnished Citadel, and Energy Tap for:

| Energy Tap's slot | Pod A | Pod B | Change |
|---|---|---|---|
| Deadly Rollick | 39.9% | 35.7% | +0.7 ± 0.5 |
| Orcish Bowmasters | 39.6% | 35.6% | +0.5 ± 0.5 |
| Baral, Chief of Compliance | 39.2% | 35.8% | +0.4 ± 0.5 |
| Praetor's Grasp | 39.5% | 35.4% | +0.4 ± 0.5 |
| Mox Amber | 39.5% | 35.0% | +0.1 ± 0.6 |
| Cabal Ritual | 39.0% | 35.2% | 0.0 ± 0.7 |
| Fellwar Stone | 39.0% | 33.9% | -0.7 ± 0.6 |

In `decklist.txt` and on Archidekt since 2026-12-27: Holdout Settlement for Tarnished Citadel, Energy Tap for Deadly Rollick.

## The maybeboard and a card ranking (2026-12-27)
Each maybeboard card for Praetor's Grasp (the slot is only a measuring stick), same seeds, 2,000 games per pod, eco:

| Swap | Pod A | Pod B | Change |
|---|---|---|---|
| `decklist.txt` | 38.5% | 35.7% | |
| Unearth | 39.4% | 36.3% | +0.7 ± 0.5 |
| Snap | 38.3% | 35.9% | 0.0 ± 0.4 |
| Saw in Half | 38.2% | 35.9% | -0.1 ± 0.4 |
| Defense Grid | 37.8% | 35.8% | -0.3 ± 0.4 |
| Vexing Bauble | 37.8% | 35.4% | -0.5 ± 0.4 |

- Unearth on 6,000 new seeds per pod: 36.5% -> 37.1% and 32.7% -> 33.3%, +0.6 ± 0.3. A small, real gain.
- Snap is only played on a spent Oracle or as an answer, so it is undervalued.
- `--rank` in the pod leaves out games that ended before our turn 4, so the fastest wins don't count and fast cards rank too low. Ranked by the cards seen by the end of turn 1 instead (16,000 games, about ±2.7 per card):
  - Best: Demonic Consultation +10.9, Thassa's Oracle +7.6, Demonic Tutor +7.6, Step Through +7.3, Rhystic Study +6.3.
  - Worst: Grim Monolith -7.4, Orcish Bowmasters -7.3, Valley Floodcaller -7.0, Emergence Zone -5.6, Entomb -5.0, Mana Drain -5.0, Hullbreaker Horror -4.9, Griselbrand -4.8. It rates opening-hand cards: late cards and answers rank low.

## Rain of Filth, Unearth and the weak early cards (2026-12-27)
Pontus: test Rain of Filth and Unearth; are the cards that rank low early also bad when tutored or reanimated; is another Entomb effect worth it? Same seeds, eco, both pods, change over both.

| Swap | Games per pod | Pod A | Pod B | Change |
|---|---|---|---|---|
| `decklist.txt` | 6,000 | 37.1% | 33.5% | |
| **Rain of Filth for Grim Monolith, Unearth for Orcish Bowmasters** | 6,000 | 38.5% | 34.9% | +1.4 ± 0.4 |
| Rain of Filth for Grim Monolith, Unearth for Praetor's Grasp | 6,000 | 38.1% | 34.5% | +0.9 ± 0.4 |
| Rain of Filth for Grim Monolith | 2,000 | 38.8% | 36.8% | +0.7 ± 0.6 (base 38.5 / 35.7%) |

On the 4,000 new seeds per pod only: +1.5 ± 0.5 and +0.9 ± 0.5. Bowmasters' slot against Grasp's: +0.5 ± 0.4.

- Unearth in one slot, 2,000 games per pod (± 0.6): Praetor's Grasp +0.7, Orcish Bowmasters +0.6, Hullbreaker Horror +0.5, Grim Monolith +0.4, Mana Drain +0.2, Griselbrand +0.1, Entomb -0.3. So Griselbrand and Entomb hold their slots over the whole game.
- 3,000 logged games (36.7% won): Griselbrand reanimated in 109 (38% won), Hullbreaker cast in 17 and never reanimated, Reanimate on Oracle in 158 (62%) and on Spellseeker in 18 (72%). Grim Monolith cast in rounds 1-3 won 29%, the lowest of the mana rocks (Sol Ring 43%, Fellwar Stone 42%).
- A second Entomb for Praetor's Grasp, the best such card could be: +0.1 ± 0.5. So Unmarked Grave and Buried Alive are not worth a slot. (Tainted Pact stops at a second copy, -4.7 points; the test ignored that.)
- In `decklist.txt` since 2026-12-27: Rain of Filth for Grim Monolith, Unearth for Praetor's Grasp. Pontus keeps Orcish Bowmasters: the slots are close, and a person plays it at flash speed better than the AI.

## Against the better Blue Farm and Kefka (2026-12-28 and 29)

`decklist.txt`, the opponents' AI before and after, same seeds. Blue Farm: Intuition and its tutors. Kefka: the line search and Gifts Ungiven.

| Pod | games | this deck | the improved deck | the others |
|---|---|---|---|---|
| bluefarm, etali, brigid | 1,000 | 42.7 -> 39.2% | Blue Farm gains | |
| brigid, kefka, sisay | 2,000 | 37.0 -> 35.9% (-1.1 +/- 0.5) | Kefka 16.9 -> 21.1% (+4.1 +/- 0.6) | Brigid 24.6 -> 24.0%, Sisay 21.4 -> 19.1% |

## Why its wins are stopped (2026-12-29)

- 38.8% of its win attempts are stopped against Brigid, Kefka and Sisay (2,000 games), about 31% over its four cEDH pods. Without a counterspell it can still pay for, 38% are stopped; with one, 15%.
- Waiting for that backup does not help: through turn 3 the deck wins 39.9% (40.0% without waiting), through turn 4 37.4%. Not adopted.
- Opponents who also counter tutors change nothing (40.0 -> 40.1%).
- With every deck's answers off it wins 53.3%.
- Cavern of Souls names Wizard, so it makes Thassa's Oracle uncounterable (it named no useful type before).

## More tutors in the line search, and the taxes (2026-12-29)

The search knows Solve the Equation, Beseech the Mirror (without its bargain), Wishclaw Talisman, the transmute of Muddle the Mixture and Shred Memory, and the wizardcycling of Step Through and Vedalken Aethermage. It also starts from a hand of blue cards only (Oracle, Mystical Tutor, Brainstorm). Half the games against Blue Farm, Etali and Brigid, half against Brigid, Kefka and Sisay:

| Version | Games | Before | After | Change |
|---|---|---|---|---|
| the tutors | 2,000 | 36.3% | 36.7% | +0.5 +/- 0.3 |
| the tutors, fresh seeds | 3,000 | 33.0% | 33.8% | +0.8 +/- 0.3 |
| the tutors and Intuition | 2,000 | 36.3% | 36.8% | +0.5 +/- 0.3 |
| Intuition drawn on turn 3 in every game | 800 | 35.9% | 36.0% | +0.1 +/- 0.7 |
| never paying a tax | 2,000 | 36.3% | 36.1% | -0.1 +/- 0.3 |

- Not adopted: Intuition for a pile that wins whatever we are given (this turn, or cast in the end step before our turn).
- Taxes: a started line has paid none since 2026-12-23, and no line of 2,000 games fell short through one. Closed. Only the win that taps Oracle for the exiler's mana could still pay one: fixed.
- The lines that went wrong without a counterspell: our own lands killed us while paying (fixed 2026-12-29 in the engine: a source whose damage is lethal makes no mana, and no fetch land is cracked at 1 life), or Oracle or Gale was countered after all. On 2,000 games no line dies to its lands any more; the win rate stays the same (34.1 -> 34.3%, +0.1 +/- 0.2), and the deck kills itself in 24 games instead of 36.
- What is left of "its own doing" is mostly Pact of Negation's upkeep: 11 of 12 looked at had stopped a win or protected ours.
