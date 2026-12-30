# Blue Farm (Tymna the Weaver + Kraum, Ludevic's Opus): deck plan

A cEDH turbo / midrange deck (bracket 5), Kinnan's player's deck from 2026-12-16 on: Tremnek's public tournament list. Pod-only (the `/add-deck` light path); root PLAN.md task 10.

## Files

- `decklist.txt`: the list as given. `primer.md`: Tremnek's primer, trimmed (no changelog, results or exclusions).
- `cards.ts`: names, VALUE, HOLD, the tutors and counterspells. `game.ts`: the tutor targets. `candidates.ts`: what the AI may do now. `ad-nauseam.ts`, `intuition*.ts`: one play each. `cleanup-hand.ts`: the hand kept after a big draw. `draw-engine-line.ts`: when to cast Necropotence and Necrodominance, and with which rituals. `end-step-win.ts`: how much life to pay them, and the win with Borne Upon a Wind in our end step. `winning-hand.ts`: the hand kept that wins next turn.
- `tests/bluefarm.test.ts`: Tymna, the tutor targets, the Oracle win.
- The combo is the engine's: `engine/game/oracle-combo-deck.ts` (shared with Kefka) and `engine/game/breach-loop.ts`. So is the search for this turn's winning line (since 2026-12-28, shared with Kefka: `win-line-deck.ts`, `win-line.ts`, `bargained-beseech.ts` and `upkeep-tutor.ts` in `engine/game/`); Intuition's moves in it are `intuition-line.ts`. Tymna: `engine/card-rules/attack-triggers.ts`; Kraum: `engine/card-rules/opponent-spell-triggers.ts`.

## How the deck wins (the primer, 2026-12-16)

Turbo first (rituals, fast mana, tutors, one-card wins), a midrange draw-engine game as backup. Win lines: Underworld Breach + Lion's Eye Diamond + Brain Freeze (the centrepiece), then Thassa's Oracle or milling the table; Thassa's Oracle + Demonic Consultation / Tainted Pact; one-card wins (Ad Nauseam, Necropotence, Intuition, a to-hand tutor with Breach).

## Simulation rules (2026-12-16)

- The win: Thassa's Oracle with an empty library, or the Breach loop milling every opponent (as Kefka). A pod: every other player out.
- Second measure: the first opponent dead (rarely; the deck wins by combo).
- Combat: the engine's goldfish combat; Tymna draws one card per opponent dealt combat damage (paid while our life stays at 10 or more), once a turn.
- Opponents: goldfish do nothing; in a pod the other decks play and answer.

## How the AI plays

- Commanders first, then the combo whenever a copy of the game wins with it, then tutors (85 while a piece is missing), then the hand by VALUE.
- Tutors: a missing piece of the line with fewer pieces missing (Breach line on a tie), else a counterspell if none is held, else the best card.
- Ad Nauseam only with 2 mana spare; Wheel of Fortune from a hand of 2 or fewer; Mox Diamond only with a land to discard; Gamble from a hand of 5 or more; Diabolic Intent never sacrifices a commander.
- Necropotence and Necrodominance (paid for with rituals): with mana left for Borne Upon a Wind and no win in hand, pay down to 8 life and win in the same end step, or keep a hand that wins next turn. Otherwise only to refill a hand with at most one spell.

## First results (2026-12-16)

- Goldfish (3,000 games): win by turn 4 / 6 / 8 / 10: 6.9 / 25.1 / 44.5 / 60.9%. Pod race against goldfish (300): 56.3% by round 10, as goldfish.
- Pod `sisay brigid etali bluefarm` (500 games, noise about 4 points): Sisay 39.2, Brigid 27.8, Etali 15.0, Blue Farm 17.6%; Blue Farm's average win turn 5.4, out first 9.2%, win attempts stopped 11.5%.

## Part (e): Necropotence's kind of card, Intuition, the Breach loop's mana (2026-12-16, full power)

Pontus asked whether Necropotence is a one-card win: it is a draw engine; the primer calls it a win card because the cards it draws hold a combo and the mana for it. So it stays the engine's draw engine (at our end step, life for a hand of seven, keeping 10 life) and the combo candidates turn the draws into a win.

