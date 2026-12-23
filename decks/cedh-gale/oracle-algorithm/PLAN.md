# Gale Oracle / Algorithm (gale-oracle-algorithm)

Pod-only cEDH. List: decklist.txt (= ../lists/oracle-algorithm.txt), primer: PRIMER.txt. Shared base: ../shared/.

## Modelled
- Oracle + Consultation / Tainted Pact, Laboratory Maniac + exiler + draw, Gale recasts (shared base game).
- Poison backup (poison-plan.ts): Prologue to Phyresis is cast early as a cantrip; Expansion Algorithm is held and cast
  with exactly the lethal X (10 - fewest poison among living opponents) when payable. In a pod it waits for a
  counterspell or go_unprotected_turn, and is declared as a win (the others may counter it).
- Gale never recasts anything for that Algorithm (the mana is the X). Prologue recast = 2 mana for 1 poison: only as value.
- Cavern of Souls names Wizard (Oracle, Maniac, Snapcaster, Gale uncounterable).
- A second try when the exiler is answered (game.ts): the other exiler in hand, then Snapcaster Mage flashing back the
  first. Each affordable try counts as one backup answer in winAttempt; podBurnCounters pays for it.
- Gale also recasts an exiler once Laboratory Maniac is out (Probe's draw then wins).
- Tainted Pact: the deck has no repeated name (four differently named basics), tested on decklist.txt.
- Snapcaster Mage and Expansion Algorithm are never cast outside those lines.

## Facts
- Primer says X = 8 / 12 mana with a Gale recast of Prologue. Without the recast it is X = 9 for 11 mana: Gale's recast
  costs 2 to save 1, so the AI casts Algorithm straight.
- 300-game pod (vs bluefarm etali brigid, eco, seed 1): 16.3% wins, avg win turn 5.5, 0.04 s/game. No Algorithm cast seen.

## Left
- Algorithm is not tutored for; the tutors only look for Oracle / exiler / counterspell.
- Maniac + Prologue as the draw (shared DRAW_SPELLS lacks it).
- Snapcaster retry is a backup count, not a real second resolution; no Snapcaster-as-creature value play.
- No pod scenario test for the Algorithm kill (unit test goldfish only).
- Test list from the primer: with/without Algorithm, 4 vs 6 basics, Gale cast or not.

## Tuning (pod vs bluefarm etali brigid, eco, -n 2000; `--seed` does not change pod batches, so one 2000 run each)
Baseline 11.6% (1000 games: 12.3%). Start list: lists/start.txt.
| Change | Win % | Kept |
|---|---|---|
| Tutor fix: Merchant Scroll takes Mystical Tutor, not a counterspell; tutors imprint/bin after counters | 11.7 | yes (misplay fix) |
| go_unprotected_turn 3 / 2, gale_earliest_turn 5 | 11.7 / 11.7 / 11.6 | no effect |
| -Algorithm -Copy Enchantment -Archmage Emeritus, +Dimir Signet +Dark Confidant +Sensei's Top | 11.7 | yes (dead cards) |
| -5 counters (Misdirection, Dispel, Mindbreak Trap, Flusterstorm, Counterspell) +Fact or Fiction, Thought Vessel, Underground River, Dig Through Time, Dark Petition | 12.6 | yes |
| Dig Through Time, Dark Petition -> Sunken Ruins, Duress | 12.9 | yes |
| -Mana Sculpt -Miscalculation -Spell Pierce, +Arcane Signet, Fellwar Stone, Mind Stone | 14.3 | yes |
| -Remora -Opposition Agent +Coalition Relic, Coldsteel Heart | 13.2 | no |
| -High Tide -Energy Tap +Choked Estuary, Fetid Pools (25 lands) | 15.3 | yes |
Final 15.3%. Finding: mana (rocks, lands) beats counters; 8 counters left (was 16), Algorithm never fired. Poison now only Prologue as a cantrip (poison-plan.ts stays, unused without Algorithm).

## Shared line search (2026-12-23)
The search in `../shared/line-search.ts` finds and plays the winning turn (Gale recasting Demonic Tutor off Demonic Consultation, for example). With it, out Pongify, Geist of Saint Thalia, Nightscape Familiar, Snuff Out, Ledger Shredder; in Entomb, Reanimate, Dark Petition, Personal Tutor, Lim-Dûl's Vault: 17.8 -> 20.1% (1,000 games each). Confirmed at 18.4% over 2,000 games. The list before: `lists/before-line-search.txt`.
