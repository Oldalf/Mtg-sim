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
npm run pod -- gale meren samfrodo aesi mike -n 1000 # a pod: the decks play against each other (3 to 6 decks; see POD_PLAN.md)
npm run pod -- meren helga edgar teval -n 16000 --rank  # also ranks the first deck's cards by its pod win rate when seen by turn 4 (--rank-save file, then --rank-merge file1 file2)
npm run app -- --test                                # the app's server tests (API calls on a free port; no run is left in session-logs/)
npm test --prefix app/web -- --watch=false           # the page's tests (Angular, Vitest)
npm run check                                        # type-check the code
npm run verify                                       # every check a change must pass (must end with VERIFY OK; -- --eco or --super-eco for power-save)
npm run verify -- --quick                            # while editing: regress on seeds 1-100, no pod run (the plain verify before a commit)
```

`npm run sim` bundles the code with esbuild (a few milliseconds) and runs it. Games run in parallel on all cores but one (`-w N` to change).

**Power-save mode (`--eco`, or `npm run eco -- <deck> ...`):** for long runs while you do something else. It lowers the process priority, uses a quarter of the cores and makes each worker rest between chunks, so it is busy about 70% of the time (`--duty N` changes that, `-w N` the worker count). Results are identical, only slower: on a 16-core machine a run takes about 3 times as long and keeps about 3 of 16 cores busy on average (instead of nearly all), and it prints the average at the end. Lists and logs are looked up as given, then inside the deck's folder.

**Super eco (`--super-eco` on `sim`, `pod` and `verify`):** one worker instead of a quarter of the cores (and `verify` runs one check at a time), with the same results. On a 16-core machine about a third of eco's load and 2 to 4 times as long. For a grid fee that follows the hour with the highest use: it spreads the work out.

**Testing a change:** copy `decks/gale/decklist.txt` to `decks/gale/lists/test.txt`, edit it, then run `npm run sim -- gale decklist.txt lists/test.txt -n 3000`. A card that is not in `data/cards.json` yet is added from the downloaded Scryfall data automatically (no network; if the card is from a newer set, run `npm run cards -- update` first). New cards are played generically (by type and mana cost) until rules are added: card facts that hold in any deck go in `engine/cards/cards.ts` / `engine/game/game-core.ts`, deck-specific behaviour in the deck's folder. The full steps (what to ask first, games to run, the table and the verdict) are in the `/test-swap` skill, `.claude/skills/test-swap/SKILL.md`.

## Layout

| Folder / file | What it is |
|---|---|
| `engine/` | The shared engine: card data (`cards.ts`), card facts that hold in any deck (`card-facts.ts`, `land-text.ts` reads unknown lands from their text), the rules of one game (`game-core.ts`: zones, mana, lands, casting, draw/scry/tutor effects, turn loop, mulligans, turn planner; its header lists the hooks a deck fills in), the pod parts of a game (`game.ts`, with `pod-attacks.ts` for attacks and blocks and `pod-answers.ts` for removal and counterspells), casting (`casting.ts`), shared types (`game-types.ts`), the pod (`pod.ts` plays the rounds, with `pod-table.ts`, `pod-combat.ts`, `pod-blocking.ts`, `pod-interaction.ts`, `pod-win-answers.ts`, `pod-card-effects.ts`, `pod-arena.ts`, `pod-report.ts`), the kill-search driver (`search.ts`), the runner (`runner.ts`: worker threads and games), the tables it prints (`report.ts`), card ranking and cut tests (`ranking.ts`), the Archidekt log analyzer (`analyze.ts`: `analyzeRealLog` builds a report and `printAnalyzeReport` prints it; the app runs it in one worker, `analyze-worker.ts`; with the board rebuilt from a log in `log-board.ts`), the Scryfall bulk data reader (`scryfall.ts`), the game logs (`game-log.ts` and the `game-log-*.ts` files: events, card moves, text, files, tags), the refactor safety net (`regress.ts`) and seeded random numbers (`rng.ts`). |
| `decks/<name>/` | One deck: its AI (a `Game` subclass in `game.ts`), its card rules, settings (`config.ts`), `index.ts`, `decklist.txt`, test lists (`lists/`), real-game logs (`logs/`), tests (`tests/`). Gale also has a kill search (`kills.ts`) and card roles (`roles.ts`). |
| `data/cards.json` | Oracle data for every card the lists use (no rulings: they stay in the bulk file, `rulingsFor` in `scryfall.ts` reads them), shared by all decks. The only card file the simulator reads. In git. |
| `data/token-art.json` | Every token in Scryfall's bulk data (name, colours, keywords, power / toughness, Scryfall id), one per line, so the app finds art for a token without the bulk file (`engine/cards/token-art.ts`, `pickTokenArt`). Written by `npm run cards -- update` / `refresh`. In git. |
| `data/scryfall/` | Scryfall's bulk files (gzipped, never unzipped) and `bulk-info.json` (download date and latest set: when it is time to run `npm run cards -- update` again), and `images/` (card images for the app, fetched the first time a card is shown, or all at once with `npm run cards -- images`; a card without an image shows as a text card). Not in git. Filled by `npm run cards -- update`. |
| `sim.ts`, `cli/` | The command line: `sim.ts` picks the command (and holds the code each worker thread runs), `cli/` has the options (`args.ts`), the deck report (`deck-command.ts`), the pod (`pod-command.ts`), the log viewer (`logs-command.ts`, `log-session.ts`), card data (`cards-command.ts`) and power-save mode (`eco.ts`). `decks/index.ts` lists the decks. |
| `app/` | The app (roadmap step 4): `server/` (Node's own `http` server on 127.0.0.1, the `app` command and its routes), `web/` (the page: an Angular project with its own `package.json` and `CLAUDE.md`, built into `dist/web/`), `api-types.ts` (the shapes both sides share). The app's pages: Decks, Simulate, Pod, Games (the runs of the session and each deck's real logs, each with an Analyze page that runs `--analyze` in a worker) and the game viewer. The deck page edits a list as text and picks the print of a card (`1x Sol Ring (c21) 263` in the list file; one print per card for the whole deck). |
| `shared/` | Plain code both the engine and the page import (the log's types, its board, the rules for reading its lines). No Node code, nothing from `engine/`. A change here counts as an engine change. |
| `proxies/` | Makes proxy cards to print from your own pictures (see [Proxy cards](#proxy-cards)). Uses nothing from the simulator. |
| `regress_baseline/` | Saved results for `--regress check`. |
| `session-logs/` | The log of every game of the last `sim` or `pod` command, one folder per run (`engine/game-log/game-log-files.ts` describes it). Cleared when the next command starts a run; the app clears it once when it starts and keeps every run of its session. Not in git. Read it with `npm run logs`. |
| `ENGINE.md` | Engine notes: rules for changing it, what it provides, history, ideas. |
| `PLAN.md` | What is left to do across decks. Each deck has its own `PLAN.md`; the direction and the big steps are in `ROADMAP.md`. |

Current decks:
- `gale`: Gale, Waterdeep Prodigy + Scion of Halaster, Dimir spellslinger combo. See [decks/gale/README.md](decks/gale/README.md) and its `PLAN.md`.
- `meren`: Meren of Clan Nel Toth, Golgari reanimator (bracket 2–3). Wins with 2 opponents dead or 100 damage in total; combat uses goldfish blocking and crackback rules (`decks/meren/PLAN.md`). Run `npm run sim -- meren`.

- `samfrodo`: Sam & Frodo, Abzan tokens / aristocrats (bracket 2–3). Wins with all three opponents drained from 40; only Frodo and Gollum attack, unless an all-in attack kills the table. Run `npm run sim -- samfrodo` (rules and results: `decks/samfrodo/PLAN.md`).
- `aesi`: Aesi, Tyrant of Gyre Strait, Simic "reverse landfall" (bracket 3). Extra land drops, lands returned and replayed, and loops shortcut by a solver (mill, endless flyers, Uyo copies). Run `npm run sim -- aesi` (rules and results: `decks/aesi/PLAN.md`).

- `mike`: Vnwxt, Verbose Host, mono-blue card draw (bracket 2–3). Three wins: mill yourself out with Laboratory Maniac / Jace, Twenty-Toed Toad with 20 cards in hand, or drain/attack all three opponents (Psychosis Crawler, Krakens, Hand of Vecna). Every draw is modelled (Vnwxt at max speed and Teferi double it). Run `npm run sim -- mike` (rules and results: `decks/mike/PLAN.md`).

- `codie`: Codie, Vociferous Codex, five-colour spells combo (bracket 4, someone else's deck). Wins with an X spell (Exsanguinate, Crackle with Power, Torment of Hailfire), copied by Reiterate. A solver finds the kill line each turn and recognises Reiterate loops (Jeska's Will, Mana Geyser, Brass's Bounty), treating the mana they make as bottomless. Run `npm run sim -- codie` (rules and results: `decks/codie/PLAN.md`).
- `edgar`: Edgar Markov, Mardu Vampire tribal / aristocrats (bracket 2–3, William's deck). Wins with all three opponents dead from 40: Vampire tokens from Edgar's eminence and a board of lords (anthems, counters), drains on every death (Blood Artist, Cruel Celebrant, Bloodwitch, Voidborn, Marionette Apprentice) and Evereth's explosion. Run `npm run sim -- edgar` (rules and results: `decks/edgar/PLAN.md`).
- `helga`: Helga, Skittish Seer, Bant ramp into Eldrazi and big creatures (bracket 2–3, Friend 2's deck, pod-only). Helga taps for her power toward big creature spells and grows with each one. Run `npm run pod -- helga ...` (rules: `decks/helga/PLAN.md`).
- `ardyn`: Ardyn, the Usurper, mono-black Demons (bracket 3, Friend 3's deck, pod-only). Swamp mana doublers, Roaming Throne, drains (Gray Merchant, Archfiend of Despair, Bloodletter, Exquisite Blood) and Starscourge's 5/5 Demon copies. Run `npm run pod -- ardyn ...` (rules: `decks/ardyn/PLAN.md`).
- `teval`: Teval, the Balanced Scale, Sultai self-mill and graveyard value (strong bracket 3, Friend 4's deck, pod-only). Cards leaving the graveyard make Zombies (Teval, Tormod, Teval's Judgment, doubled by Doubling Season and Parallel Lives); lands come back for landfall. Run `npm run pod -- teval ...` (rules: `decks/teval/PLAN.md`).
- `kefka`: Kefka, Court Mage, UBR cEDH combo (bracket 5, a friend's deck, pod-only). Kefka's discards draw cards; Demonic Consultation or Tainted Pact exiles the library and Thassa's Oracle wins. Run `npm run pod -- kefka ...` (rules: `decks/kefka/PLAN.md`).
- `thantis`: Thantis, the Warweaver, Jund forced combat (bracket 2-3, Friend 2's deck, pod-only). Every creature must attack each combat; Thantis, Taurean Mauler and Ruric Thar grow or punish, and Syr Konrad, Sangromancer and the reanimation (Avacyn, Meren) profit from the deaths. Run `npm run pod -- thantis ...` (rules: `decks/thantis/PLAN.md`).
- `dnd`: Hama Pashar, Ruin Seeker, Azorius blink and dungeons (bracket 2-3, William's deck, pod-only). Blinks its enter and leave triggers to venture into the dungeon again and again (Lost Mine of Phandelver, the Undercity through the initiative), and wins by combat. Run `npm run pod -- dnd ...` (rules: `decks/dnd/PLAN.md`).
- `sisay`: Sisay, Weatherlight Captain, five-colour legends combo (cEDH, Pontus's own; three lists, `lists/pontus_mixed.txt` (Pontus's mix, the default and the one he sleeved up), `decklist.txt` (the Swaney classic) and `lists/swaney_new.txt`, Swaney's newest). Sisay fetches legends at the end of the opponents' turns until two untappers make endless mana, then Mount Doom is untapped again and again. Second number: the win while holding a counterspell we could cast. Run `npm run sim -- sisay` (rules and results: `decks/sisay/PLAN.md`).
- `etali`: Etali, Primal Conqueror, red-green fast mana and Food Chain + Squee (cEDH, bracket 5, a friend's deck, pod-only). Etali comes down early on fast mana and rituals and each free cast finds more; the win is Food Chain and Squee with Etali castable (endless creature mana, Etali again and again). The opponents' exiled cards are a small table, not their real cards. Run `npm run pod -- etali ...` (rules: `decks/etali/PLAN.md`).
- `brigid`: Brigid, Clachan's Heart, Selesnya creature combo (cEDH, a friend's deck, pod-only). Brigid flips and taps for one mana per other creature; Staff of Domination, Umbral Mantle, or Emiel blinking Village Bell-Ringer / Hyrax Tower Scout untap her for endless mana, then Walking Ballista pings everyone out. Run `npm run pod -- brigid ...` (rules and first numbers: `decks/brigid/PLAN.md`).
- `kinnan`: Kinnan, Bonder Prodigy, Simic dorks and a creature combo (cEDH, a friend's deck, pod-only). Kinnan makes every nonland mana source add one mana, flips the top five for a non-Human creature, and Deadeye Navigator + Great Oak Guardian blink for endless mana, then Ulvenwald Behemoth gives the team haste and trample. Run `npm run pod -- kinnan ...` or `npm run sim -- kinnan` (rules and results: `decks/kinnan/PLAN.md`).
- `witherbloom`: Witherbloom, the Balancer, Golgari midrange (cEDH, bracket 5, Pontus's own deck). Affinity makes the tutors and rituals cheap; wins with Warren Soultrader and a drain (Sephiroth or Marionette Apprentice) over Chatterfang squirrels, Corpse Dance with buyback or Sprout Swarm. Run `npm run sim -- witherbloom` (rules and results: `decks/witherbloom/PLAN.md`).
- `gale-haunted-undying`, `gale-haunted-reanimator`, `gale-doomsday-mill`, `gale-oracle-algorithm`, `gale-floodcaller-mill`: Gale, Waterdeep Prodigy with Haunted One or Scion of Halaster, five Dimir Thassa's Oracle builds (the last one also mills the table with Valley Floodcaller, Banishing Knack and Brain Freeze) (cEDH, Pontus's own, pod-only). A shared line search finds the winning turn: Gale casts the same tutor twice, and Spellseeker comes back with undying. Run `npm run pod -- gale-haunted-undying ...` (rules: `decks/cedh-gale/<build>/PLAN.md`).

The phases (Meren, Sam & Frodo, Simic landfall, Mike, then Codie) and what each needed: in git (`ROADMAP.md` at commit `547a586`).

## Proxy cards

`proxies/` turns a folder of pictures into full-art proxy cards and an A4 PDF, for private play. It is separate from the simulator.

```
npm run proxies -- frieren                           # makes a card of every picture in proxies/sets/frieren/art, to look at in output/cards
npm run proxies:pdf -- frieren                       # puts exactly the cards in output/cards on A4 sheets with cut marks: output/print.pdf
npm run proxies -- --test                            # the tests
```

1. **Pictures:** save them in `proxies/sets/<theme>/art/` (portrait, 3:4; png, jpg or webp), named after the card: spaces become `_`, and marks such as `,` and `'` are left out (`thassas_oracle.png`). The two sides of a two-sided card end with `_1` and `_2`.
2. **Your own text (optional):** `proxies/sets/<theme>/overrides.json` changes the name, flavor text and other parts of a card. With a new name, the real one stays in small print below it.
   ```json
   { "Gale, Waterdeep Prodigy": { "name": "Frieren, Beyond the Journey", "flavorText": "..." } }
   ```
