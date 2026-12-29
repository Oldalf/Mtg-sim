> ARCHIVED 2026-12-29: not registered in decks/index.ts. Pontus plays gale-haunted-undying; this deck is no longer run and
> its numbers go out of date. The code and lists are kept; add the deck back to decks/index.ts to run it again. floodcaller-mill builds on this folder's code.

# Gale Oracle (gale-oracle-algorithm)

Pod-only cEDH. List: decklist.txt (= ../lists/oracle-algorithm.txt), primer: primer.md. Shared base: ../shared/.
("Algorithm" in the name: Expansion Algorithm, a poison win cut long ago.)

## Modelled
- Oracle + Consultation / Tainted Pact, Laboratory Maniac + exiler + draw, Gale recasts, the line search (shared).
- Finding the pieces (finding-cards.ts): cantrips keep tutors and pieces, Intuition / Gifts Ungiven take piles of tutors, Lim-Dûl's Vault pays life until a piece shows, Muddle the Mixture is transmuted. Vampiric, Mystical and the Vault wait for the end step before our turn.
- Necropotence digs down to `necropotence_life_kept`; the cleanup keeps the hand that wins next turn (hand-to-keep.ts).
- Both pieces in hand but not the mana: tutors, cantrips and moxes look for mana (mana-for-the-win.ts).
- Just before the win (before-the-win.ts): Thoughtseize / Duress on the biggest hand, Vexing Bauble / Defense Grid.
- After a stopped win: the other exiler in hand at once; Snap returns the spent Oracle (oracle-again.ts), else Laboratory Maniac takes its place.
- Mulligan (mulligan.ts): a hand needs mana and a plan (a piece, a tutor, Necropotence or Rhystic Study).
- Cavern of Souls names Wizard. No repeated card name, so Tainted Pact empties the library (tested on decklist.txt).

## Pass 3 (2026-12-23)
Pod A = bluefarm etali brigid, pod B = brigid kefka sisay. The gain is in how the AI plays, not in the list.

| Version (cumulative) | Games per pod | A | B |
|---|---|---|---|
| Before | 2,000 | 22.4% | 18.1% |
| Digs for its pieces, piles of tutors, Vault, Muddle | 2,000 | 26.1% | 24.5% |
| Winning line keeps its mana, end-step tutors, Necropotence digs, taxes | 2,000 | 29.4% | 25.1% |
| Mulligan needs a plan, discard before the win | 2,000 | 31.3% | 25.8% |
| Mana for held pieces, Snap on the spent Oracle, lands drawn in the main phase are played, Gloomlake Verge taps for {U} | 2,000 | 33.6% | 29.2% |
| **decklist.txt**: -Baral, -Sensei's Divining Top, +Vexing Bauble, +Defense Grid | 2,000 | 34.0% | 29.6% |
| **Final build** (pool mana no longer blocks plays when nothing is held) | 2,000 | **34.0%** | **29.4%** |

The list change is within the noise (+0.4 in both pods). The engine fix for Verges and Spire of Industry also helps Blue Farm and Brigid. List before: lists/before-pass-3.txt.

No gain (1,000 games per pod, against 36.3 / 29.5 or 35.8 / 29.3 of the same build):
| Tried | A | B |
|---|---|---|
| Vexing Bauble only (for Baral) | 35.5% | 29.4% |
| Also Ad Nauseam and Flusterstorm for Timetwister and Energybending | 35.8% | 28.8% |
| Never casting Scion of Halaster | 35.2% | 30.4% |
| Gale from turn 5 | 34.5% | 29.2% |

`hold_from=99` (never hold mana for answers): 33.1% in A against 33.5%, B not run.

What the losses show: mostly killed first (turns 4-6), and 24% (A) / 36% (B) of the win attempts are stopped, two in three by a free counterspell on the exiler.

Left: Pact of Negation and other cards coloured by an indicator count as colourless for Chrome Mox and pitching (engine).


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
Final 15.3%. Finding: mana (rocks, lands) beats counters; 8 counters left (was 16), Algorithm never fired.

## Shared line search (2026-12-23)
The search in `../shared/line-search.ts` finds and plays the winning turn (Gale recasting Demonic Tutor off Demonic Consultation, for example). With it, out Pongify, Geist of Saint Thalia, Nightscape Familiar, Snuff Out, Ledger Shredder; in Entomb, Reanimate, Dark Petition, Personal Tutor, Lim-Dûl's Vault: 17.8 -> 20.1% (1,000 games each). Confirmed at 18.4% over 2,000 games. The list before: `lists/before-line-search.txt`.

## Mill combo (2026-12-23)
Tried: Mesmeric Orb + Basalt Monolith (code and list on the local branch `cedh-gale-oracle-mill`, not merged: out Prologue to Phyresis, Mind Stone). Tap the Monolith for {C}{C}{C}, pay {3} to untap it, Orb mills us one: the whole library for 5 mana. Then Oracle from hand (7 in all), Reanimate from hand, or with Gale out any castable instant from hand: he casts the milled Reanimate on the milled Oracle.

| Games each | decklist.txt | lists/orb.txt | Combo played |
|---|---|---|---|
| 1,000 | 20.0% | 19.0% | 2 (both won) |
| 2,000 | 18.4% | 17.8% | 5 (all won) |

Verdict: not worth it. It does what Demonic Consultation does for one mana, and every tutor that could find a piece finds Consultation instead.

Also looked at (exact card texts, not simulated; mana for the pieces and first use):
| Combo | Mana | New slots | Why not |
|---|---|---|---|
| Painter's Servant + Grindstone | 6 | 2 | {3} and a tap, so one player a turn; on us it is a dearer Mesmeric Orb line |
| Duskmantle Guildmage + Mindcrank | 7, and an opponent must then lose life or be milled ({2}{U}{B}: 11) | 2 | each opponent needs a start of their own |
| Bloodchief Ascension + Mindcrank | 3 | 2 | needs three quest counters first |
| Isochron Scepter + Dramatic Reversal, then Brain Freeze | 6 | 3 | needs rocks for three mana and Oracle or a draw for the table; Merchant Scroll and Muddle the Mixture find pieces |
| Helm of Obedience + Leyline of the Void | 9 | 2 | one opponent per turn |
| Leveler | 5 | 1 | exiles our library, then Oracle: 7 mana |

## More mana (2026-12-23)
After the engine fixes of the same day (Vexing Bauble no longer counters the library exiler we paid for, the combo's two spells are paid together, mana held for a counterspell may pay for a win, Pact of Negation costs {3}{U}{U} at the next upkeep), go_unprotected_turn 2 for all the Gale decks. 2,000 games each, pod vs bluefarm, etali, brigid:
decklist.txt **22.4%** (in: Gloomlake Verge, Shipwreck Marsh, Gemstone Caverns, Tarnished Citadel; out: Prologue to Phyresis, Dark Confidant, Snapcaster Mage, Merchant Scroll). lists/before-mana.txt 20.6%. Beseech the Mirror and Wishclaw Talisman on top: 22.7%, not taken.
