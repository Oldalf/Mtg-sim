# Combo lines today (ROADMAP step 14.1)

Written 2026-12-22. The combo lines the decks play today, and what they share. This is the starting point for moving lines into the engine; nothing has moved yet. "Planner" says whether the planner's trial turns see the line (an `inRollout` guard means they skip it).

## The lines

| # | Deck | Line | Where | Pieces | Gives | How it is played | Pod answer | Planner | Missing piece / how close |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Etali | Food Chain + Squee | rule `engine/card-rules/etali-and-food-chain.ts` (`hasFoodChainSqueeLoop`); `decks/etali/game.ts` `goForTheLoop`, `declareLoop` | Food Chain, Etali (battlefield or command zone), Squee (battlefield, or castable from hand or graveyard) | endless creature mana: Etali exiles every library | state check, win declared | `winAttempt` (`declaredLoop`) | no guard | `tutorTarget` takes the line with the fewest missing pieces (`missingFoodChainPieces`); `completesTheFoodChainLoop` scores a hand card |
| 2 | Etali | Dualcaster Mage + a hasty clone spell | rule `engine/card-rules/dualcaster-and-clone-spells.ts` (`dualcasterLoop`); `goForTheDualcasterLoop` | Dualcaster, one of Twinflame, Molten Duplication, Heat Shimmer, Electroduplicate, Kindle the Inner Flame; a creature to copy | endless hasty 2/2s (before combat only) | state check and cost, win declared | `winAttempt` | no guard | `missingDualcasterPieces` (same sort as 1) |
| 3 | Etali | Breach + Wheel of Fortune + Jeska's Will | `decks/etali/breach-wheel-loop.ts` | Underworld Breach, Wheel (or Gamble for it), Jeska's Will or Lion's Eye Diamond | digs until line 1 or 2 is assembled, then declares that one | played on a copy first | through 1 or 2 | the copy | `missingBreachWheelPieces` |
| 4 | Kefka, Blue Farm | Breach + Lion's Eye Diamond + Brain Freeze | **engine**: `engine/game/breach-loop.ts`, `oracle-combo-deck.ts` | Breach, Diamond, Brain Freeze; rituals optional; Thassa's Oracle finishes, else it mills the opponents | a win (Oracle, or the opponents milled) | on a copy (`breachLoopThatWins`); offered whenever the pieces exist | `winAttempt`, `podLose` (counter Brain Freeze or Oracle) | sees it (same candidates on copies) | `breachLoopPiecesMissing`, tutor scores, `positionValue` |
| 5 | Kefka, Blue Farm | Thassa's Oracle + a library exiler (or Reanimate, or Mockingbird) | **engine**: `oracle-combo-deck.ts` (`oracleComboCandidates`), `card-rules/library-combo.ts` | Oracle plus Demonic Consultation or Tainted Pact | a win | always, as soon as it can; two-spell lines on a copy | `winAttempt`, `podLose` (library back after a countered exiler) | sees it | `isComboPieceMissing`, held and discard values |
| 6 | Sisay | board search: endless mana, then damage | `decks/sisay/loops.ts` (1,404 lines: `goForTheLoops`, `findRound`, `searchRound`) | not named: rounds of untaps, blinks, Mount Doom, Soultrader, Deathrite (rules in `engine/card-rules/untappers.ts`) | endless mana, damage rounds; also Katilda counters, Bowmasters blinks, the Deadpool draw-out, Soultrader Treasures | search on copies, three rounds played, the rest shortcut | `winAttempt` (`loopWinPieceNames`) | **skipped** (it made games nine times slower) | `soultrader-line.ts` (48 lines): tutor target, setup value in `positionValue`, can the line still be built |
| 7 | Kinnan | Deadeye Navigator + Great Oak Guardian | `decks/kinnan/loops.ts` (`hasWinningLoop`, `makesEndlessMana`) | the two creatures; Biomancer's Familiar optional; haste and trample from Ulvenwald Oddity | endless mana and +2/+2 a round | payment check on a copy, win declared | `winAttempt` | skipped | none |
| 8 | Aesi | loop solver | `decks/aesi/loops.ts` (637 lines: `findLoops`, `solveLoops`) | landfall loops (Retreat to Coralhelm or Elven Raft-Steerer, a land putter and returner), Omniscience draws, Kodama + Meloku, Mindsweeper mill, Uyo copies, a land lock | endless landfall, mana, draws, tokens, mill; wins now or next turn | shortcut by the solver | `winAttempt` | no guard | `uyoTarget`, `findLoopPutter`; no closeness score |
| 9 | Brigid | endless mana + Walking Ballista | `decks/brigid/combo.ts` (`UNTAP_LOOPS`, `endlessManaLoop`, `nextComboStep`); rules `engine/card-rules/brigid-combo.ts` | flipped Brigid plus one untapper (Staff of Domination, Umbral Mantle, Emiel with Bell-Ringer or Hyrax Tower Scout, Seedcradle Witch) and enough other creatures; Walking Ballista found and played | endless G and W, Ballista pings the table; protection cast first | state check (a data table), win played out | `winAttempt` (with protection) | skipped | `completesLoop`, `loopStandsWithOneCreatureFewer` |
| 10 | Azula | ten Spellbook combos | `decks/azula/combos.ts` (`COMBOS`, `findComboWin`, `missingComboPiece`) | Jeska's Will, Mana Geyser, Seething Song, Twinning Staff, Narset's Reversal, Reverberate, Reiterate, Frantic Search, Prismari, Storm-Kiln Artist; finisher Vivi or a `FINISHERS` card | endless mana or casts, then the finisher | first round paid, win declared | `winAttempt` | no guard | `missingComboPiece`: a tutor target for a combo one piece short (the cleanest table of this) |
| 11 | Witherbloom | six lines | `decks/witherbloom/loops.ts` (`winPlan`), `spell-lines.ts`, `pieces.ts` (`LoopLine`, `WinPlan`) | Warren Soultrader with a drain (Sephiroth, Marionette Apprentice); Chatterfang, Corpse Dance, Sprout Swarm, Razaketh, the Broodlord loop, the spell lines | a drain of the whole table | state checks, win declared | `winAttempt` (`winPieceNames`) | skipped | `missingLoopPieces`, `lostLoopPiece` |

