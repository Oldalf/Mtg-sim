> ARCHIVED 2026-12-29: not registered in decks/index.ts. Pontus plays gale-haunted-undying; this deck is no longer run and
> its numbers go out of date. The code and lists are kept; add the deck back to decks/index.ts to run it again.

# Gale Doomsday / mill (gale-doomsday-mill, pod-only)

Primer: primer.md. Base: ../shared/game.ts (Oracle + Consultation/Pact, Lab Maniac, Gale's recasts).

## Modelled
- Doomsday: the shared line search (../shared/line-search.ts) builds the pile card by card as the line draws it, for a
  win this turn or after our next draw step (Scion's bin allowed for); doomsday-line.ts plays it (also in the end step
  of the opponent before us with Valley Floodcaller out, now cut) and makes the Necropotence pile (Oracle + counterspells, 5
  life for all of it). Not cast for next turn when the hand already wins next turn without it.
- Held: cards that ruin a pile or a tutored top card, Muddle the Mixture (transmuted), Daze, Brain Freeze.
- Hullbreaker Horror loop (hullbreaker-loop.ts): Sol Ring + Mana Vault returned and recast (engine hook
  `ownPermanentToReturnWithHullbreaker`), Brain Freeze mills us (Oracle in hand) or every opponent. Tried on a copy.
- Tutors look for a land when we have one land and none in hand, else Oracle, then an exiler or Doomsday. Gale value lines: Dark Ritual twice (also Doomsday from hand
  recasts the Ritual), instant tutor then Demonic Tutor, cantrip doubling (shared galeRecastValue); with a pile in the
  library only draws that leave it alone are recast.

## Left
- Diabolic Intent and Culling the Weak are not cards of the line search (cast only as ordinary cards).
- Hullbreaker (not in the list) is not cast in the opponent's end step (uncounterable, loop on our turn); loop uses only Sol Ring and
  Mana Vault (not Grim Monolith / Mox Amber / Lotus Petal as rocks).
- Brainstorm, Ponder, Preordain, Opt, Consider are not used in a pile (they move the library).
- A second exiler is not cast when the first is countered with Oracle's trigger still on the stack (engine).
- Hullbreaker still gets cast as a blocker when facing lethal (engine's flash-blocker rule).
- Duskmantle / Mindcrank (maybeboard) not modelled.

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

## Pass 3 (2026-12-23)
Pod A = bluefarm, etali, brigid; pod B = brigid, kefka, sisay. Win % in A / B. `before-pass-3.txt` is the old list.

| Version | Games per pod | A | B | Kept |
|---|---|---|---|---|
| before | 2,000 | 23.9 | 20.7 | |
| Doomsday in the shared line search | 2,000 | 25.6 | 22.3 | yes |
| + first misplay and rule fixes | 1,000 | 27.5 | 24.3 | yes |
| p1: High Tide, Bubbling Muck, Brain Freeze -> Fellwar Stone, Mox Amber, Thought Scour | 1,000 | 29.0 | 24.8 | yes |
| p2: p1, Jace, Toxic Deluge -> Beseech the Mirror, Wishclaw Talisman | 1,000 | 30.6 | 25.3 | yes |
| p3: p1, Daze, Valley Floodcaller -> Mind Stone, Thought Vessel | 1,000 | 28.6 | 23.8 | no |
| p2 + taxes not paid with the win's mana, hand values, Lim-Dûl's Vault, plan mulligan | 1,000 | 35.0 | 31.2 | yes |
| p5: p2, Daze, Valley Floodcaller -> Mental Misstep, Diabolic Intent | 1,000 | 38.5 | 31.2 | in p8 |
| p6: p2, Laboratory Maniac, Energybending -> Culling the Weak, Diabolic Intent | 1,000 | 37.0 | 32.5 | in part |
| p7: p2, Daze, Timetwister, Counterspell -> Mind Stone, Diabolic Intent, Thought Vessel | 1,000 | 36.4 | 31.8 | no |
| p8: p5, Laboratory Maniac -> Culling the Weak | 1,000 | 39.2 | 32.2 | yes |
| **decklist.txt (= p8), final code** | 2,000 | 37.9 | 33.0 | yes |

No effect at 1,000 games on p2 (35.0 / 31.2): the shared mulligan instead of ours (35.3 / 30.3), Lotus Petal held for a
big play (35.4 / 31.0 without; taken out), hold_from=99 (34.6 / 30.8), no one-land hands (35.5 / 31.6; not taken),
a tutor for a land when stuck on one (35.2 / 31.8; kept as the right play).

What the losses showed: wins lost by paying Rhystic Study and Mystic Remora in the middle of the line (16 of 110 lines),
win pieces and tutors thrown away by scry and discards, Daze, Muddle and Brain Freeze cast for nothing. Left: games stuck
on 0 or 1 land drops by turn 3 (46 of 600 games, 7 won), and wins answered by the table.
Only the total is confirmed; the single steps had 1,000 games (noise about 3). p5 with the final code is as good as p8
(38.9 / 31.9), so Laboratory Maniac is an even swap; without it and Jace there is no backup for Oracle. The engine fixes
of this pass (Verge lands, Deadly Rollick, Beseech the Mirror) also touch the opponents, and the first row is from before them.
