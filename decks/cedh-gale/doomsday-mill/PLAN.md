# Gale Doomsday / mill (gale-doomsday-mill, pod-only)

Primer: PRIMER.txt. Base: ../shared/game.ts (Oracle + Consultation/Pact, Lab Maniac, Gale's recasts).

## Modelled
- Doomsday line (doomsday-line.ts, doomsday-pile.ts): the pile is chosen for the hand by playing the finish on names
  (draws, Thought Scour, Oracle) for this turn and for after our next draw step; Scion + Gale bins one of the top two
  cards (allowed for in the pile, and the bin takes the least needed card). Finish is tried on a copy first. Also cast
  in the end step of the opponent before us with Wizards of Thay / Valley Floodcaller out (`opponents_end_step`).
  Held in a pod like the other win lines (counterspell, or go_unprotected_turn).
- Hullbreaker Horror loop (hullbreaker-loop.ts): Sol Ring + Mana Vault returned and recast (engine hook
  `ownPermanentToReturnWithHullbreaker`), Brain Freeze mills us (Oracle in hand) or every opponent. Tried on a copy.
- Tutors look for Oracle, then an exiler or Doomsday. Gale value lines: Dark Ritual twice (also Doomsday from hand
  recasts the Ritual), instant tutor then Demonic Tutor, cantrip doubling (shared galeRecastValue); with a pile in the
  library only draws that leave it alone are recast.

## Left
- Hullbreaker is not cast in the opponent's end step (uncounterable, loop on our turn); loop uses only Sol Ring and
  Mana Vault (not Grim Monolith / Mox Amber / Lotus Petal as rocks).
- Brainstorm, Ponder, Preordain, Opt, Consider are not used in a pile (they move the library).
- Archmage Emeritus, Snapcaster + Gale lines and Valley Floodcaller / Thay as a plan (cast only as normal permanents).
- Hullbreaker still gets cast as a blocker when facing lethal (engine's flash-blocker rule).
- Mulligan is the shared one; Duskmantle / Mindcrank (maybeboard) not modelled.
