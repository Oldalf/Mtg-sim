# CLAUDE.md

## What this is

A goldfish simulator for Commander decks, written in TypeScript and run on Node.js. It plays thousands of seeded games of a deck against opponents who do nothing and reports on which turn it wins, so decklists can be compared fairly. Pod mode lets the decks play each other.

- `engine/`: the shared engine (cards, game, mana, turn loop, runner, analyzer).
- `decks/<name>/`: one folder per deck (its AI, card rules, config, lists, logs, tests).
- `sim.ts` and `cli/`: the command line. `decks/index.ts` lists the decks.
- `README.md` has the commands. `ENGINE.md` has the engine notes (read its rules before changing `engine/`). `PLAN.md` has what is left to do across decks. Each deck has its own `PLAN.md`. `ROADMAP.md` has the direction and the big steps.
- Skills in `.claude/skills/`: `/add-deck` (add a deck), `/test-swap` (test a card swap in a deck).

## Commands

- `npm run sim -- <deck> ...`: run a deck (see README.md).
- `npm run verify`: every check a change must pass, in one go (type-check, formatting, `--regress check` and `--test` for every deck, the pod tests, the app tests, a fixed-seed pod run, and the page's `ng build` and `ng test` when the page, `app/api-types.ts` or `shared/` changed). It must end with VERIFY OK. `-- --eco` runs it in power-save mode, `-- --super-eco` with one worker and one check at a time. The simulations only run where the files changed since `main` can alter results (every deck's regress and `--test` for `engine/`, `cli/`, `sim.ts`, `data/`; one deck's for its own folder; the pod and app tests for any of those; none for docs); `-- --full` runs everything. Kill misses are checked in the regress games, so a deck whose regress runs skips that part of `--test`. `-- --quick` is for the edit-test loop (regress on seeds 1-100, no pod run); run the plain `verify` before a commit.
- `npm run check`: type-check.
- `npm run format`: format all code with Prettier. Run it before finishing a change.
- `npm run format:check`: check formatting without changing files.
- `npm run sim -- <deck> --test`: a deck's tests (must print ALL OK).
- `npm run sim -- <deck> --regress check`: after a refactor, results must be IDENTICAL. It does not cover pod mode: before changing `engine/pod/pod.ts` or pod code, save the output of a fixed-seed pod run and compare it afterwards, and run `npm run pod -- --test`.

## Coding standards

The general rules (readability, KISS, Rule 0 names, MOIST, size guide) are in `D:\Dev\CLAUDE.md`. Here, in addition:

- No card nicknames in names (`krang`).
- Prettier owns formatting (80 columns, single quotes, trailing commas everywhere, quotes on properties only when needed). Do not hand-format, just run `npm run format`.
- Card facts that hold in any deck go in `engine/`. Deck-specific behaviour stays in that deck's folder.
- Shared engine changes must leave other decks' results IDENTICAL (`--regress check`).
