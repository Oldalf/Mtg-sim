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

## Does Doomsday earn its slot? Yes (2026-12-23)
Current list, 2,000 pods (bluefarm, etali, brigid; --eco): 422 wins. Doomsday was drawn in 589 games, cast in 238 and won 112 of those games by its line. Wins by line: Demonic Consultation 202, Doomsday 112, Tainted Pact 93, last one standing 15. The usual win is Doomsday on turn 3 or 4 and Oracle on our next turn. Of the 124 lost Doomsday games, 76 never got another turn. (The old "5 of 300 games" was an earlier list.)

| List | Change | 1,000 games | 2,000 games | Kept |
|---|---|---|---|---|
| decklist.txt | | | 21.1% | yes |
| dd-wishclaw | -Doomsday, +Wishclaw Talisman | 17.2% | 18.2% | no |
| dd-fellwar | -Doomsday, +Fellwar Stone | 16.7% | | no |
| dd-confidant | -Doomsday, +Dark Confidant | 17.1% | | no |
| scour-snuff | -Snuff Out, +Thought Scour | 20.2% | | no (noise) |
| scour-bauble | -Mishra's Bauble, +Thought Scour | 20.5% | 20.6% | no (noise) |
| scour-thay | -Snuff Out, Toxic Deluge; +Thought Scour, Wizards of Thay | 20.9% | 21.1% | no (same) |

- With a pile in the library the AI no longer casts cards that shuffle or reorder it (Ponder, Imperial Seal and so on; it did in about 30 of 238 games): 21.1%, unchanged, kept because it is right.
- Doomsday as a card of the shared line search (probe on a copy, 120 random hands of three line cards, the pile's order chosen freely, so an upper bound). Win this turn with Gale out at 4/5/6/7/8 mana: 7/14/33/50/59% without it, 15/43/58/70/80% with Doomsday in hand too (Grim Tutor instead: 12/23/55/76/89%). Only in the library it adds nothing, so tutors need not look for it. Not built.
- Caveat: the pile waits a turn cycle. The pod's opponents do not attack a pile on purpose (making us draw, milling us), so a real table stops it more often.

## More mana (2026-12-23)
After the engine fixes of the same day (Vexing Bauble no longer counters the library exiler we paid for, the combo's two spells are paid together, mana held for a counterspell may pay for a win, Pact of Negation costs {3}{U}{U} at the next upkeep), go_unprotected_turn 2 for all the Gale decks. 2,000 games each, pod vs bluefarm, etali, brigid:
decklist.txt **24.2%** (1,000 games; in: City of Brass, Gemstone Caverns, Tarnished Citadel, Mana Confluence; out: Dispel, Snapcaster Mage, Ledger Shredder, Merchant Scroll). lists/before-mana.txt 23.2% (1,000 games, within noise). Beseech the Mirror and Wishclaw Talisman on top: 24.2% (2,000), not taken.

Next: Doomsday as a card of the line search (../shared/line-search.ts).