- Necrodominance: an engine rule (`life-loss.ts`): no draw step, life for cards at our end step up to a hand of five, hand size five, and a card bound for our graveyard is exiled instead (GameCore `isGraveyardReplacedByExile`). It kills the Breach loop (nothing to escape), so the deck casts it only without Breach in hand or out.
- Intuition: an engine rule (`mana-spells-and-tutors.ts`, the hook `intuitionPile`). With Breach in hand or out (without Breach: the section of 2026-12-28 below): the loop's missing pieces go in the pile, the opponent gives us the card we want least, the binned pieces are escaped.
- Wishclaw Talisman: cast and activated at once as a tutor (its move to an opponent is now in the game log, an engine fix).
- The Breach loop (engine, shared with Kefka) casts Dark Ritual, Cabal Ritual and Rite of Flame from hand, before Breach and before Lion's Eye Diamond discards them. Kefka (2,000 goldfish): 89.3 -> 89.4% by turn 10, unchanged.
- Found in a trace: Lion's Eye Diamond made white (the deck's first colour); the colours are now listed blue first.

| (3,000 goldfish) | by turn 4 | 6 | 8 | 10 |
|---|---|---|---|---|
| parts (a)-(d) | 6.9% | 25.1% | 44.5% | 60.9% |
| part (e) | 9.9% | 34.1% | 57.7% | 72.9% |

Pod `sisay brigid etali bluefarm` (2,000 games, noise about 2 points): Sisay 36.6, Brigid 27.9, Etali 14.2, Blue Farm 20.9% (was 17.6% on 500 games); Blue Farm's average win turn 5.2, stopped 14.2%.

## Part (f): Culling the Weak, protection, the pods (2026-12-16, full power)

- Culling the Weak is the engine's ritual (Pontus approved Edgar moving; within noise); Blue Farm never sacrifices a commander to it.
- In a pod each combo candidate also comes with Grand Abolisher, Voice of Victory or Silence cast first when the mana pays for both (`candidates.ts` withProtectionFirst). Hexing Squelcher is the engine's: our spells can't be countered.
- Pod `sisay brigid etali bluefarm` (2,000): Blue Farm 20.8% (was 20.9%), its win attempts stopped 14.2 -> 12.2%. It loses on speed, not to answers.
- The other pods (2,000 each): with Sisay, Kefka, Etali 19.6%; with Sisay, Brigid, Kefka 18.1%; with Brigid, Kefka, Etali 23.9%.

## Pod answers and speed (2026-12-27)

- Fixed in the engine: Red Elemental Blast and Pyroblast always counter Thassa's Oracle as she is cast (they can't hit the black exile spell after her), and a Pact of Negation that can't be paid for is still cast when the game is lost otherwise. Against haunted-undying (2,000 games a pod) Gale falls from 42.8 / 37.1% to 39.1 / 34.5%; Blue Farm wins 16.7%.
- Tested, not adopted: `hold_from` 3 for Blue Farm and Sisay (mana kept open for an answer from round 3). Blue Farm 16.7 -> 15.3%, Sisay 22.2 -> 21.3%.
- Still too slow: 500 goldfish games won by turn 4: haunted-undying 47.6%, Brigid 20.8%, Kefka 9.6%, Blue Farm 9.4%, Sisay 2.4%. Blue Farm and Kefka have the same Oracle combo as the Gale decks but not their line search (a difference, not a proven cause).

### Two misplays fixed (2026-12-27)

- Lands drawn after the turn's land drop was offered (Tymna, a draw spell) stayed in hand. The engine now plays them (`playLandDrawnLater`), in every deck.
- Necropotence only filled the hand (3.6 life on average). Blue Farm and Kefka now dig down to 22 life while a combo piece is missing, and keep a hand that can win (`engine/game/combo-cleanup-hand.ts`, shared with haunted-undying).

