# Sisay (Sisay, Weatherlight Captain): deck plan

Five-colour legends combo, cEDH (bracket 5), Pontus's own deck. Sisay fetches legends until two untappers make endless mana, then Mount Doom is untapped again and again. Two lists: `decklist.txt` (the Swaney classic) and `lists/swaney_new.txt`. Run it with `npm run sim -- sisay` (see the root README); the cEDH plan is step 13 of the root `PLAN.md` (C1 to C9).

## Files

- `index.ts`: deck registration, the two numbers' names, `--diag` measures.
- `config.ts`: the settings (`max_turn` 10, `opponents_end_step`, `fetch_order`).
- `cards.ts`: card names, `VALUE` (how much the AI wants each card out), `HOLD` (never cast in a goldfish game), the counterspells.
- `fetch-order.ts`: what Sisay fetches first, plain data; `--set fetch_order=1` the primer's order, `2` the Ioreth line first.
- `game.ts`: `SisayGame`: the two numbers, what to fetch and tutor for, the colours, the loop overrides.
- `candidates.ts`: everything the AI may do now, with a score.
- `loops.ts`: the win: a short search on copies finds a mana round and a Mount Doom round.
- `mulligan.ts`: which hands to keep (plain data).
- `tests/sisay.test.ts`: Sisay's search, the tutors, four loop boards.
- The card rules are the engine's: `engine/card-rules/mana-sources.ts` (C2b), `tutors-onto-battlefield.ts` (C2c), `untappers.ts` (C2d).

## How the deck wins (Pontus, 2026-12-06)

- Endless mana from two untappers that untap each other and a mana source (Ioreth and Marvin, Derevi and Emiel, with Tyvar or Shang-Chi for summoning sickness), then endless Mount Doom untaps: 1 damage to each opponent per round.
- Combat damage counts too.

## Simulation rules (agreed 2026-12-06)

- **Opponents:** 3 goldfish at 40 life. **Win:** all three at 0, by turn 10 (`max_turn` 10).
- **Second number:** the win while holding a counterspell we could cast at that moment: Pact of Negation, Fierce Guardianship (Sisay out), Mental Misstep (more than 2 life), Force of Will (another blue card to exile) for free; Flusterstorm, Force of Negation, Mindbreak Trap, Swan Song with the mana left.
- **Sisay** is activated at the end of the opponents' turns, with the mana kept from our turn (`opponents_end_step`).
- **Goldfish opponents never pay for Smothering Tithe.**
- **Loops:** three rounds are played for real, then the rest is shortcut; the damage goes through `damageOpponent`.
- **Counterspells, removal and protection** are held (no targets in a goldfish game). Imposter Mech is never cast.
- **Not modelled:** Deadpool's text swap, Emiel's {G/W} counters, Shang-Chi's mana for creature abilities, Marvin copying mana abilities, Derevi tapping the opponents' permanents, Tyvar's -2, Teferi's -2 and -7, Chord's convoke, Nature's Rhythm's harmonize, Ranger-Captain's sacrifice, Delighted Halfling's coloured mana for legends, Tataru's and Forbidden Orchard's opponent side. Played generically (by type and cost): Agatha's Soul Cauldron, Colossal Skyturtle, Deadpool, Esper Sentinel, Gran-Gran, Lavinia, Mystic Remora, Teferi, Time Raveler, The Cabbage Merchant, Wan Shi Tong, Boseiju and Otawara (as lands); in the new list also Chatterfang, Warren Soultrader, Liliana the Faultless, The Queen of Dale, Deafening Silence. Mana Vault is used once (its {4} untap in the upkeep is not modelled).

## How the AI plays

- **Mana first:** fast mana and mana creatures by `VALUE`, then Sisay.
- **Sisay aggressively** (Pontus, 2026-12-06): her search is offered on our own turn (score 90, above every spell but Sisay herself and the loops) and in the end step window, whenever we can pay WUBRG; nothing is held back for the end step (`hold_wubrg` 0). What she fetches makes the mana for the next search, and a land, an artifact, Kinnan, or a creature with Samut, Tyvar or Shang-Chi out helps the same turn. The setting's other rules, for comparison: 1 keeps WUBRG for the end step unless a fetched creature taps at once, 2 unless the fetch helps this turn. 500 games, by turn 6 / 7 / 8 / 10: rule 1 21.0 / 43.8 / 65.6 / 89.4%, rule 2 23.4 / 45.8 / 67.8 / 90.2%, rule 0 36.2 / 62.0 / 81.2 / 93.4%.
- **Lands:** white first while Sisay waits in the command zone; Crop Rotation only for Gaea's Cradle (three creatures) or Mount Doom (a loop may be on the board), never for a fetch land (the engine leaves a fetch land put onto the battlefield uncracked).
- **The planner's look-ahead** skips the loops (the real game tries them first): nine times faster, a few points slower (C2f).
- **What to fetch:** Sisay, Green Sun's Zenith, Chord of Calling and the X searches take the first card of the fetch order they can find. A tutor to hand or top takes it when Sisay can't fetch it herself (not out, or it costs her power or more), else the card wanted most out.
- **The loops** (`loops.ts`): when the board may hold a loop (Mount Doom or Sisay out, and two untappers, or a blink and a creature with an enter trigger), a depth-4 search on copies looks for a round that leaves the pieces as they were with more mana. With endless mana, Sisay fetches what she can first; then a Mount Doom round that lowers the opponents. The pieces' own mana is kept out of payments while a round is played. The loops are tried once per board (turn and battlefield): without a Mount Doom round, playing the mana again changed nothing and filled the log (one game had 1,293 blinks).
- **Ioreth and Marvin alone don't kill:** Ioreth's second untap is for two legendary *creatures*, so Mount Doom (a land) needs the "untap one" the mana round already uses. The classic list wins from there by fetching Derevi and Emiel (a test checks this).

