# Add a card rule

A card's rules are one object in `engine/card-rules/`. The rule does what the card says, and asks the game wherever its controller chooses.

## 1. Check that it is missing

```
git grep -n "Sevinne's Reclamation" -- engine decks
npm run sim -- <deck> -n 50
```

The run lists the cards it plays generically (by type and cost only). A card may also be in one of the tables outside `card-rules/`: `ANSWERS` (removal and counterspells), `LAND_SEARCH`, `REANIMATION_SPELLS`, `BLINK_SPELLS`, `SACRIFICE_DRAW_SPELLS`. Plain lands, mana rocks and mana creatures need no rule: they are read from the card data.

Read the card's text in `data/cards.json`. Do not trust your memory of it.

## 2. Write the rule

Pick the topic file that fits, and the hook in `CardRules` (`card-rule-types.ts`) for the moment the card acts. This is a whole rule, from `graveyard-returns.ts`:

```ts
{
  names: ["Sevinne's Reclamation"],
  resolve(game, _spell, howCast) {
    returnSmallPermanentCard(game);
    if (howCast.fromGraveyard) returnSmallPermanentCard(game);
  },
},
```

`returnSmallPermanentCard` finds the legal cards and calls `game.permanentCardToReturn(cards)`: the card says what may be taken, the deck chooses among it.

- Write all of the card: every mode, and what it does in a pod (`game.inArena()`).
- Move cards only with the game's methods (`takeCard`, `putCard`, `enter`, `dies`, `draw`). Changing a zone's array by hand breaks the game log.
- What you leave out gets a comment that starts with `CHECK WHEN ANOTHER DECK PLAYS IT:`.
- A new topic file exports its list, and `card-rules.ts` adds it to the list under `RULES_BY_NAME`.

## 3. Test it

Add checks to the topic's `.test.ts` file:

```ts
const game = newGame(allDecks);
const mastermind = putOnBattlefield(game, 'Faerie Mastermind');
game.pool.U = 4;
const handBefore = game.hand.length;
game.activateAbility(mastermind, 'each player draws');
check('Faerie Mastermind draws us a card', game.hand.length - handBefore, 1);
```

The helpers are in `engine/testing/`. A new test file is added to `ENGINE_TESTS` in `engine/testing/all-engine-tests.ts`. A test that needs a real deck goes in `decks/pod-tests/` instead. Run `npm run pod -- --test`.

## 4. See what changed

`npm run verify`. Every deck that plays the card may now differ, and all others must be IDENTICAL. Report before and after for the decks that moved, and ask before re-recording a baseline.

All hooks and the state they use: [engine/card-rules/README.md](../../engine/card-rules/README.md).