| (1,500 goldfish) | by turn 4 | by turn 6 | by turn 8 |
|---|---|---|---|
| Blue Farm before | 11.3% | 44.6% | 71.9% |
| Blue Farm after | 12.2% | 49.5% | 76.7% |
| Kefka before | 11.2% | 44.3% | 77.1% |
| Kefka after | 11.5% | 48.1% | 78.3% |

- Pods (2,000 games, noise about 2 points): Blue Farm 16.7 -> 17.7% with Gale, 20.1 -> 21.6% in `sisay brigid etali bluefarm`; Kefka 18.2 -> 17.6%; haunted-undying 39.1% as before. Within noise.
- Tested, not adopted (4,000 goldfish): four mulligan rules by mana sources or fast mana (-2.7 to +0.2 by turn 6, 2 to 5 lands stays), Necropotence before the commanders (-0.4), a tutor and the win planned together (+0.2: the planner finds it already), Ad Nauseam down to 6 life (+0.1).

## Why it won too little: it drew the cards but found no line (2026-12-27)

The AI chose one card at a time. After Ad Nauseam it held 12 to 23 cards with its lands untapped, cast one tutor and discarded to seven. A test turn with five lands and 18 random cards in hand was won 34% of the time; now 49%.

- `win-line.ts`: searches mana, tutors to hand and Underworld Breach with escaped tutors, on copies of the game, until a known win can be paid for. It does not know what we would draw.
- `bargained-beseech.ts`: Beseech the Mirror was never bargained. Now it casts Thassa's Oracle (no blue mana), Breach or Necropotence for free.
- `cleanup-hand.ts`: one win line, a land, mana and a counterspell, not all six combo pieces.
- `game.ts`: no Mystic Remora upkeep or tax with a win in hand, never {4}; Force of Will no longer exiles Thassa's Oracle before Rhystic Study.

| | Goldfish T4 / T6 (3,000) | `bluefarm etali brigid sisay` (1,000) | `bluefarm brigid kefka sisay` (1,000) |
|---|---|---|---|
| before | 12.8 / 49.7% | 20.3% | 19.7% |
| win line, Beseech, cleanup hand | 15.6 / 54.4% | 23.5% | 22.8% |
| and Remora, taxes, Force of Will | not run | 24.3% | 23.8% |
| seeds 1001-2000, before -> after | | 21.2% -> 25.1% | 22.7% -> 26.0% |

- Tested, not adopted (goldfish 3,000, or 1,000 a pod; all within noise): lands and fetches chosen for {U}{U}{B}, tutors for Sol Ring when short of mana, Ad Nauseam or Necropotence before the commanders, Necropotence down to 16 or 11 life, countering more combo pieces and commanders.
- Not a cause: unused counterspells. At 296 win attempts of the others it held a counterspell 169 times, but one that was legal and payable only 12 times: they win with creatures and abilities.
- Next: Intuition without Breach (done, below), a line played behind Silence or Grand Abolisher, the same search for Kefka (done, `decks/kefka/PLAN.md`).

## Ad Nauseam: discarded, waited for five real mana, tutored too late (2026-12-28)

The "held and not cast, 35 of 37 lost" above counted a tapped Mana Vault as mana; the real count is lower. Ad Nauseam comes up in about 25 of 500 games, so it was tested with Ad Nauseam on top of the library in our turn 3 upkeep (300 seeds a pod, the same seeds, pods A `bluefarm etali brigid sisay` and B `bluefarm brigid kefka sisay`).

| Change (each on top of the first) | Wins A / B of 300 | Change over both |
|---|---|---|
| before | 68 / 69 | |
| `discardValue`: kept over counterspells (Kefka made us discard it in 45 of 100 games) | 67 / 77 | +1.2 +/- 0.8 |
| and `ad-nauseam.ts`: instant rituals help pay for it at the end of the opponents' turns | 71 / 77 | +1.8 +/- 1.1 |
| and `upkeep-tutor.ts`, without the rituals: an instant tutor in our upkeep, when its card wins this turn | 74 / 79 | +2.7 +/- 0.9 |
| all three | 79 / 81 | +3.8 +/- 1.2 |

