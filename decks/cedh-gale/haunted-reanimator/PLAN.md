# gale-haunted-reanimator

Gale + Haunted One (background), Dimir 99 with a Wizard engine and a small reanimator package. Pod-only cEDH. List: `decklist.txt` (= `../lists/haunted-reanimator.txt`), primer: `PRIMER.txt`. Shared base: `../shared/` (Oracle + Consultation / Tainted Pact win, Gale recasts).

## Modelled
- Haunted One cast after Gale (`candidates.ts`); Springleaf Drum taps Gale (`permanentToTapForCost`), so the engine's Haunted One rule gives Wizards +2/+0 and undying.
- Saw in Half on an undying Spellseeker (taps Gale with the Drum first): the card returns and both tokens tutor.
- Culling the Weak sacrifices a token Archaeomancer, then an undying creature, else the least wanted creature.
- Entomb for Thassa's Oracle (or a creature to reanimate) when a reanimation spell is held; Reanimate / Animate Dead / Persist on Scholar, Spellseeker, Archaeomancer, Griselbrand (not Oracle: that is the engine's Consultation + Reanimate line).
- Archaeomancer loop (`archaeomancer-loop.ts`): Saw in Half + Culling the Weak cycles until the storm mills every opponent, then Brain Freeze; Demonic Tutor fetches Brain Freeze on the way.
- Mulligan with a card of the plan required; Gale never recasts Toxic Deluge.

## Engine change
Saw in Half's token copies are made after the spell is in the graveyard (`afterSpellResolves`), so their enter triggers can return Saw itself.

## Left
- Tapping Gale on purpose for Oracle's protection (undying vs removal) and other Gale taps (Viscera Seer).
- Wizards of Thay / Baral as a loop-cost reducer: the loop only uses them if they are out already; no deliberate sequencing for them.
- Loop interaction: a pod can respond to Saw in Half; the loop is only held until a counterspell backs it or `go_unprotected_turn`.
- Animate Dead on Oracle (only Reanimate is in the engine's combo line); Persist; Glen Elendra Archmage's counter ability (played generically).

## Tuning (pod vs bluefarm, etali, brigid, -n 2000, eco; --seed does not change pod games)
Start list: `lists/start.txt`. Baseline 12.2% (avg win turn 6.43).

| Change | Win rate | Kept |
| --- | --- | --- |
| Out Kitten, Geist, Windrider, Glen Elendra, One Ring, Remora; in Thoughtseize, Duress, Counterspell, Miscalculation, Force of Despair, Mox Opal | 10.2% | no |
| Out Kitten, Geist; in Thoughtseize, Duress | 11.3% | no |
| Out Kitten, Geist; in Choked Estuary, Sunken Hollow (25 lands) | 13.3% | yes |
| Also out Remora, One Ring; in Temple of Deceit, Frantic Search (26 lands) | 13.3% | yes (no change) |

Gains are within noise (about +/-2). Hand disruption and cheap counters did not help; Wizards are worth keeping. Main finding: the deck finds its combo in only about 9% of games, so more lands and cantrips for consistency is the only direction that moved the number.

## Shared line search (2026-12-23)
The search in `../shared/line-search.ts` finds and plays the winning turn (Gale recasting Demonic Tutor off Demonic Consultation, for example). With it, out Wizards of Thay, Windrider Wizard, Nightscape Familiar, Glen Elendra Archmage; in Grim Tutor, Diabolic Intent, Energy Tap, Unearth: 16.6 -> 21.5% (1,000 games each). Confirmed at 20.5% over 2,000 games. The list before: `lists/before-line-search.txt`.

## More mana (2026-12-23)
After the engine fixes of the same day (Vexing Bauble no longer counters the library exiler we paid for, the combo's two spells are paid together, mana held for a counterspell may pay for a win, Pact of Negation costs {3}{U}{U} at the next upkeep), go_unprotected_turn 2 for all the Gale decks. 2,000 games each, pod vs bluefarm, etali, brigid:
decklist.txt **24.9%** (in: Fetid Pools, Gloomlake Verge, Shipwreck Marsh, Tarnished Citadel, Beseech the Mirror, Wishclaw Talisman; out: Careful Study, Micromancer, Spell Pierce, Griselbrand, Toxic Deluge, Frantic Search). The four lands alone 23.8%; lists/before-mana.txt 22.9% (1,000 games).