## First results (2026-12-06)

Classic list (`decklist.txt`), 500 games, eco mode (noise about ±2 points):

| Win by turn | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| Win | 3.8 | 14.0 | 29.0 | 41.4 | 53.4% |
| Win holding a counterspell we could cast | | | | | 38.4% |

- Every win by turn 10 is a Mount Doom loop (53.4%); combat alone never got there. 90th-percentile game: no win by turn 10.
- 8,000 games (the mulligan comparison below): 57.4% by turn 10, 39.3% holding a counterspell, average winning turn 8.29.
- **New list (`lists/swaney_new.txt`): no win in 50 games.** It has Ioreth and Marvin but no Derevi or Emiel, so it gets endless mana and no Mount Doom round (above). Its kill is through cards not modelled yet: to ask Pontus.
- **Speed** (eco, 300 games): Sisay classic about 10 s, Gale 8 s, Edgar 9 s. The new list about 190 s (50 games in 31 s): it searches again on every new board, for a kill it can't find. Runs for cEDH decks: 300 to 500 games (Pontus, 2026-12-06).
- Logged runs of 16,000 games failed ("Invalid string length") before the once-per-board fix; use `--no-log` for big runs.

## After C2f (the early turns, 2026-12-06)

Classic list, 500 games, eco (52 s; Gale about 13 s):

| Win by turn | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|
| Before C2f | 6.4 | 27.0 | 50.8 | | 78.6% (after the first fix only; 3.8 / 14.0 / 29.0 / 41.4 / 53.4% at C2e) |
| After C2f, WUBRG held for the end step | 18.0 | 42.2 | 64.2 | 80.2 | 88.8% |
| After C2f, Sisay aggressively (`hold_wubrg` 0) | 36.2 | 62.0 | 81.2 | 89.2 | 93.4% |
| The same, holding 1+ protection | | | 61.4 | | 72.6% |

Fastest win turn 4; interaction held up at the end of turn 4: 49% of the games going on; 1.93 tutors before a win; 65 s for 500 games. Pontus's own goldfish games: always by turn 6 without protection, by turn 7 holding it. Still a gap: C2g (the Deadpool kill) and C2h (the kill turn).

## The cEDH measures (`--diag`, C3, 2026-12-06)

Classic list, 300 games: fastest win turn 5. Win by turn 8 / 10 holding 1+ protection we could cast 18.7 / 43.3%, holding 2+ 7.3 / 23.3%. Interaction held up at the end of turn 2 / 4 / 6: 29 / 58 / 72% of the games still going. Tutors cast before a win: 1.97 on average. Wins without the Mount Doom loop: none. The protection counted here is wider than the second number's counterspells (it adds Deflecting Swat, Veil of Summer, Silence, instant removal), so 43.3% here against 38.4% for the second number.

## Opening hands (2026-12-06)

`--hands -n 8000` (raw sevens, no mulligan; average winning turn, no win counts as 11): 0 lands 9.0% of hands, 10.55; 1 land 26.7%, 10.10; 2 lands 33.5%, 9.64; 3 lands 21.7%, 9.24; 4 lands 7.6%, 9.01; 5 lands 1.3%, 8.92. A mulligan to 6: 9.80; a new free 7: 9.70. So 2 to 5 lands keep, 0 or 1 mulligan (`mulligan.ts`). A pickier first 7 (3 lands, or 2 with fast mana, or 1 with two fast mana) was no better: 57.4 against 58.1% by turn 10 (8,000 games, noise ±1.6), so the rule stays "keep 2 to 5 lands".

Best cards in the opening 7: Relic of Legends (+1.08 turns), Arcane Signet (+0.79), Ragavan, Bloom Tender (+0.66), Selvala, Green Sun's Zenith, Noble Hierarch (+0.60). Worst: Crop Rotation (−0.53), Enlightened Tutor, The Cabbage Merchant (−0.50), Mana Vault (−0.46: used once, see the rules above), the held counterspells and Redirect Lightning (dead in a goldfish game).

## Open

- The new list's kill (Pontus: which line? Deadpool's text swap, Chatterfang and Warren Soultrader, something else), and its speed.
- Mana Vault's {4} untap in the upkeep.
- A fetch land put onto the battlefield by an effect (Crop Rotation) stays uncracked: an engine gap (it may move other decks: ask first).
- Gemstone Caverns' luck counter (it makes colourless only).
- Deadpool's text swap (an engine change: a permanent with another's rules; ask first).
- C3: the cEDH measures as shared `diagMetrics`; C4: the interactive goldfish (answers at a fixed rate).
- Traced games against Pontus's play, when he has logs.
