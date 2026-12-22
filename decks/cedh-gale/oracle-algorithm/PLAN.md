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