- Normal pods, seeds 1-1000: A 24.7 -> 24.5%, B 23.8 -> 24.8%; together +0.4 +/- 0.3. A rare card moves little.
- Tested, not adopted (no change): revealing down to 5 life, 4 mana to spare in the main phase, only at the end of the opponents' turns, not below 18 life.
- Ad Nauseam for free on turn 3 wins about 27%, little over a normal game: tutoring for it is not worth trying.
- It wins when it leaves a big hand: 14 of 24 games with 14 or more cards, 1 of 12 with fewer (150 games of pod A).

## Intuition without Breach (2026-12-28)

Intuition was cast only with Breach in hand or out. Now it is a move of the line search (`win-line.ts`), played only when a line wins with each of the three cards the opponent may give us; the opponent gives the one with the longest way to the win.

- `intuition-piles.ts`: Breach, Lion's Eye Diamond, Sevinne's Reclamation (Brain Freeze for one we have); with Breach, the missing pieces and cards to exile; with Thassa's Oracle in hand, the two exilers and Demonic Tutor.
- `intuition.ts`: the primer's 3 + 3, cast at the end of the opponents' turns when it wins next turn whatever we draw. Three mana is held for it on our turn.
- Sevinne's Reclamation returns Breach, then the Diamond; Intuition stays in the graveyard until the loop has its pieces.

| Same seeds, pods A / B as above | Wins before | Wins after | Change over both |
|---|---|---|---|
| Intuition on top in our turn 3 upkeep (300 a pod) | 79 / 84 | 118 / 124 | +13.2 +/- 1.7 |
| normal pods, seeds 1-1000 | 245 / 248 | 266 / 258 | +1.6 +/- 0.3 |

- With six mana this turn the loop needs about eight spare cards in hand and graveyard; with three mana now and five lands next turn, six are enough.
- Drawn on turn 3 it wins 40% of the pods, Ad Nauseam 27%.

### Tutors find Intuition (2026-12-28)

`isIntuitionWorthTutoring`: a tutor (not Gamble) finds Intuition while both win lines miss more pieces than it and the other tutors in hand can find. A held Intuition is discarded or exiled to Force of Will late, as Ad Nauseam is. The line search also tries a tutor for Intuition and a bargained Beseech the Mirror that casts it for free.

| Pods A / B, 1,000 each | Wins, seeds 1-1000 | Change | Wins, seeds 1001-2000 | Change |
|---|---|---|---|---|
| before | 266 / 258 | | 287 / 283 | |
| only kept from discards | 268 / 268 | +0.6 +/- 0.2 | not run | |
| only kept and in the line search | 273 / 277 | +1.3 +/- 0.3 | not run | |
| kept and tutored for | 296 / 311 | +4.2 +/- 0.7 | 327 / 343 | +5.0 +/- 0.7 |
| all three (in the deck) | not run | | 330 / 350 | +5.5 +/- 0.7 |

- Not adopted: tutoring for it only with four mana sources out (+2.0), or also with other tutors in hand (no change).

## Casting order and mulligans in pods: nothing to gain (2026-12-30)

It wins 29.5% over its four cEDH pods (an even share is 25%), second to Gale's 37.5%. In 52 logged games it spends less mana on turn 2 than Gale, Sisay and Brigid (1.6 against 2.4 to 2.5), casts Rhystic Study late (round 4, all decks) and keeps hands without fast mana. Changing that does not help. 500 games a pod, the same seeds:

| Change | All four | etali, brigid, sisay | gale, kefka, etali | gale, witherbloom, brigid | witherbloom, kefka, sisay |
|---|---|---|---|---|---|
| none | 29.5% | 25.4 | 33.2 | 25.6 | 33.8 |
| Rhystic Study before the commanders | 29.4% | 25.6 | 33.2 | 24.6 | 34.0 |
| and Mystic Remora, Esper Sentinel, Smothering Tithe | 29.2% | 25.6 | 32.2 | 24.8 | 34.2 |
| only Smothering Tithe before the commanders | 29.6% | 26.0 | 32.8 | 25.4 | 34.2 |
| Wheel of Fortune from a hand of 4 or fewer | 29.6% | 25.4 | 33.2 | 25.6 | 34.0 |
| mulligan as Gale: 3 mana sources and a plan (tutor, draw engine, win piece) | 29.9% | 26.2 | 32.0 | 27.8 | 33.4 |
| mulligan: 2 to 5 lands and a plan | 29.2% | 24.8 | 31.8 | 26.4 | 34.0 |
| mulligan: 3 mana on turn 2 and a plan, or 4 mana | 27.9% | 24.8 | 30.4 | 24.8 | 31.8 |
| the same, stricter at six cards and down to four | 27.9% | 25.4 | 31.0 | 24.4 | 31.0 |

