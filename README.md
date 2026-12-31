# Commander goldfish simulator

Simulates thousands of games of a Commander deck against 3 opponents who do nothing ("goldfish") and reports on which turn you can win. It's built for comparing decklists: every list is played by the same AI on the same random seeds.

Written in TypeScript and run with Node.js (it was ported from Python in November 2026).

## Setup

Install [Node.js](https://nodejs.org) 26 (the version is in `.nvmrc`, so `fnm use` / `nvm use` picks it; the app's page needs at least 22.22.3), then once in this folder:

```
npm install
npm install --prefix app/web                         # the app's page (Angular)
```

## Commands

```
npm run app                                          # the app: builds the simulator and the page, starts the server
                                                     #   (http://127.0.0.1:4173) and opens the page (-- --port N for another port);
                                                     #   it runs every command below but --trace (the game viewer shows every game) and --test
npm run app:dev                                      # for working on the page: the server plus `ng serve`, which reloads the page on every change
npm run sim -- gale                                  # kill-turn table for decks/gale/decklist.txt (5000 games)
npm run sim -- gale -n 20000                         # more games = less noise
npm run sim -- gale decklist.txt lists/proposed.txt   # compare lists on the same seeds (first = base)
npm run sim -- gale --set planner=0                  # same list, default AI vs a changed setting
npm run sim -- gale --turns 10                       # look further than turn 8
npm run sim -- gale --trace 3                        # play-by-play of 3 games, to check the AI's lines (--moves adds the card moves)
npm run logs                                         # the games of the last sim / pod command: its runs and their tagged games
npm run logs -- 1 --seed 412                         # one game of run 1 as text (--moves: card moves, --highlights: only the key lines,
                                                     #   --board: the board at the end of each turn, --archidekt: as an Archidekt log,
                                                     #   --replay: play the game again instead of reading the stored log)
npm run logs -- decks/meren/logs/game1_t9_gray_merchant.txt --board   # a real Archidekt log, shown the same way
npm run logs -- 1 --tag fastest                      # every game of run 1 with that tag
npm run sim -- gale --no-log                         # don't write the games to session-logs/
npm run sim -- gale --rank                           # rank cards by how much seeing them by turn 4 helps
npm run sim -- gale --cut "Card A" "Card B"          # cut each card for an Island (--replace Swamp) and compare
npm run sim -- gale --analyze logs/game6.txt -d lists/proposed.txt   # check a real game for missed kills
npm run sim -- aesi decklist.txt lists/proposed.txt --diag   # a deck's own consistency measures per list (Aesi, Meren: slow starts, when the commander comes down; Gale: what a slow game is missing; Sisay: the cEDH measures)
npm run sim -- gale --eco                            # power-save mode: for long runs in the background while you play (see below)
npm run sim -- aesi --hands -n 8000                  # how opening hands do, by land count and contents (for mulligan advice)
npm run cards                                       # when the Scryfall data was downloaded, and its latest set
npm run cards -- update                             # download Scryfall's bulk data (only when new sets are out)
npm run cards -- refresh                            # update the cards in data/cards.json from it (update and refresh also write data/token-art.json)
npm run cards -- images                             # download the card images that are missing (data/scryfall/images/, for the app)
npm run sim -- gale --test                           # the deck's kill-finder tests (must print ALL OK)
npm run sim -- gale --regress check                  # after a refactor: results must be IDENTICAL
npm run pod -- gale meren samfrodo aesi mike -n 1000 # a pod: the decks play against each other (3 to 6 decks; see engine/pod/PLAN.md)
npm run pod -- meren helga edgar teval -n 16000 --rank  # also ranks the first deck's cards by its pod win rate when seen by turn 4 (--rank-save file, then --rank-merge file1 file2)
npm run app -- --test                                # the app's server tests (API calls on a free port; no run is left in session-logs/)
npm test --prefix app/web -- --watch=false           # the page's tests (Angular, Vitest)
npm run check                                        # type-check the code
npm run verify                                       # every check a change must pass (must end with VERIFY OK; -- --eco or --super-eco for power-save)
npm run verify -- --quick                            # while editing: regress on seeds 1-100, no pod run (the plain verify before a commit)
```

`npm run sim` bundles the code with esbuild (a few milliseconds) and runs it. Games run in parallel on all cores but one (`-w N` to change).

**Power-save mode (`--eco`, or `npm run eco -- <deck> ...`):** for long runs while you do something else. It lowers the process priority, uses a quarter of the cores and makes each worker rest between chunks, so it is busy about 70% of the time (`--duty N` changes that, `-w N` the worker count). Results are identical, only slower: on a 16-core machine a run takes about 3 times as long and keeps about 3 of 16 cores busy on average (instead of nearly all), and it prints the average at the end. Lists and logs are looked up as given, then inside the deck's folder.

**Super eco (`--super-eco` on `sim`, `pod` and `verify`):** one worker instead of a quarter of the cores (and `verify` runs one check at a time), with the same results. On a 16-core machine about a third of eco's load and 2 to 4 times as long. For a grid fee that follows the hour with the highest use: it spreads the work out. The app has the same three choices (Regular, Eco, Super eco) where a run starts.

**Testing a change:** copy `decks/gale/decklist.txt` to `decks/gale/lists/test.txt`, edit it, then run `npm run sim -- gale decklist.txt lists/test.txt -n 3000`. A card that is not in `data/cards.json` yet is added from the downloaded Scryfall data automatically (no network; if the card is from a newer set, run `npm run cards -- update` first). New cards are played generically (by type and mana cost) until rules are added: card facts that hold in any deck go in `engine/`, deck-specific behaviour in the deck's folder. The full steps (what to ask first, games to run, the table and the verdict) are in [docs/guides/test-swap.md](docs/guides/test-swap.md).

## Finding your way

- **New here?** [CONTRIBUTING.md](CONTRIBUTING.md): setup, a reading order, how to make a change.
- [docs/architecture.md](docs/architecture.md): the parts, and one game from command to result.
- [decks/README.md](decks/README.md): every deck, and what is in a deck folder.
- [AGENTS.md](AGENTS.md): the coding rules, and a map of every folder. Any coding agent should read it.
- [PLAN.md](PLAN.md) and [ROADMAP.md](ROADMAP.md): what is left to do, and where it is going.

Proxy cards to print are a separate tool: [proxies/README.md](proxies/README.md).

## Output

- **Win possible (any):** the first turn on which the AI finds a line that kills all 3 opponents (life, decking or poison).
- **Win with counter backup:** the same, but you also have a counterspell in hand and the mana to cast it after the combo.
- In a comparison, differences smaller than the printed noise level (about ±2.6 points at 3,000 games) are likely luck.
- **`--rank`** compares the games where a card was seen by turn 4 with the games where it was not, so with the cards drawn instead of it, not with a land. A card worth about a land ranks below 0 (lands rank above 0 in most decks). It cannot see what goldfish games lack (removal, blockers, answers: Edgar's Altars are worth a Swamp in a goldfish game, `--cut`), nor a card that wins only with others after turn 4 (Gale's Bubbling Muck, cast only in kill lines, ranks near 0). Check a low card with `--cut` (against a land) before cutting it.

## Assumptions

Opponents never interact, attack or block. "Decked" opponents count as beaten, since they lose on their next draw. Mulligans: one free mulligan, then London mulligan. Each deck has a mulligan rule (`decks/<name>/mulligan.ts`, plain data: land ranges, needed colours and card tags); `--set smart_mulligan=0` plays the old "keep 2–5 lands" instead.

The AI is a heuristic player, not a perfect one. Absolute numbers are a rough guide; comparisons between lists are more reliable.
