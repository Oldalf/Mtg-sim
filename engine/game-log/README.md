# Game logs

Records a game as events and card moves, writes it to `session-logs/`, and reads logs back (ours and Archidekt's). The types are in `shared/`, since the page reads the same logs.

## Notes

- **Game logs** (`engine/game-log/game-log.ts` and the `game-log-*.ts` files; the plan they were built from is `PLAN.md` at commit `df7eca7`): with `verbose` on, a game logs events (`GameEvent`: a readable line, its kind, the cards in it, every player's life, the counters on the players, and the card moves in Archidekt's simple format).
- Counters on a player (not a permanent) are `energyCounters` and `experienceCounters` on the `Game` (change them with `gainEnergy`, `payEnergy`, `gainExperience`) and the opponents' `poison`; an event carries them as `playerCounters`, only the ones above 0, and leaves the field out when all are 0 (`setPlayerCounters`), so logs without counters stay as they were.
- `isEnergybendingActive` is the Energybending spell, not energy.
- `say(...)` logs a note, `sayEvent(kind, ...)` a line of a known kind, `sayHighlight(...)` a line worth jumping to.
- In a log line name an opponent with `opponentName(slot)` and print the opponents' life with `describeOpponentLife()`: a pod then shows deck names.
- Change a zone only through `takeCard`, `putCard`, `moveCard`, `takeTopCardsOfLibrary`, `putCardsOnTopOfLibrary`, `putOntoBattlefield` and `takeFromBattlefield`, with `takeCardIfThere`, `takeCardAt`, `takeAllCards`, `putCards` and `takeFromBattlefieldIfThere` for the less common cases (or `draw`, `discard`, `toGraveyard`, `enter`, `dies`): they record the move for the log at that moment.
- In a pod, `giveControlTo` moves a permanent to another player's battlefield (Volatile Stormdrake); it keeps its owner (`Permanent.owner`), and `putCard` sends it to its owner's zone when it leaves the battlefield.
- The log writes it as `opponentsCards`, Archidekt's zone for another player's cards.
- A card in hand that turns to its other face (`castBackFace`) is logged with `noteCardTurned`.
- A change made by hand (`this.hand.push(card)`) is still found by comparing the table between log lines (`game-log/game-log-moves.ts`, which also gives tapped and counters), but `--test` lists it and fails; `logCardMovesSoFar()` between the actions of a turn keeps them under the right line.
- A goldfish game and a pod game share the format (`GameLog`).
- `sim` and `pod` runs write every game to `session-logs/` (`game-log/game-log-files.ts`, gzipped JSON lines, about 2 KB per goldfish game and 8 KB per pod game), tag the games worth reading (`game-log/game-log-tags.ts`) and save those as text; `npm run logs` reads them.
- The board at any point is rebuilt from the moves (`boardAt` in `shared/game-log-board.ts`); a real Archidekt log loads into the same format (`game-log/game-log-archidekt.ts`); a game of a run can be played again from its `run.json` (`game-log/game-log-replay.ts`).
- The log must only read the game: `--test` plays 50 seeds with the log on and off and compares; it also checks that a game played again gives the same log and that the rebuilt board equals the game's real zones at every turn end.
