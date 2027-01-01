# Proxy cards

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

A new theme is a new folder in `proxies/sets/` with an `art/` folder in it. The rest of the card comes from Scryfall and is fetched once. It needs Chrome or Edge. Pictures and finished cards are not in git. All override fields and the design: [PLAN.md](PLAN.md).
