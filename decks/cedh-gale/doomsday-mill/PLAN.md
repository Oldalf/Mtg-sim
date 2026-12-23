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

## Tuning (pod: gale-doomsday-mill vs bluefarm, etali, brigid; --eco; -n 2000, seeds 1-2000; noise about +/-2)
Baseline 11.4% (first 1000 games 12.3%). Lists in lists/ (start.txt = the list before tuning).
| list | change | win % | kept |
|---|---|---|---|
| e1 | -Mental Misstep, Mana Sculpt, Spell Pierce; +Underground River, Gloomlake Verge, Choked Estuary (23 lands) | 13.4 | yes |
| e2 | e1, -Hullbreaker, Mox Amber, Nightscape Familiar; +Personal Tutor, Dimir Signet, Fellwar Stone | 14.3 | partly |
| e3 | e1, same cuts; +Sunken Hollow, Fetid Pools, Shipwreck Marsh (26 lands) | 14.6 | no (too many lands) |
| e4 | e3, -Dispel, Flusterstorm, Daze; +Personal Tutor, Dimir Signet, Fellwar Stone | 15.0 (one sim crash, seed 652) | no |
| e5 | e3, -Ad Nauseam, Windfall, Gush; +Personal Tutor, Dimir Signet, Fact or Fiction | 17.4 | YES (decklist.txt) |
| e6 | e5, -Dispel, Flusterstorm, Daze; +Wishclaw Talisman, Sensei's Divining Top, Culling the Weak | 14.3 | no |
Findings: Doomsday was cast in 5 of 300 logged games; wins came from Oracle + Consultation/Pact. Hullbreaker was cast once in 300 games (7 mana): cut. Ad Nauseam/Windfall/Gush cost life or help opponents in a pod. Seed 25: Opt and Mystical Tutor spent blue before the finish was affordable (AI wish: reserve finish mana).

## Shared line search (2026-12-23)
The search in `../shared/line-search.ts` finds and plays the winning turn (Gale recasting Demonic Tutor off Demonic Consultation, for example). With it, out Geist of Saint Thalia, Thought Scour, Wizards of Thay, Archmage Emeritus; in Grim Tutor, Dark Petition, Entomb, Reanimate: 16.7 -> 20.8% (1,000 games each). Confirmed at 21.1% over 2,000 games. The list before: `lists/before-line-search.txt`.

The swap cut Thought Scour, which the Doomsday pile used to shrink the library: check how often Doomsday itself still wins, and drop it if it does not.