Not endless, but close to it: Meren brings back Gray Merchant or D'Ghor each turn (`decks/meren/end-step.ts`); Edgar's Evereth explosion (`decks/edgar/actions.ts`). The other decks (Mike, Sam & Frodo, Teval, Helga, Ardyn, D&D, Thantis) have no combo lines.

## Searches, not lines

- **Gale** (`decks/gale/kills.ts` and `kill-*.ts`): a depth-first search (`engine/game/search.ts`) over a stripped-down state: combo spells, rituals, mill and graveyard recasts until every opponent is dead. The line found is played on a copy (`engine/game/kill-line.ts`) and kept only if it wins.
- **Codie** (`decks/codie/solver.ts`): a solver over mana loops (Mana Geyser, Reiterate, Jeska's Will) into finishers, played through the same kill-line code.
- **Sisay's board search** (line 6) names no combo: it tries rounds of abilities.

## What they share

- **The declared win.** Every deck with a line follows the same pattern: check the board, record the pieces, save the life totals (`podPre`), declare the win, and expose `winAttempt()` and `podWinStopped()` for the pod's answers. Each deck writes its own copy of this.
- **Underworld Breach + Lion's Eye Diamond.** The engine's `breach-loop.ts` (Kefka, Blue Farm) and Etali's `breach-wheel-loop.ts` each carry their own ritual list, Diamond mana and escape helpers.
- **Untap and blink rounds.** Sisay searches them, Brigid has a data table, Kinnan a payment check. The card rules are already shared (`untappers.ts`, `blink.ts`).
- **Sacrifice outlet + a drain.** Warren Soultrader, Chatterfang and Liliana are in both Sisay and Witherbloom, with separate code. Meren and Edgar drain without a loop.
- **Missing piece.** Five decks tell a tutor what a line lacks, each in its own way (Etali's sort by fewest missing, Azula's one-short table, Witherbloom's `missingLoopPieces`, Kefka's and Blue Farm's `isComboPieceMissing`, Brigid's `completesLoop`). Only Sisay (`soultrader-line.ts`) and the Oracle decks score "how close" in `positionValue`.
- **The planner.** Sisay, Kinnan, Brigid and Witherbloom skip their lines in the planner's trial turns; Azula, Aesi and Etali's lines have no guard; the Oracle decks' lines are seen because the copies list the same candidates.
- **Engine pieces that exist:** `kill-line.ts` (`playKillLineOnCopy`), `search.ts`, `pod-answers.ts`, `goldfish-answers.ts`, `spell-copies.ts`, `blink.ts`, `untappers.ts`, `alternative-casts.ts`, `oracle-combo-deck.ts`.

## Simplest to move first

1. **Brigid's untap loops**: already a data table, a state check, one finisher.
2. **Etali's Food Chain + Squee and Dualcaster**: the card rules are in the engine already; the deck only declares the win.
3. **Kinnan's loop**: one payment check.
4. **Azula's combos with `missingComboPiece`**: the "what is missing" table to copy, though each combo's plan is hand-written.
5. **The two Breach loops**: one engine routine for both.
6. **Witherbloom and Sisay** last: they depend on many deck choices (drains, life costs, Silence, Deadpool).

A first shared piece could be the declared win (a line with its piece names, `podPre` and `winAttempt`), used by every deck above, before moving any line.

Done in step 14.2 (2026-12-22): `Game.declareWin` (Etali uses it; its `winAttempt` is the engine's), `saveOpponentsBeforeWin` (all eight decks), and the counter backup, the turn's spell names and the protection lookup in `Game`. Brigid's `UNTAP_LOOPS`, `endlessManaLoop`, `loopPieceNames` and `completesLoop` are in `engine/card-rules/brigid-combo.ts`. Kinnan, Sisay and Witherbloom keep their own `winAttempt`: their pieces are never cleared when a win is stopped, so moving them onto `declareWin` would change results. Brigid's reads the board when the pod answers.

Step 14.3 (2026-12-22): `engine/game/combo-line.ts` (`missingPieces`, `linesByFewestMissing`: fewest missing, then most pieces got, `nextPieceToFind`, `lineSetupValue`). Sisay's Soultrader line, Witherbloom's `missingLoopPieces` and Brigid's untap loops and `piecesWanted` use it. Brigid's tutors now also want Seedcradle Witch (in the untap table since `c6da9d9`, never in the old wanted list): goldfish 3,000 T6 41.8% -> 61.2%, T10 66.5% -> 83.4% (43.4% at T6 without her: the rest is noise); pod (sisay witherbloom brigid etali, 1,000) Brigid 29.2% -> 41.1%. Witherbloom within noise (T10 58.7% -> 57.7%).

Finished 2026-12-22 (the rest of the list above, results IDENTICAL):
- Kinnan: the Deadeye Navigator and Great Oak Guardian check (`blinkCost`, `blinkLoopMakesEndlessMana`) is in `engine/card-rules/deadeye-and-great-oak.ts`; the deck keeps the haste and trample and the declared win.
- The two Breach loops share the engine's steps in `engine/game/breach-loop.ts`: `castRitualFromHand` (each loop names its rituals), `castFromHandOrEscape`, `sacrificeDiamondForMana` (Etali picks the Diamond's colour around it).
- Left as they are: Etali's and Azula's missing-piece checks. Each line has its own rule for what counts as got (Etali: Wheel in the graveyard, Dualcaster only in hand; Azula: the command zone, only a combo one piece short), so `combo-line.ts` would need options no other deck uses.
- Step 14.4 (Sisay's board search) waits until another deck needs a search instead of named lines.
