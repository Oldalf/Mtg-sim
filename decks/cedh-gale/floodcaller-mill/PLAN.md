> ARCHIVED 2026-12-29: not registered in decks/index.ts. Pontus plays gale-haunted-undying; this deck is no longer run and
> its numbers go out of date. The code and lists are kept; add the deck back to decks/index.ts to run it again.

# Gale Floodcaller mill (gale-floodcaller-mill)

Pod-only cEDH, the fifth Gale deck (2026-12-26). It replaces the Scepter mill deck (Isochron Scepter is dated; that deck is in git at commit a72b637). Asked for by Pontus: mill as a real win next to Thassa's Oracle. List: decklist.txt (= ../lists/floodcaller-mill.txt), primer: primer.md. It extends the Oracle deck (../oracle-algorithm/).

Against the Scepter list. In: Valley Floodcaller, Banishing Knack, Hullbreaker Horror, Entomb, Reanimate. Out: Isochron Scepter, Dramatic Reversal, Defense Grid (it taxes our Floodcaller on the others' turns), Mind Stone, Thought Vessel (they were Scepter mana).

## Modelled
- The loops (rock-rounds.ts, mill-loop.ts): tried on a copy, then played round by round. The others may counter Knack, and answer the loop once: a counterspell on the artifact or removal on the creature.
- Endless mana (endless-mana.ts): The One Ring recast, Faerie Mastermind, draw spells and tutors dig for the finisher. Not made when it would be colourless with nothing to cast.
- Floodcaller in the end step before our turn (floodcaller-ahead.ts), when the loop misses at most two other cards.
- Knack, Brain Freeze and Reanimate from the graveyard through Gale (gale-casts.ts, hullbreaker-reanimation.ts).
- Which win the tutors look for (win-plans.ts, `loop_head_start`).
- Mnemonic Betrayal cast by Gale (betrayal-recast.ts, `betrayal_least_cards`).

## Results
Pod A = bluefarm etali brigid, pod B = brigid kefka sisay. 25% is an even share. 1,000 games per pod (no-oracle: 500, with setting 1).

| Version | A | B | Wins by a mill (of 2,000 games) |
|---|---|---|---|
| **decklist.txt, `loop_head_start` 0 (default)** | **28.4%** | **23.6%** | 40 (8% of the wins) |
| `loop_head_start` 1 | 23.7% | 20.0% | 48 (11%) |
| The Scepter deck, with the Brain Freeze fix below | 27.6% | 22.5% | 59 (12%) |
| lists/no-oracle.txt | 10.0% | 7.0% | |

Noise: about 3 points at 1,000 games. So the deck wins as much as the Scepter deck did, and mills a little less. For comparison: gale-oracle-algorithm 35.5 / 29.4%.

With `loop_head_start` 1, in 2,000 games: Floodcaller was cast in 222, Knack in 75, the Floodcaller loop ran in 54, and Hullbreaker Horror's in 14. A loop that runs mostly wins; what is missing is its cards in time (three cards and an artifact, and the Floodcaller must wait a turn).

Fixed on the way: once every opponent was milled out, the spare copies of Brain Freeze milled us (engine, `brainFreezeTarget`), and Gale could then draw from our empty library.

## Not modelled
- The Floodcaller attacking after a loop as a kill plan (+1/+1 for each spell).
- The loop does not pay for Rhystic Study, so those players draw.
- Mindbreak Trap exiling the storm copies: the loop is answered only when it is declared.
- Commandeer (in the maybeboard): it needs a rule for taking over a spell.

## Open
- Retraction Helix as a second Knack (in the maybeboard; the rules and the AI know it).
