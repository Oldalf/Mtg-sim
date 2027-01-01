# Scripts

| Script | Command |
|---|---|
| `verify.mjs` | `npm run verify`: every check a change must pass |
| `app-dev.mjs` | `npm run app:dev` |
| `compare/` | `npm run compare`: compares the lists in `compare/decks/` on one HTML page |

## verify

It ends with VERIFY OK or VERIFY BAD. It runs the type-check, the formatting, each deck's `--regress check` and `--test`, the engine's tests, the app's tests, pod runs with fixed seeds, and the page's build and tests.

| Option | When |
|---|---|
| `--quick` | While editing: fewer seeds, no pod runs |
| (none) | Before a commit: only the checks your changed files can affect |
| `--full` | Everything. Needed when the work is already committed on `main` |
| `--tests` | No regress checks and no pod runs. GitHub runs this, with `--full`, on a pull request (`.github/workflows/check.yml`) |
| `--eco`, `--super-eco` | Slower, and keeps the machine usable |

DIFFERENT in a regress check means results changed. After a refactor that is a bug in the refactor. After a rule change, check that only the decks playing the card differ, then ask before `--regress record`.

## Checking pods

The regress baselines (`regress_baseline/*.json`) cover goldfish games of some decks. The pod runs in `verify` (`POD_RUNS`, saved in `regress_baseline/pod*.txt`) cover pods, and every deck without a baseline. For another table, or more games, compare a pod run yourself, before and after:

```
npm run pod -- helga ardyn teval thantis -n 100 --no-log > before.txt
```

Only the lines in parentheses, such as the time, may differ.