3. **Print:** at 100% ("Actual size"). A card is 63 x 88 mm between its cut marks.

A new theme is a new folder in `proxies/sets/` with an `art/` folder in it. The rest of the card comes from Scryfall and is fetched once. It needs Chrome or Edge. Pictures and finished cards are not in git. All override fields and the design: [proxies/PLAN.md](proxies/PLAN.md).

## Adding a deck

The full steps (what to ask first, which deck to copy, the order of work, when it is done) are in the `/add-deck` skill, `.claude/skills/add-deck/SKILL.md`. In short: make `decks/<name>/` with an `index.ts` that exports `deck = { name, dir, defaultList, config, Game }`, where `Game` extends the engine's `Game` class. Register it in `DECKS` in `decks/index.ts`; its tests and regress lists go on its own `deck` object (`tests`, `regress`). The subclass fills in the hooks listed in the header of `engine/game/game-core.ts`: what the AI wants to do (`candidates`, `cardValue`, `positionValue`, `tutorTarget`), how it wins (`buildKillSearchState`, `killSearch`, `killReachable`, or `combat`), and the effects of cards only it uses (`resolveOther`, `castTriggers`, `onToGraveyard`; card rules belong in `engine/card-rules/`). Gale is the worked example.

The engine handles all five colours, creatures (power / toughness, counters, tokens), enter and death triggers, sacrifice, devotion, life totals and a goldfish combat model (`creatureCombat`: flyers connect, half the ground attackers are blocked, crackback unless blockers stay home or a fog creature is used).

