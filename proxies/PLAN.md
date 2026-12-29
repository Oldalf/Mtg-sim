# Proxy cards: plan

Turns a folder of pictures into full-art proxy cards and an A4 PDF. For private play only.
Works for any theme: a theme is a folder in `sets/`.

Status (2026-12-28): steps 1 to 5 are built. All 105 cards of the haunted-undying list render with borrowed art. All text is
in Spectral (chosen by Pontus). Still to do: a test print, when Pontus can print.

## How it is used

    npm run proxies -- frieren          a picture of each card, to look at first
    npm run proxies:pdf -- frieren      the A4 sheets to print

The first makes a card of every picture in `art/`. The second prints exactly the pictures in `output/cards/`: delete one
there to leave it out. No decklist is involved, and cards without a picture are not printed.

    proxies/
      PLAN.md
      *.ts                    the code
      cache/                  Scryfall data, symbols and images (not in git)
      sets/frieren/
        prompts.md            the prompts for the art, with a box to tick per card
        art/                  your pictures (not in git)
        overrides.json        your own names, flavor text and other changes
        output/               cards/*.jpg and print.pdf (not in git)

## Picture names

The card name with spaces as `_` and special characters left out. Upper and lower case don't matter. png, jpg and webp.

| Card | File |
|---|---|
| Gale, Waterdeep Prodigy | `gale_waterdeep_prodigy.png` |
| Haunted One | `haunted_one.png` |
| Thassa's Oracle | `thassas_oracle.png` |
| Lim-Dûl's Vault | `lim_duls_vault.png` or `limduls_vault.png` |
| Sink into Stupor (front) | `sink_into_stupor_1.png` |
| Soporific Springs (its back) | `sink_into_stupor_2.png` |

Scryfall does the matching: it ignores accents and punctuation. A picture that matches no card stops the run with its file
name; it is never skipped silently.

## The card

Modelled on the Secret Lair Gale (SLD 2488). Top to bottom:

1. The picture covers the whole card.
2. Title bar in the frame colour: name on the left, mana cost on the right. Legendary cards have a crown around it.
3. With an override name: the new name in the title bar, the real name in small italics on a bar below it (as on
   "Miku, Font of Pop"). The real name always stays, so opponents can look the card up.
4. Type bar.
5. See-through dark rules box: rules text, then flavor text in italics. The text shrinks until it fits.
6. Power and toughness box at the bottom right, only when the card has them.
7. Small line at the bottom left, where set and artist were: "Custom proxy, not for sale". No stamp or set symbol.

Lands have no mana cost.

Frame colour, from the colour identity:

| Colour identity | Frame |
|---|---|
| One colour | That colour |
| Two colours | The two colours merge from left to right (Watery Grave: blue and black). Under a legendary crown the title bar is gold, as on real cards |
| Three or more | Gold |
| None | Silver grey (Sol Ring, fetch lands, Command Tower) |

## Card data from Scryfall

| Used for | Field |
|---|---|
| Title bar | `name`, `mana_cost` |
| Type bar | `type_line` |
| Rules box | `oracle_text`, `flavor_text` |
| Bottom right | `power`, `toughness`, `loyalty`, `defense` |
| Frame colour | `color_identity` |
| Second side | `layout`, `card_faces` (each side has its own name, cost, type, text and image) |

- `flavor_text` belongs to a printing, not to the card: many printings have none, and different printings have different
  texts. Without an override the default printing's text is used, if it has one.
- Reminder text is part of `oracle_text`, in brackets. It is shown in italics and dropped first when the text is long.
- The repo's `data/cards.json` has no flavor text, colours or images, so the tool asks Scryfall once and caches the answer.
- Not used: set, rarity, collector number, artist, prices, legality.

## overrides.json

The key is the real card name. Every field is optional; what is left out comes from Scryfall.

    {
      "Gale, Waterdeep Prodigy": {
        "name": "Frieren, the Slayer",
        "flavorText": "Your own text here."
      },
      "Haunted One": {
        "showReminderText": false,
        "artZoom": 1.1,
        "artPosition": "50% 20%"
      }
    }

| Field | Changes |
|---|---|
| `name` | The title; the real name moves to the line below |
| `flavorText` | The flavor text; `""` removes it |
| `typeLine`, `rulesText`, `manaCost`, `power`, `toughness` | That part of the card |
| `showReminderText` | `false` hides the text in brackets |
| `showTextBox` | `false` leaves out all text except the name and type line, which moves to the bottom (for basic lands) |
| `frameColor` | `white`, `blue`, `black`, `red`, `green`, `gold` or `colorless` |
| `artZoom`, `artPosition` | How the picture is cropped |
| `printing` | Which printing to take flavor text from, for example `"sld 2488"` |

A misspelled card name or field stops the run with a clear message.

## Two-sided cards

Each side has its own picture, ending with `_1` (front) or `_2` (back); no ending means the front, and the name of the back
(`soporific_springs.png`) works too. In `overrides.json` each side goes under its own name. The frame colour comes from the
mana symbols on the side itself, because the colour identity covers both sides. As on real cards, the title bar starts with
one black triangle on the front and two white ones on the back, and a tag below
the text box says what the other side is. Both slips go in the sleeve, one on each
side of the real card.

The ordinary Magic back is not printed: a real card sits behind the slip in the sleeve.

## Printing

A4, 3 x 3, cards of 63 x 88 mm at 100%. Every card has 1 mm bleed and thin cut marks in the margin, so a slightly
crooked cut doesn't show the neighbour. The pictures in `output/cards/` include the bleed, so they are 65 x 90 mm. The sheet is 195 x 270 mm, which leaves over 7 mm of margin for the printer.

Order: alphabetical. The two sides of a card always lie next to each other in one row, front to the left, so they can be cut
out together. If a front would land in the last column, the next one-sided card moves ahead of it; if there is none left, the
place stays empty.

## Technical choices

- TypeScript like the rest of the repo, bundled with esbuild. No new packages.
- A card is an HTML page. The installed Chrome or Edge, run without a window, turns it into JPG and PDF. Browsers
  already do text wrapping, inline mana symbols and exact millimetres.
- The real Magic fonts are not free to share, so the tool uses the free font Spectral. Your own
  files in `fonts/` replace them: `title`, `rules` and `rules-italic`, as .ttf, .otf or .woff2 (not in git).
- Nothing in `engine/`, `cli/` or `decks/` is imported or changed.

## Steps

| # | Step | Done when | Starts | Split points | Parallel |
|---|---|---|---|---|---|
| 1 | Card data: match pictures to names, fetch and cache Scryfall, apply overrides. Adds the `proxies` script to `package.json` and the folder to `tsconfig.json` | The data of both test cards prints correctly; tests for picture names, overrides and frame colour pass | Now | Matching / Scryfall / overrides | Yes, with 2 |
| 2 | One card as HTML and picture | Gale and Haunted One look right next to the SLD Gale; Pontus approves the look | Needs the two pictures | Frame / text fitting | Yes, with 1 |
| 3 | Override names (the Miku bar), flavor text, crop | Gale with a new name shows both names | After 2 | None | No |
| 4 | A4 PDF | The two sides of a card lie next to each other; the cut marks are 63 x 88 mm apart | After 2 | None | Yes, with 3 |
| 5 | Hard cards: Necropotence (long text), lands, two colours, colourless | All 105 cards render and no text overflows | After 4 | None | No |
| 6 | Test print | A printed card measures 63 x 88 mm and the text is readable in a sleeve | When Pontus can print | None | No |

## Later, if wanted

- Planeswalkers, sagas, split and adventure cards: this deck has none, so the tool says so clearly instead of guessing.
- Printed card backs for playing without a real card behind.
