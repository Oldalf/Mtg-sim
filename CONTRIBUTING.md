# Contributing

For people. Your coding agent reads [AGENTS.md](AGENTS.md), which has the coding rules you follow too.

## Setup

You need Git and Node.js 26 (the version is in `.nvmrc`).

```
npm ci
npm ci --prefix app/web
npm run sim -- helga -n 200 --no-log     # plays 200 games and prints a table
npm run app                              # the web app
```

Everything runs without downloading card data. You need the download only to add a card no list uses yet ([data/README.md](data/README.md)).

## Your own agent

Bring the agent you like; the project provides none. The instructions are the same for all:

| Agent | What it reads |
|---|---|
| Mistral Vibe | `AGENTS.md` and `.agents/skills/`, once you trust the folder when it asks |
| Claude Code | `CLAUDE.md`, which loads `AGENTS.md`, and `.claude/skills/` |
| Another one | Point it to `AGENTS.md` if it does not find it |

Keep personal settings out of the repository. A rule that everyone's agent needs goes in `AGENTS.md`. You are responsible for what your agent writes: read the diff before you ask for a review.

## Reading order

About an hour gives you a good picture.

1. [docs/architecture.md](docs/architecture.md), then watch a game: `npm run sim -- helga --trace 1`.
2. `decks/helga/`: `game.ts`, `candidates.ts`, `cards.ts`. A complete small deck.
3. `engine/game/turn.ts` and `planner.ts`: a turn, and how a play is chosen.
4. `engine/card-rules/aristocrats.ts`: what rules look like.
5. `engine/pod/pod.ts`: several decks at one table.

Leave `game-core.ts` for when you need it. It is long, and best used by searching for a method.

## Making a change

1. Make a branch from `main`.
2. Change the code. While editing, run `npm run verify -- --quick`.
3. Run `npm run format`, then `npm run verify`. It must end with VERIFY OK. GitHub repeats the tests on the pull request, but not the checks that results stay the same: those take minutes, so only you run them.
4. Open a pull request. Say what changed and why, and which decks' results moved.

Small steps are easier to review: one topic per pull request, and never a refactor and a rule change together.

| You want to | Start here |
|---|---|
| Teach the engine a card | [docs/guides/add-card-rule.md](docs/guides/add-card-rule.md) |
| Add your deck | [docs/guides/add-deck.md](docs/guides/add-deck.md) |
| Know if a swap helps | [docs/guides/test-swap.md](docs/guides/test-swap.md) |
| Change how a deck plays | `candidates.ts` and `positionValue` in its folder, then compare on 4,000 games |
| Change the page | [app/web/AGENTS.md](app/web/AGENTS.md) |
| Clean up code | [docs/code-smells.md](docs/code-smells.md) |

## When a check fails

- **DIFFERENT** in a regress check: results changed. After a refactor, look for a changed order: of candidates, of triggers, or of calls to `rng`.
- **KILL MISS**: a deck's search found a win that the real game could not play. The search counted something wrong.
- **The board rebuilt from the log differs**: a zone was changed by hand and not through `takeCard`, `putCard` and the like.
