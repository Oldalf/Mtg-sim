# AGENTS.md

Instructions for every coding agent, whichever one you use. They hold for people too. New here? Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## What this is

A goldfish simulator for Commander decks, written in TypeScript and run on Node.js. It plays thousands of seeded games of a deck against opponents who do nothing and reports on which turn it wins, so decklists can be compared fairly. Pod mode lets the decks play each other.

| Part | What it is | Read |
|---|---|---|
| `engine/` | The rules of the game, what every card does, running many games | [engine/README.md](engine/README.md) |
| `decks/` | One folder per deck: its decisions, its win, its lists | [decks/README.md](decks/README.md) |
| `sim.ts`, `cli/` | The command line | [cli/README.md](cli/README.md) |
| `app/` | The local web app: a Node server and an Angular page | [app/README.md](app/README.md) |
| `shared/` | Types and code both the engine and the page use | [shared/README.md](shared/README.md) |
| `data/` | Card data from Scryfall | [data/README.md](data/README.md) |
| `scripts/` | `verify` and other development scripts | [scripts/README.md](scripts/README.md) |
| `proxies/` | Prints proxy cards. Separate from the simulator | [proxies/README.md](proxies/README.md) |

How they fit together: [docs/architecture.md](docs/architecture.md). What is left to do: [PLAN.md](PLAN.md), and each deck's own `PLAN.md`. Where the project is going: [ROADMAP.md](ROADMAP.md). Weak spots in the code: [docs/code-smells.md](docs/code-smells.md).

Step-by-step guides: [add a card rule](docs/guides/add-card-rule.md), [add a deck](docs/guides/add-deck.md), [test a card swap](docs/guides/test-swap.md).

## Commands

- `npm run sim -- <deck> ...`: play a deck (all options in [README.md](README.md)).
- `npm run verify -- --quick`: the edit-test loop. `npm run verify`: before a commit. It must end with VERIFY OK. Details in [scripts/README.md](scripts/README.md).
- `npm run check`: type-check. `npm run format`: format the code. Run it before finishing.
- `npm run sim -- <deck> --test`: a deck's tests. `npm run pod -- --test`: the engine's tests and the pod tests.
- `npm run sim -- <deck> --regress check`: after a refactor, results must be IDENTICAL.

Add `--eco` to any simulation or verify to keep the machine usable (slower, same results).

## Code

Readability comes first. Write code a newcomer can read from top to bottom (KISS).

- **Rule 0: names carry the meaning.** Every variable, parameter, function and type says what it is or does (`manaAvailable`, `chooseLandToPlay`). No one- or two-letter names except a loop index `i` and coordinates `x` / `y`. No abbreviations and no card nicknames (`krang`). Functions start with a verb, booleans read like questions (`isTapped`). The same thing has the same name everywhere. If a name needs a comment, rename it.
- **Small functions with one job.** Over about 80 lines, split into named steps. A file over about 800 lines needs a good reason, or split it by topic.
- **New logic does not go into `engine/game/game-core.ts`.** It is long because it lists everything a deck can call or override. Put the body in a topic file next to it, and only the short method that calls it in the class.
- **Comments say why, not what.** Keep them short.
- **Duplicating once or twice is fine.** The third time, extract a shared helper. No options, generics or abstractions nothing needs yet.
- **Prettier owns formatting.** Do not format by hand.

## Engine and decks

- **Heavy engine, light decks.** The engine runs the turns and owns what every card does. A deck decides: what to cast, which target, what a card is worth.
- A card's rules go in `engine/card-rules/`, complete, with its modes and its pod half. Never in a deck because only that deck plays it today.
- An engine change must leave the other decks IDENTICAL. The exception is a card that breaks the rules of Magic: fix it even when results move, and report before and after.
- Never re-record a baseline (`--regress record`, `--record-pod`) to make a check pass. Ask first, and say which results moved and why.
- `--regress check` does not cover pods, and only some decks have a baseline. `verify` plays fixed-seed pods for those; more in [scripts/README.md](scripts/README.md).
- The engine never imports a deck, not even in a test. A test that needs one goes in that deck's `tests/`, or in `decks/pod-tests/` when it needs a pod.
- Same seeds, same results: use the game's `rng`, never `Math.random()`.

## Easy to get wrong

- `decklist.txt` is the deck as it is built in real life. Proposed changes go in `lists/`.
- The order of a decklist changes the shuffle, so the same cards in another order give other results. Replace a line in place, never sort.
- `verify` picks its checks from the files changed since `main`. On `main` with the work already committed it finds nothing to check: use `--full`.
- Do not test or suggest cuts from a deck until its owner has named them.
- Real game logs contain misplays. Use them for draws and board states, not as correct play.
- cEDH decks are judged in pods. Their goldfish results come second.

## Git

- No `Co-Authored-By` line or other AI attribution in commits or pull requests.
- How to branch and commit: [CONTRIBUTING.md](CONTRIBUTING.md).
