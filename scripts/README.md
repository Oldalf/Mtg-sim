# Scripts

| Script | Command |
|---|---|
| `verify.mjs` | `npm run verify`: every check a change must pass |
| `app-dev.mjs` | `npm run app:dev` |
| `compare/` | `npm run compare`: compares the lists in `compare/decks/` on one HTML page |

## verify

It ends with VERIFY OK or VERIFY BAD. It runs the type-check, the formatting, each deck's `--regress check` and `--test`, the engine's tests, the app's tests, a pod run with fixed seeds, and the page's build and tests.

| Option | When |
|---|---|
| `--quick` | While editing: fewer seeds, no pod run |
| (none) | Before a commit: only the checks your changed files can affect |
| `--full` | Everything. Needed when the work is already committed on `main` |
| `--eco`, `--super-eco` | Slower, and keeps the machine usable |

DIFFERENT in a regress check means results changed. After a refactor that is a bug in the refactor. After a rule change, check that only the decks playing the card differ, then ask before `--regress record`.

## Checking pods

The regress baselines (`regress_baseline/`) cover goldfish games of some decks. The one pod run in `verify` has five decks. For any other deck, compare a pod run yourself, before and after:

```
npm run pod -- helga ardyn teval thantis -n 100 --no-log > before.txt
```

Only the lines in parentheses, such as the time, may differ.