- None adopted. The changes are within the noise (about 1.5 points over the four pods), except perhaps the last two, which lose a little.
- The Wheel of Fortune change rarely came up, so that row says little.
- Some turns it does nothing with mana open are deliberate (mana held for Intuition or Ad Nauseam at the end of the opponents' turns). Others were a bug: Necrodominance and Dark Ritual sat in hand for three turns (below).

## Necropotence and Necrodominance (2026-12-30)

Three faults: Necrodominance had no VALUE, so it was never cast with a ritual; the hand discarded to after the draw often could not win; and the cards drawn were never used in the same end step. Pontus: turbo decks (RogSi) draw about 30 cards with it in the end step and win right there. That play is now in, with rituals, Simian Spirit Guide and Rain of Filth for the mana and Borne Upon a Wind to cast the line.

The card and Dark Ritual given on turn 3, 1,200 games each (300 in each of four pods, noise about 1.4 points):

| Play | Necropotence | Necrodominance |
|---|---|---|
| before | 30.4% | 26.1% |
| keep a hand that wins next turn | 33.2% | 28.7 to 28.9% |
| only to refill an empty hand | 35.4% | 35.6% |
| always the big draw, down to 8 life | 31.5% | 29.8% |
| always the big draw, down to 15 life | 32.4% | 27.8% |
| big draw only with no win in hand, down to 8 life (in the deck) | 34.4% | 32.5% |
| never cast | 36.2% | 35.6 to 37.2% |

Normal pods, 6,000 games each (1,500 in each of four pods, noise about 0.6): before 29.4%, refill only 30.4%, always the big draw 30.4%, big draw only with no win in hand **30.6%**.

- With the card forced on turn 3, not casting it still scores highest. Likely reasons, not proven: the life paid matters against three attacking decks, and the draw often passes the turn before it wins. The AI may still play the big hand worse than a person.
- Shared fixes: a land drawn in the end step was played there (against the rules); Simian Spirit Guide never gave mana in a winning line (also Kefka's).
- Not modelled: Valley Floodcaller in Borne Upon a Wind's place.

## Not modelled (held, or played by type and cost)

- Held: Rain of Filth (cast only in a winning line), Borne Upon a Wind (cast only to win in our end step: end-step-win.ts), Silence (cast before a pod win, or defensively), Sevinne's Reclamation (cast only to return Breach in a winning line: win-line.ts), Flare of Duplication, Mockingbird (cast only by the Oracle combo to copy a spent Thassa's Oracle: oracle-combo-deck.ts), Mnemonic Betrayal (cast by the engine in a pod for a value piece or an opponent's Breach fuel: mnemonic-betrayal.ts), Final Fortune and Last Chance (cast by the engine only when the extra turn wins on every copy: engine/game/extra-turns.ts), Deflecting Swat, Snapback (the pod casts the counters and bounce as answers where answers.ts has them).
- Gleaming Splendor and Faerie Mastermind as a win line (Pontus 2026-12-21 and 2026-12-22): loop their activations only when the loop draws every opponent out. Smothering Tithe and Splendor alone can't (about 3 free activations a turn, about 40 needed per library), so today they are only activated with mana left in an opponent's end step.
- By type: Gleaming Splendor, Rograkh (a free body), Birgi's Harnfel.

## Open

- Speed (step 13 task 3, closed by Pontus 2026-12-17; goldfish T6 33.9% -> 41.1%): left for later, Valley Floodcaller in the end-step window.
