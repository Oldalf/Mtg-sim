# Gale Scepter mill (gale-scepter-mill)

Pod-only cEDH, the fifth Gale deck (2026-12-25). Asked for by Pontus: mill as a real win next to Thassa's Oracle. List: decklist.txt (= ../lists/scepter-mill.txt), primer: primer.md. It extends the Oracle deck (../oracle-algorithm/).

## Modelled
- The Scepter loop (scepter-loop.ts): tried on a copy, then played round by round; Brain Freeze from hand or found by a tutor the loop pays for. The others answer it once, when it is declared: a counterspell on Reversal or removal on the Scepter.
- Endless mana with three or more nonland mana (endless-mana.ts): The One Ring, Faerie Mastermind, draw spells and tutors dig for the finisher.
- Which win the tutors look for (win-plans.ts, `scepter_head_start`).
- Mnemonic Betrayal cast by Gale from the graveyard (betrayal-recast.ts, `betrayal_least_cards`). Scion bins it gladly.
- Wheels are held while a piece is in hand; rocks come before Gale.

## Results
Pod A = bluefarm etali brigid, pod B = brigid kefka sisay. 25% is an even share.

| Version | Games per pod | A | B |
|---|---|---|---|
| **decklist.txt, final** | 1,000 | **27.2%** | **22.5%** |
| The same with `scepter_head_start` 0 | 1,000 | 30.5% | 23.6% |
| lists/lands-31.txt (3 more lands) | 1,000 | 28.3% | 22.2% |
| lists/no-oracle.txt | 1,000 | 9.8% | 7.2% |
| Before wheels held and rocks first: | | | |
| - `scepter_head_start` 1 (default) | 500 | 26.2% | 24.6% |
| - 0 (Scepter when it is as close as Oracle) | 500 | 28.6% | 26.2% |
| - -9 (tutors always for Oracle) | 500 | 28.2% | 25.8% |
| - 9 (tutors always for the Scepter) | 500 | 21.6% | 18.2% |

Noise: about 3 points at 1,000 games, 4 at 500. For comparison: gale-oracle-algorithm 35.5 / 29.4%.

Wins of the final build (497): Oracle + Consultation 56%, Oracle + Tainted Pact 33%, Scepter mill 11%, last one standing 1%.

`scepter_head_start` stays 1: 0 may win 1 to 3 points more (about the noise), but the mill drops from 11% to 7% of the wins, and mill is what this deck is for.

What the games show: the Scepter was cast in 214 of 2,000 games and the loop ran in 69. Most of the others had no finisher or no rocks yet, and died a turn or two later. Gale's Betrayal fired in 6 games of 2,000; Betrayal was cast from hand in about 76. The trick is barely tested: Entomb, the best way to put Betrayal in the graveyard, is not in the list, and the engine casts Betrayal from hand for small value, which exiles it.

## Not modelled
- Dramatic Reversal as a ritual (Mana Vault and Grim Monolith).
- The loop does not pay for Rhystic Study, so those players draw.
- Commandeer: in the approved plan, but it needs a rule for taking over a spell, so it waits in the maybeboard.
- Mindbreak Trap exiling the storm copies: the loop is answered only when it is declared.

## Open
- Entomb for Betrayal (needs an AI rule for what it bins).
