> ARCHIVED 2026-12-29: not registered in decks/index.ts. Pontus plays gale-haunted-undying; this deck is no longer run and
> its numbers go out of date. The code and lists are kept; add the deck back to decks/index.ts to run it again.

# gale-haunted-reanimator

Gale + Haunted One (background), Dimir 99 with a Wizard engine and a small reanimator package. Pod-only cEDH. List: `decklist.txt` (= `../lists/haunted-reanimator.txt`), primer: `primer.md`. Shared base: `../shared/` (Oracle + Consultation / Tainted Pact win, Gale recasts).

## Modelled
- Haunted One cast after Gale (`candidates.ts`); Springleaf Drum taps Gale (`permanentToTapForCost`), so the engine's Haunted One rule gives Wizards +2/+0 and undying.
- Saw in Half on an undying Spellseeker (taps Gale with the Drum first): the card returns and both tokens tutor.
- Culling the Weak sacrifices a token Archaeomancer, then an undying creature, else the least wanted creature.
- Entomb for Thassa's Oracle (or a creature to reanimate) when a reanimation spell is held. Every reanimation spell brings Oracle back for the win; the last one held waits for her.
- `search-piles.ts` (Intuition, Gifts), `beseech-line.ts` (bargained Beseech the Mirror), `hand-values.ts` (what cantrips keep).
- Archaeomancer loop (`archaeomancer-loop.ts`): Saw in Half + Culling the Weak cycles until the storm mills every opponent, then Brain Freeze; Demonic Tutor fetches Brain Freeze on the way.
- Mulligan with a card of the plan required; Gale never recasts Toxic Deluge.

## Engine change
Saw in Half's token copies are made after the spell is in the graveyard (`afterSpellResolves`), so their enter triggers can return Saw itself.

## Pass 3 (2026-12-23)
Two pods, eco. A: bluefarm, etali, brigid. B: brigid, kefka, sisay. An even share is 25%.

| Step | Games per pod | A | B |
| --- | --- | --- | --- |
| lists/before-pass-3.txt, old AI | 2,000 | 24.9% | 20.9% |
| Tutor choice, no taxes during a win, cantrips keep tutors, late land drop, Oracle does not block | 1,000 | 29.9% | 23.6% |
| The line search knows Animate Dead, Persist, Baral, taxes, Opposition Agent, Drannith Magistrate | 1,000 | 31.3% | 25.5% |
| Intuition and Gifts piles, bargained Beseech, Diabolic Intent as a plain tutor | 1,000 | 34.3% | 27.1% |
| Defense Grid, Personal Tutor, Lim-Dul's Vault for Brain Freeze, Scholar, Laboratory Maniac | 1,000 | 34.6% | 28.9% |
| Also Mystic Remora, Consider for Viscera Seer, Saw in Half = decklist.txt | 1,000 | 34.3% | 29.7% |
| decklist.txt, confirmed | 2,000 | **33.5%** | **29.8%** |

- What the losses showed (600 games): 26 announced winning lines came to nothing, 23 of them after paying for Rhystic Study or Esper Sentinel; tutors took a random line card with the win already in hand; Preordain and Ponder threw tutors away; Oracle was cast as a blocker.
- The Archaeomancer loop was never finished in 600 games (Brain Freeze cast 0 times), so its cards went. `archaeomancer-loop.ts` stays for lists that play it.
- The reanimation cards hold their slots but are no better than tutors: Persist and Animate Dead out for Dark Petition and Solve the Equation gave 34.7 / 30.6% (1,000 games, noise 3). Kept for the archetype. The only targets that matter are Oracle and Spellseeker. No big target was tested.
- No gain: Defense Grid alone for Brain Freeze (31.4 / 26.3 against 31.1 / 25.9%), waiting a turn for a counterspell (34.2 / 29.9%, removed), planner_close 15 (31.4% in A against 34.3%, pod B not run).

## Left
- Pod B still stops about 36% of the win attempts, mostly with free counterspells.
- Beseech, Snapcaster Mage, Merchant Scroll and Intuition are not in the shared line search.
- A line with Animate Dead, Persist or Unearth names Reanimate as the spell the pod may counter.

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
