# Card data

| File | What it is | In git |
|---|---|---|
| `cards.json` | Every card a decklist uses. The only card file a simulation reads | yes |
| `token-art.json` | Names, stats and picture ids of tokens, for the app | yes |
| `scryfall/` | Scryfall's bulk files and card pictures | no |

You can run, test and verify every deck without `scryfall/`. You need it to add a card that is not in `cards.json` yet:

```
npm run cards -- update     # downloads the bulk files, about 150 MB on disk
```

After that, a new card in a list is copied into `cards.json` by the next run. Commit that change with your work. Do not edit `cards.json` by hand.

The code: `engine/cards/scryfall.ts` (download and copy), `engine/cards/cards.ts` (reads `cards.json`).
