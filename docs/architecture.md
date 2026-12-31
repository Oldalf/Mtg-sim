# How it fits together

## The parts

```
sim.ts, cli/          app/server  <- HTTP ->  app/web (the page)
     \                   /                       |
      \                 /                        |
       engine/run   (many games, worker threads) |
          |      \                               |
          |       engine/pod   (decks against each other)
          |      /                               |
   decks/<name>/   (what to do)                  |
          |                                      |
   engine/game  <->  engine/card-rules           |
          |                                      |
   engine/cards, engine/util                  shared/
```

- **`engine/game`** plays one game for one player. **`engine/card-rules`** says what each card does.
- **`decks/<name>`** is a subclass of the game. It fills in hooks: what may I do now, what is it worth, have I won.
- **`engine/run`** plays thousands of games on seeds 1 to n. **`engine/pod`** seats 3 to 6 games at one table.
- **`shared/`** has plain types and code that also run in the browser. The page never imports from `engine/`.

`decks/index.ts` is the only list of decks. The engine never imports it: `sim.ts` hands it over.

## One goldfish game, from command to result

`npm run sim -- helga -n 100`

1. `sim.ts` `main` picks the command and calls `runDeckCommand` (`cli/deck-command.ts`).
2. `simulate` (`engine/run/runner.ts`) splits the seeds into jobs. `runJobsInWorkers` (`worker-pool.ts`) hands them to worker threads.
3. Each worker is `sim.ts` again (see its last lines). `runJob` makes `new deck.Game(...)` per seed and calls `play()`.
4. `GameCore.play` does the mulligan (`setup`) and then `takeTurn` until the game is won or `max_turn` is reached.
5. `playTurn` (`engine/game/turn.ts`) is one turn: untap, upkeep, draw, land, main phase, combat, second main phase, end step.
6. In a main phase, `developTurn` (`planner.ts`) repeats this until nothing is worth doing:
   - `checkKill`: can we win now?
   - `candidates()`: **the deck** lists everything it may do, each with a score, a cost and an action.
   - The planner drops what we can't pay for, tries the best few on copies of the game, and plays the one whose `positionValue()` is highest.
7. The action casts a card. `resolve` or `enter` looks up the card's rules and runs its hooks (`engine/card-rules/card-rules.ts`). Where the card says "choose", the rule asks the game, and the deck may override the answer.
8. `report.ts` prints the table of win turns.

## One pod game

`npm run pod -- helga meren aesi mike`

`runPodCommand` → `simulatePod` → `runPodJob` → `playRounds` (`engine/pod/pod.ts`). Every player keeps its own `Game`. `PodTable` holds what they share: life, who is alive, whose turn it is. A game reaches the others only through `game.arena`, built by `buildArena`. In a goldfish game there is no arena, and the opponents are only numbers. More in [engine/pod/README.md](../engine/pod/README.md).

## The class a deck extends

| Class | File | Adds | Used by |
|---|---|---|---|
| `GameCore` | `engine/game/game-core.ts` | The rules and state of one player's game | |
| `Game` | `game.ts` | The pod side: attacks, blocks, answers | Gale, Aesi, Codie |
| `GameWithoutKillSearch` | `game.ts` | No kill search to write | Mike |
| `CreatureDeckGame` | `creature-deck.ts` | Combat win, card values, planner score | Most decks |
| `OracleComboDeckGame` | `oracle-combo-deck.ts` | The Thassa's Oracle combo | cEDH Gale |
| `WinLineDeckGame` | `win-line-deck.ts` | A search for this turn's winning line | Blue Farm, Kefka |

Each class extends the one above it.

## Words used in the code

| Word | Meaning |
|---|---|
| goldfish | A game against opponents who do nothing |
| pod | Several decks playing each other |
| arena | How one game reaches the others in a pod |
| candidate | One thing the AI may do now, with a score |
| develop | Play things out in a main phase, until nothing is worth doing |
| planner, rollout | Trying plays on copies of the game before choosing one |
| kill line | The moves that win this turn, found by a deck's search |
| kill miss | A line the search found that the real game could not play. Always a bug |
| win attempt | A win declared in a pod, which the others may answer |
| regress, IDENTICAL | The check that a refactor changed no result |
| seed | The number that decides every shuffle of a game |

## Good to know

- `engine/game` and `engine/card-rules` import each other. The rules need the game to act on, and the game needs the rules to run. It works because nothing is used while the files load. Keep it that way: no code at the top level of a file that calls into the other folder.
- A deck's state is set in field initializers. They run after the base constructor.
- The planner copies the game. `clone()` copies arrays but shares a `Set`, `Map` or object, so a deck with those overrides `clone()`.