## Output

- **Win possible (any):** the first turn on which the AI finds a line that kills all 3 opponents (life, decking or poison).
- **Win with counter backup:** the same, but you also have a counterspell in hand and the mana to cast it after the combo.
- In a comparison, differences smaller than the printed noise level (about ±2.6 points at 3,000 games) are likely luck.
- **`--rank`** compares the games where a card was seen by turn 4 with the games where it was not, so with the cards drawn instead of it, not with a land. A card worth about a land ranks below 0 (lands rank above 0 in most decks). It cannot see what goldfish games lack (removal, blockers, answers: Edgar's Altars are worth a Swamp in a goldfish game, `--cut`), nor a card that wins only with others after turn 4 (Gale's Bubbling Muck, cast only in kill lines, ranks near 0). Check a low card with `--cut` (against a land) before cutting it.

## Assumptions

Opponents never interact, attack or block. "Decked" opponents count as beaten, since they lose on their next draw. Mulligans: one free mulligan, then London mulligan. Each deck has a mulligan rule (`decks/<name>/mulligan.ts`, plain data: land ranges, needed colours and card tags); `--set smart_mulligan=0` plays the old "keep 2–5 lands" instead.

The AI is a heuristic player, not a perfect one. Absolute numbers are a rough guide; comparisons between lists are more reliable.
