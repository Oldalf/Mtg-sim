# gale-haunted-undying

Gale + Haunted One, undying Spellseeker lines (cEDH, pod-only). From HappyNap's "Gale, Undying" (`../lists/haunted-moxfield.txt`; Mana Crypt and Jeweled Lotus are banned now), rebuilt 2026-12-23. List: `decklist.txt`, primer: `PRIMER.txt`.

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

- The original's ending (Scholar of the Ages, Persist, Sacrifice, Torment of Hailfire) saves about 1 mana for about 8 slots: left out.
- Three random line cards, 7 mana: 12% win with no Gale, 33% with Gale, 40% with Haunted One too.

## Results (pod vs bluefarm, etali, brigid, eco)
27.9% (2,000 games, noise about 2), average win turn 4.8. An even share is 25%. The table is from before the engine fixes and the extra lands (see More mana).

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
- About 38% of games reach a win attempt, and about 28% of those are stopped. Games are still lost holding the combo and short of mana.
- The pod's opponents answer the final win, seldom a tutor in the middle of a line. A real table would stop more of the long lines, so the short ones (Ritual + Tutor) are worth more than the numbers say.
- A tax (Wandering Archaic, Rhystic Study) is paid in the middle of a line, which can break it.
- Not in the search: Snapcaster Mage, Merchant Scroll, Intuition, Yawgmoth's Will, Relic of Legends, cost reducers.

## More mana (2026-12-23)
After the engine fixes of the same day (Vexing Bauble no longer counters the library exiler we paid for, the combo's two spells are paid together, mana held for a counterspell may pay for a win, Pact of Negation costs {3}{U}{U} at the next upkeep), go_unprotected_turn 2 for all the Gale decks. 2,000 games each, pod vs bluefarm, etali, brigid:

| List | Win rate | Average win turn |
|---|---|---|
| lists/before-mana.txt | 24.9% | 5.1 |
| decklist.txt: six lands, Beseech the Mirror, Wishclaw Talisman in; Merchant Scroll, Dark Confidant, Snapcaster Mage, Windfall, Toxic Deluge, Fact or Fiction, Frantic Search, Thoughtseize out | **27.9%** | 4.8 |

Steps at 1,000 games: two lands 25.8%, four 26.8%, with go_unprotected_turn 2 27.7%, six 28.3%, six and the two tutors 29.8%. The One Ring and Necrodominance: 25.9%, no.

Found by reading lost games: in 300 games, 45 were lost after a turn that ended with Oracle and a library exiler in hand (35 after the fixes, mostly short of mana). Most of the early "finds no pieces" verdict was this.
