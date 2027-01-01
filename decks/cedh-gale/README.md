# cEDH Gale

**Only `haunted-undying` is in use** (run it as `gale-haunted-undying`). It is the deck Pontus plays.

The six others are **archived and won't be used or run for the foreseeable future**: `doomsday-mill`, `floodcaller-mill`, `griselbrand-polymorph`, `haunted-reanimator`, `oracle-algorithm`, `scion-reanimator`. They are not registered in `decks/index.ts`, so no command or check runs them, `tsconfig.json` leaves them out of the type-check, and their numbers are out of date. Each one's `PLAN.md` says when and why it was archived.

`shared/` is code that `haunted-undying` uses too, so it is not archived. `lists/` holds old and source lists; the current list is `haunted-undying/decklist.txt`.
