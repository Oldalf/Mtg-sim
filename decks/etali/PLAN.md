# Etali, Primal Conqueror (a friend's cEDH deck): deck plan

Red-green fast mana and rituals into Etali on turn 1-3, bracket 5 (cEDH). A friend's deck, **pod-only**: no swap proposals, no regress baseline. Run it with `npm run pod -- etali ...` (`npm run sim -- etali` plays it against goldfish opponents too). The first pass was "commander + main combo" (agreed with Pontus, 2026-12-09); the fixing-up pass (step 13 C6b-1 to C6b-5, 2026-12-11) adds the fast mana, a mulligan and the speed fixes.

## Files

- `primer.md`: the friend's newer primer (Pontus, 2026-12-11), as given; C6b-6 to C6b-8 come from it.
- `decklist.txt`: the Archidekt export as given. `index.ts`, `config.ts` (`max_turn` 10 like Sisay).
- `cards.ts`: names, `VALUE`, `HOLD`, the rituals table (`RITUAL_MANA`), the Spirit Guides' colours.
- `game.ts`: `EtaliGame` (extends `CreatureDeckGame`): Imperial Recruiter, Hellkite Courser, Gamble, the rituals, the tutors' target, the Food Chain and Dualcaster loops, `winAttempt`, `podClose`, `--diag`.
- `candidates.ts`: what the AI may do now (the loops, Etali, the mana cards that make Etali castable, Jeska's Will with Etali out, a clone spell on Etali, Squee from the graveyard, the hand by `VALUE`).
- `breach-wheel-loop.ts`: the primer's Win 4, Underworld Breach + Wheel of Fortune + Jeska's Will (or Lion's Eye Diamond), digging to another loop.
- `etali-line.ts`: the line search toward Etali (the primer's "trace the line"): the plays that cast Etali this turn, and this turn's plays that set up next turn's Etali.
- `mulligan.ts`: the mulligan rule (plain data: the mana a hand makes on turn 2).
- `tests/etali.test.ts`: one check per rule below; `tests/etali-line.test.ts`: the line search.
- Engine: `engine/card-rules/etali-and-food-chain.ts` (Etali, Food Chain, Squee) and `engine/card-rules/dualcaster-and-clone-spells.ts` (Dualcaster Mage, the five red clone spells) and `engine/card-rules/hasty-token-copies.ts` (the copies they share, Jaxis, Rionya): card facts that hold in any deck, registered in `engine/card-rules/card-rules.ts`.

## How the deck wins (Pontus's friend's primer, 2026-12-09)

Fast mana and rituals cast Etali on turn 1 or 2. When Etali enters, every player exiles cards from the top of their library until they exile a nonland card, and we cast any number of those spells free. What we steal (tutors, mana, clones) keeps the turn going.

- **Win line 1: Food Chain + Squee, the Immortal.** Food Chain exiles a creature we control for its mana value plus one in mana, for creature spells only. Squee can be cast from exile or the graveyard: exile him (4 mana), cast him again (3): endless creature mana. Spend it on Etali, again and again with the commander tax: each cast exiles a card from every library. "Food Chain wins games": tutors go for it first.
- **Win line 2: Dualcaster Mage + a red clone spell** (Twinflame, Molten Duplication, Heat Shimmer, Electroduplicate, Kindle the Inner Flame): cast the clone spell on a creature of ours and flash in Dualcaster Mage in response; its copy of the spell targets Dualcaster Mage, whose hasty copy copies the spell again, and so on: endless hasty 2/2s that attack this turn.
- Cards that stop it (the primer): Drannith Magistrate, Vexing Bauble, Mindbreak Trap, Rhystic Study, Silence. In a pod the others answer the loop with their counterspells and removal (see `winAttempt`); the stax pieces themselves are not modelled.

## Simulation rules

- Win: every opponent out (a pod needs every other player dead: `win_dead = players - 1`). Second measure: the first opponent dead.
- **Etali** (`engine/card-rules/etali-and-food-chain.ts`): its "when enters" trigger exiles from the top of each library (ours and each living opponent's) until a nonland card, and those cards go onto our playable exile as one group (cast free, now). The engine's default chooser casts them (`playPlayableExileGroupNow`): an instant or sorcery resolves and goes to its owner's graveyard, a permanent enters as itself (its cast triggers run). These are real casts: Birgi adds {R}, Rionya counts them, cast triggers run. A counterspell or removal spell from the shared answer table (`engine/game/answers.ts`) is not cast: nothing to answer. The flipped face (Etali, Primal Sickness, `{9}{G/P}`) is not modelled.
- **The opponents' exiled cards are their real cards** (C6b-9b point (2)). In a pod each opponent exiles from its real library until a nonland card; the cards stay in its exile, and the nonland one is ours to cast (`Arena.exileUntilNonland`). In a goldfish game each opponent gets a real library once Etali first enters (`engine/game/goldfish-opponent-libraries.ts`): each slot plays a different one of the pod's four cEDH decks (`decks/{brigid,kefka,kinnan,sisay}/decklist.txt`, lands included, commander left out; the Etali folder names them in `goldfishOpponentDecklistFiles`), picked and shuffled with the game's `rng` (deterministic by seed). The library is the last `opponentLibrarySizes[slot]` cards of that order, so draws and mills need no extra bookkeeping; a game where Etali never enters builds none. Another player's card we cast stays theirs: from the stack it goes to its owner's zone (a goldfish opponent's leaves the game), and a permanent we control goes back to its owner when it leaves (`Permanent.isAnotherPlayersCard`). The cards the engine can't cast for us yet are never cast: `engine/game/stolen-cards.ts` lists them (`SKIPPED_STOLEN_CARDS` and `STOLEN_CARDS_NEEDING_A_RULE`, from `stolen-cards.md`). Of 1,000 games (after C6b-9b): 8.60 opponents' cards a game exiled for us, 5.79 cast, 1.76 on those lists, about 1 more skipped by the deck's choice (`decks/etali/worth-casting.ts`: the order, the skips, An Offer You Can't Refuse and Swan Song on a spell we would skip).
- **The Food Chain loop** (`hasFoodChainSqueeLoop`, played by `goForTheLoop`): Food Chain is on the battlefield, Etali is on the battlefield or in the command zone, and Squee is on the battlefield, or in the graveyard, hand or exile and castable: with {1}{R}{R} of real mana, or with Food Chain's mana from our creatures (each worth its mana value plus one; they are exiled). Etali itself is exiled for it only when the others don't pay (it goes to the command zone). Then Squee gives 4 for 3 each round and Etali (7 plus 2 for each earlier cast) enters again and again. The loop is **not played step by step**: it is detected and declared. Each Etali enters exiles a card from every library, so every library is exiled to nothing; the opponents are modelled as **out at once** (the engine's rule for a milled-out player: they lose at their next draw, and nothing in the deck can stop that); they are set to 0 life like Azula's combo kill, and `podPre` puts them back if a pod answers it. The mana is for creature spells only, so the loop needs Etali (a creature): Food Chain and Squee without Etali win nothing.
- **A pod can answer it:** `winAttempt()` names only Food Chain (remove it: Squee's endless creature mana comes first, so a countered Etali is cast again from the command zone and a removed Squee again from the graveyard, exile or hand), and our counterspells as backup (Pyroblast, Red Elemental Blast).
- **The Dualcaster loop** (`dualcasterLoop` in the engine file, played by `goForTheDualcasterLoop`): Dualcaster Mage and a clone spell in hand, a creature of ours for the spell's first target, and the mana for both (the cheapest clone spell). Like the Food Chain loop it is declared, not played step by step: the opponents are out at once (endless hasty 2/2s attack). It is a candidate before combat only (the copies must attack this turn). In a pod `winAttempt()` names Dualcaster Mage and the clone spell (counter one), Dualcaster Mage (remove it before its trigger copies the spell) and its trigger (an ability counter).
- **The clone spells** (engine rule): a token copy of the creature (the deck's pick, else the one we want most), with haste, that leaves at the next end step. A copy of a legendary creature enters (its enter trigger runs) and the legend rule puts it away at once. **A clone spell on Etali** (score 75): the copy's enter trigger exiles and casts again, the value line Pontus asked for. Every clone spell may copy Etali (setting `keep_clone_for_dualcaster`, 0 since 2026-12-30: 1 keeps the last one while Dualcaster Mage is in the library); with Dualcaster Mage in hand one is kept for the loop. Dualcaster Mage is in `HOLD` (cast only for the loop).
- **Jaxis and Rionya** (engine rules, `engine/card-rules/hasty-token-copies.ts`, with the clone spells' shared copy): Jaxis ({R}, {T}, discard a card) makes a hasty token copy of Etali (score 78), whose enter trigger runs; the legend rule puts it into the graveyard, so it dies and draws a card (a nonlegendary copy is sacrificed at the end step and draws). Only when the hand holds a card that is not a loop piece: `discardValue` keeps Food Chain, Squee, Dualcaster Mage and the clone spells last (at the end of the turn too). Rionya copies Etali at the beginning of each of our combats, 1 + the instants and sorceries cast this turn (`instantsAndSorceriesCastThisTurn`). Both copy Etali when it is out (`creatureToMakeTokenCopyOf`). Jaxis's blitz is not modelled.
- **Birgi // Harnfel** (engine rules, `engine/card-rules/birgi-and-harnfel.ts`; the back face is cast with `GameCore.castBackFace`, and off the battlefield the card is Birgi again): Birgi adds {R} whenever we cast a spell, kept as steps end until the end of the turn (`redManaKeptUntilEndOfTurn`). Harnfel: discard a card, exile the top two, play them this turn (they wait in hand and are exiled at the end of the turn, as Jeska's Will's cards; they are never discarded for a cost: `cardToDiscardForCost`, Jaxis's too). Which face: setting `birgi_face` (0 Birgi, 1 Harnfel, 2 Harnfel when we can pay for it, else Birgi; 2 by default). Harnfel digs as the last play (score 25) while the card it discards is not a loop piece, the library holds more than 15 cards, and 2 mana or a land drop is left to play what it finds.
- **Eternal Witness** returns Food Chain first, then Dualcaster Mage or a clone spell (`returnToHandValue`; Squee is cast from the graveyard anyway). **A clone spell on Eternal Witness** (score 77, above a clone on Etali): when Food Chain is in the graveyard and not in hand or on the battlefield (or Dualcaster Mage, with two clone spells in hand), the copy returns it.
- **Tutors** (Worldly Tutor, Gamble, Imperial Recruiter, Eldritch Evolution, Eternal Witness): `tutorTarget` fetches a piece of the loop that lacks the fewest pieces (Food Chain and Squee on a tie; Food Chain before Squee), then what the AI values most. With Etali out and no loop one piece short, a tutor finds Rionya, else Jaxis, unless we hold one (the primer's Worldly Tutor line; setting `tutor_etali_copiers`, 1 by default). Eldritch Evolution never fetches Dualcaster Mage (it would enter, of no use). Imperial Recruiter finds a creature with power 2 or less (Squee, Dualcaster Mage); Gamble fetches any card, then discards a card of the hand at random (it can discard what it fetched, as in the real game).
- **Hellkite Courser:** Etali enters from the command zone with haste (no cast, no commander tax) and returns at the end step; its enter trigger runs again. Eldritch Evolution sacrifices Etali only when Hellkite Courser is in the library (it returns at once); otherwise another creature.
- **Rituals and fast mana:** the engine's (Sol Ring, the Moxen, Mana Vault, Lotus Petal, Pyretic Ritual, Seething Song, Jeska's Will, the Spirit Guides, Tinder Wall and Wild Cantor (sacrificed for mana the turn they enter), Lion's Eye Diamond, Strike It Rich (its flashback is not modelled)). The deck adds Desperate Ritual (RRR), Rite of Flame (RR, +R for each Rite in a graveyard), Geosurge (RRRRRRR, as plain red: it is for artifact and creature spells only) and Manamorphose (a free cantrip).
- **The mana for Etali** (`candidates.ts`): when Etali can't be paid, the AI tries the hand's mana cards together, fewest first, on the mana state: rituals, Tinder Wall (cast for {G}, sacrificed for {R}{R} at once), the Spirit Guides (exiled for one mana). Lion's Eye Diamond (cast for {0}, the hand discarded for {R}{R}{R}) only when nothing else is enough, and never while the hand holds Food Chain. The Spirit Guides and Lion's Eye Diamond are used for nothing else yet. Jeska's Will is a ritual for Etali; once Etali is out it is cast for its mana and the top three cards.
- **The line to Etali** (`etali-line.ts`, played from `game.ts` `playLand`, 2026-12-19): as the land is played, the AI searches the plays on copies of the game for a line that casts Etali this turn: the land drop (a shock land or a fetch land untapped for 2 life, or tapped), a mana artifact (Chrome Mox's imprint and Mox Diamond's land are part of the play), a ritual or Spirit Guide, Manamorphose, Lion's Eye Diamond and a mana ability that costs no tap (Treasonous Ogre's life, Crystal Vein's sacrifice). Found, the line is played before anything else (the planner's rollouts don't weigh it), then Etali. Else, on turns 1-3, it plans this turn's land and mana permanents so next turn has a line (with the next land drop, no draw; failing that, as if next turn drew a land), and keeps it: the turn's other plays are made only if next turn still has its line (each tried on a copy).
- **Wheel of Fortune** (engine rule: the hand discarded, 7 drawn; the opponents wheel too, with Windfall's helper): cast only with two other cards in hand or fewer, none of them a loop piece (Food Chain, Squee, Dualcaster Mage, a clone spell).
- **The One Ring** (engine rule: {T}: a burden counter, draw that many; at our upkeep lose 1 life per counter; the protection when cast is not modelled): cast by `VALUE`, tapped to draw first thing in the turn (score 90) until it has 4 burden counters (1 + 2 + 3 + 4 cards, then 4 life each upkeep).
- Removal, protection and counters are in `HOLD` (not cast in a goldfish game; the pod uses the engine's answer table). Metamorphosis and Open the Omenpaths are held too (cast only as mana toward Etali). Underworld Breach is held for its loop:
- **The Breach and Wheel loop** (`breach-wheel-loop.ts`, the primer's Win 4, 2026-12-19): Breach cast (or flipped by Etali), then Jeska's Will escaped for 7 red (+4) while the graveyard pays for it, Wheel of Fortune escaped to refill the graveyard and draw seven, rituals in hand before a Wheel, Lion's Eye Diamond escaped for {0} and three mana when out of mana (green when only green lets Food Chain and Squee be cast), Gamble escaped to find a missing Wheel. It digs until the Food Chain loop (Food Chain from hand, escaped or from Jeska's Will's exile) or the Dualcaster loop (a piece escaped in answer to the clone spell) is declared. Played on a copy first; offered only when the copy wins. Escapes never exile a loop piece. Tutors count it as a third line (Breach, Wheel, Jeska's Will or the Diamond). Goldfish: it wins 1.3% of games (mostly stopped by mana: Breach and the first Wheel need 5); no change to the win turn or the pod (17.1%).

## How the AI plays

Cast Etali as soon as it can be paid (score 95), with rituals first when they make it possible. Then Food Chain, Squee, the rocks and mana creatures by `VALUE`, tutors at once. The loop is the top candidate whenever it is there. `positionValue` rewards Food Chain, Squee and Etali on the battlefield; `podClose` is 1 with the loop ready, else the combo pieces on the battlefield.

- **Fast mana is kept for Etali:** while Etali is in the command zone, Mana Vault (it doesn't untap) and the sources sacrificed for mana (Lotus Petal, Tinder Wall, Wild Cantor, Treasures) pay only for Etali, Food Chain, Squee and the tutors (`withFastManaKeptForEtali`). The rocks and everything else are paid with the rest.
- **The rituals-then-Etali play** pays as it goes, so the planner never casts a rock before it (`isPaidInItsAction`): a rock first could leave too little for Etali.
- **The mulligan** (`mulligan.ts`): the primer keeps only hands that cast Etali on turn 1 or 2. The rule counts the mana a hand makes on turn 2: two lands, plus each fast card's mana (Sol Ring 2, Mana Vault 3, Lion's Eye Diamond 3, Jeska's Will 4, a ritual its net gain...). The first two sevens keep 5+ mana, or 3+ with a combo card (Food Chain, Squee or a tutor); the six keeps 3+. The primer's strict rule (7+ mana, 5+ at six) was tried and is worse in the sim: it throws away the Food Chain and tutor hands, which win (by turn 6 / 10: 5.3 / 12.4% against the old rule's 8.1 / 15.3%). The primer's line mulligan (setting primer_mulligan=1: keep a hand only if etali-line.ts finds a turn 1-2 Etali, the six may count on a land draw) was tried 2026-12-19 and is worse too: more turn-2 Etalis (27.0% -> 37.6%) but fewer wins (goldfish by T6 37.0% -> 30.3%, pod 16.9% -> 14.9%).

## Not modelled (played generically, or not at all)

- Jaxis's blitz. Birgi's boast. The opponents' cards listed in `engine/game/stolen-cards.ts` (skipped, or needing a rule) are not cast. The primer's pod-only finish (Birgi, Eternal Witness, Twinflame's strive and Lightning Bolt against an instant-speed win). The clone spells' fine print (Twinflame's strive, the flashbacks of Electroduplicate and Kindle the Inner Flame, Heat Shimmer on an opponent's creature, Molten Duplication on an artifact) is not modelled.
- Cards played generically (by type and cost, their text ignored): Cream of the Crop, Disciple of Freyalise, Eldrazi Confluence, Fury (a plain 5-drop here), Hexing Squelcher, _____ Goblin, Talisman of Impulse and Grim Monolith (mana by their text), Roaming Throne, Ragavan, the lands with special abilities (Crystal Vein's sacrifice for {C}{C}, Gemstone Caverns, Gaea's Cradle, Boseiju's channel, Ancient Tomb's life).
- Food Chain's mana outside the loop (casting a creature by exiling another), Etali's flipped face and its poison, the Intuition / Gifts Ungiven / Dryad Arbor flips of the primer (cards of the opponents' libraries: on the list the engine can't cast yet), the stax pieces that stop it (Drannith Magistrate, Vexing Bauble, Mindbreak Trap, Silence, Rhystic Study), opponent hate.
- Etali's value wins (Pontus, 2026-12-11): several Etali triggers that steal enough to win without Food Chain. The stolen value shows as faster loops (the stolen tutors and mana find and pay for them), not as wins of its own: 0.4% of games are won without a loop by turn 10 (`--diag`, C6b-9b). The stolen cards are cast for their real text where the engine has it (C6b-9b: clones copy Etali, Silence and Grand Abolisher protect the turn); Final Fortune's extra turn, Necropotence and Sphinx of the Second Sun are not modelled.

## C6b-2: fast mana (2026-12-11, eco)

Goldfish, same seeds, before / after (1,000 games `--diag` for Etali's turn, 3,000 for the wins): Etali cast by turn 2 / 3 / 4 / 6: 4.4 / 13.0 / 22.4 / 49.3% -> 7.7 / 21.0 / 35.9 / 63.5%; win by turn 6 / 8 / 10: 7.7 / 11.2 / 15.0% -> 8.0 / 11.4 / 15.3%; first opponent dead by turn 10: 50.4 -> 60.2%. Etali comes down much earlier, but the wins hardly move: the win is Food Chain and Squee, which C6b-3 (speed) looks at. Without Lion's Eye Diamond (same seeds): Etali by turn 2 5.7%, wins 8.1 / 15.5% by turn 6 / 10: it costs no wins.

## C6b-3: speed (2026-12-11, eco)

Same seeds, each step on top of the last (1,000 games `--diag`, 3,000 for the wins). Etali cast by turn 2 / 3 / 4 / 6, win by turn 6 / 10, first opponent dead by turn 10:

| Step | Etali by turn 2 / 3 / 4 / 6 | Win by turn 6 / 10 | 1st dead T10 |
|---|---|---|---|
| after C6b-2 | 7.7 / 21.0 / 35.9 / 63.5 | 8.0 / 15.3 | 60.2 |
| no rock before the rituals-then-Etali play | 7.8 / 21.0 / 35.9 / 63.5 | 8.1 / 15.3 | 60.3 |
| the mulligan | 9.9 / 25.0 / 38.2 / 59.2 | 9.1 / 17.0 | 60.8 |
| City of Traitors makes {C}{C} | 10.2 / 25.9 / 39.6 / 60.6 | 9.0 / 17.0 | 62.5 |
| fast mana kept for Etali | 10.6 / 29.9 / 46.2 / 66.3 | 8.9 / 16.4 | 65.5 |

Etali comes down on turn 4 or sooner in 46% of games (22% before C6b-2). The wins move a little (15.0 -> 16-17% by turn 10): they need Food Chain and Squee. Pod `etali brigid kefka kinnan`, 200 games: Etali 20.0% (5.5% by round 4), Brigid 15.0%, Kefka 29.0%, Kinnan 36.0%.

## C6b-4: the Dualcaster loop (2026-12-11, eco)

Same seeds, after C6b-3 / after C6b-4 (3,000 games for the wins, 1,000 `--diag` for the loops): win by turn 6 / 10: 8.9 / 16.4% -> 12.9 / 29.1%; first opponent dead by turn 10: 65.5 -> 71.3%. The Food Chain loop wins 16.1% of games, the Dualcaster loop 13.6%. A clone spell on Etali was tried three ways: never (12.7 / 28.6%, Dualcaster loop 14.0%), whenever Dualcaster Mage isn't in hand (12.9 / 27.6%, 11.0%: it spends the clone spells the loop needs), and as kept (the last one waits for Dualcaster Mage): within noise of each other, so the value play stays as kept. Pod `etali brigid kefka kinnan`, 200 games: Etali 21.0% (6.0% by round 4), Brigid 14.0%, Kefka 27.5%, Kinnan 36.0%.

## C6b-5: the stolen cards, Wheel of Fortune, The One Ring (2026-12-11, eco)

Same seeds, each step on top of the last (3,000 games for the wins, 1,000 `--diag` for the loops). Win by turn 6 / 10, first opponent dead by turn 10, the loops' and the no-loop wins (% of games):

| Step | Win by turn 6 / 10 | 1st dead T10 | Food Chain / Dualcaster / no loop |
|---|---|---|---|
| after C6b-4 | 12.9 / 29.1 | 71.3 | 16.1 / 13.6 / 0.0 |
| the table from the pod decks | 19.3 / 37.0 | 74.1 | 22.1 / 16.3 / 0.1 |
| Wheel of Fortune and The One Ring | 20.6 / 41.2 | 75.8 | 23.3 / 18.6 / 0.1 |
| the top-of-library tutors put the card on top, not in hand | 19.9 / 40.2 | 75.5 | 22.6 / 18.4 / 0.1 |

The table matters most: the stolen tutors find the loops' pieces and the rocks pay for them. A win from stolen value alone (tokens and combat) hardly happens by turn 10. Pod `etali brigid kefka kinnan`, 200 games: Etali 22.5% (10.0% by round 4; 21.0% and 6.0% after C6b-4), Brigid 16.5%, Kefka 26.5%, Kinnan 33.5%.

## C6b-6: Jaxis and Rionya (2026-12-11, eco)

Same seeds as C6b-5 (3,000 games for the wins, 1,000 `--diag`). Win by turn 6 / 10, first opponent dead by turn 10, the Food Chain / Dualcaster / no-loop wins:

| Step | Win by turn 6 / 10 | 1st dead T10 | Food Chain / Dualcaster / no loop |
|---|---|---|---|
| after C6b-5 | 19.9 / 40.2 | 75.5 | 22.6 / 18.4 / 0.1 |
| Jaxis and Rionya copy Etali, tutors find them | 22.2 / 50.5 | 78.6 | |
| and loop pieces are discarded last | 22.6 / 51.4 | 78.9 | 27.9 / 22.0 / 0.3 |
| (the same, tutors never find Jaxis or Rionya) | 22.7 / 49.2 | 78.5 | 27.1 / 21.5 / 0.1 |

Each extra Etali trigger steals more tutors and mana, so the loops come sooner. The tutors finding Rionya or Jaxis adds about 2 points by turn 10 (noise is about 2.6). Pod `etali brigid kefka kinnan`, 200 games: Etali 23.5% (22.5% after C6b-5), Brigid 15.0%, Kefka 28.0%, Kinnan 32.5%.

## C6b-7: Birgi // Harnfel, Eternal Witness copied, the clone spells again (2026-12-11, eco)

Same seeds as C6b-6 (3,000 games for the wins, 1,000 `--diag`). Win by turn 6 / 10, first opponent dead by turn 10:

| Step | Win by turn 6 / 10 | 1st dead T10 |
|---|---|---|
| after C6b-6 | 22.6 / 51.4 | 78.9 |
| C6b-7 (default: Harnfel when payable, else Birgi; last clone kept) | 23.1 / 52.7 | 79.4 |
| always Birgi (`birgi_face=0`) | 22.9 / 51.7 | 79.3 |
| always Harnfel (`birgi_face=1`) | 22.6 / 52.7 | 78.9 |
| every clone spell may copy Etali (`keep_clone_for_dualcaster=0`) | 23.8 / 53.5 | 80.5 |

Everything is within noise (about 2.6): one card of 99. Birgi's numbers are low because the stolen spells add no {R} (Not modelled). A clone spell on Eternal Witness for a loop piece happened in 0.0% of 1,000 games: Food Chain is seldom in the graveyard, and Witness's own enter trigger now returns it first. With Rionya and Jaxis the clone spells on Etali still don't decide much: casting every one is +0.8 by turn 10 (noise), so the default stays (the last one waits for Dualcaster Mage). Diag: Food Chain loop 28.7%, Dualcaster loop 22.8%, no loop 0.2%.

## First pod numbers (2026-12-09)

- Goldfish, 3,000 games (`npm run sim -- etali`): Etali cast by turn 2 / 3 / 4 / 6: 4.4 / 13.0 / 22.4 / 49.4% (1,000 games, `--diag`); win by turn 6 / 8 / 10: 7.7 / 11.4 / 15.2%, average turn 6.55 (of the games that won by turn 10); first opponent dead by turn 10: 50.5%. All the early wins are the Food Chain loop (16.3% of 1,000 games); the later ones are Etali's tokens and combat.
- Pod against three goldfish, `pod_race=true`, 500 games: Etali wins 40.6% (the rest: no winner by round 17), by the end of round 6 / 8 / 10 / 12: 6.4 / 10.2 / 13.6 / 17.6%; the goldfish decks are out first 42 / 28 / 28%.
- Pod `etali sisay gale meren`, 300 games: Etali 9.3% (average turn 5.6), Sisay 57.3%, Gale 18.7%, Meren 14.0%. Etali is the first one out in 69% of its games: it has no defence and the others race and attack it. Its wins are all the loop, early (rounds 4-8).

## C6b-8: the primer's notes on stolen cards (2026-12-12, full power)

Same seeds as C6b-7 (3,000 games for the wins, 1,000 `--diag`). Three table kinds, moved from the old entries so the total stays 298: An Offer You Can't Refuse (2 Treasures; 2 from "nothing"), Ranger-Captain of Eos (a creature with mana value 1 or less to hand; 2 from the creature tutors), Eldritch Evolution (as ours; 1 from the creature tutors). Worldly Tutor was already its own entry (2, on top) and finds Rionya or Jaxis through `tutorTarget` since C6b-6; a test now covers it.

| Step | Win by turn 6 / 10 | 1st dead T10 | Food Chain / Dualcaster / no loop |
|---|---|---|---|
| after C6b-7 | 23.1 / 52.7 | 79.4 | 28.7 / 22.8 / 0.2 |
| C6b-8 | 22.6 / 50.9 | 78.8 | 27.7 / 22.4 / 0.3 |

Within noise (about 2.6): five cards of 298 move, and Treasures and a one-drop are small gains next to the stolen tutors. Pod `etali brigid kefka kinnan`, 200 games: Etali 23.0% (22.5% before). Which old entry Eldritch Evolution was counted in is a guess (the creature tutors); the weights are not exact to one card.

## C6b-9b (2): the opponents' real cards (2026-12-12, full power)

Same seeds as C6b-8 (3,000 games for the wins, 1,000 `--diag`). `OPPONENT_CARDS` is gone: Etali exiles and casts the opponents' real cards (Simulation rules). Before is `main` before this step.

| Step | Win by turn 4 / 6 / 8 / 10 | 1st dead T10 | Etali by turn 2 / 3 / 4 / 6 | Food Chain / Dualcaster / no loop |
|---|---|---|---|---|
| the table (before) | 8.3 / 22.2 / 36.9 / 50.4 | 78.7 | 10.4 / 28.9 / 46.0 / 65.1 | 27.8 / 22.1 / 0.3 |
| the real cards | 7.8 / 21.0 / 34.9 / 48.8 | 77.7 | 10.9 / 29.0 / 46.0 / 64.7 | 26.5 / 20.8 / 0.4 |

Within noise (about 2.6). Per game: 5.65 opponents' cards exiled for us, 3.45 cast, 2.13 on the lists the engine can't cast yet (`--diag`). Eldritch Evolution, Diabolic Intent and Summoner's Pact were moved to "needs a rule" (the plan, point (3)): with Etali the only creature the default chooser sacrificed Etali, and an unpaid Pact loses the game. Pod `etali brigid kefka kinnan`, 200 games: Etali 26.0% (6.5% by round 4; 25.0% and 7.5% before), Brigid 14.0%, Kefka 27.0%, Kinnan 32.5%.

## C6b-9b (3)-(5): order and skips, the rule batches, countering our own spell (2026-12-12, full power)

Same seeds as C6b-9b (2) (3,000 games for the wins, 1,000 `--diag`). Before is the row above; after is `main` at b0b7496.

| Step | Win by turn 4 / 6 / 8 / 10 | 1st dead T10 | Etali by turn 2 / 3 / 4 / 6 | Food Chain / Dualcaster / no loop |
|---|---|---|---|---|
| the real cards (before) | 7.8 / 21.0 / 34.9 / 48.8 | 77.7 | 10.9 / 29.0 / 46.0 / 64.7 | 26.5 / 20.8 / 0.4 |
| order and skips (3) only | 8.2 / 22.9 / 38.0 / 52.6 | 80.6 | 10.9 / 28.7 / 45.8 / 64.8 | 30.5 / 20.9 / 0.2 |
| + batches A-E (4), (5) | 9.4 / 24.8 / 40.6 / 54.5 | 81.6 | 11.0 / 31.2 / 47.3 / 64.9 | 31.0 / 20.9 / 0.4 |

Above the noise (about 2.6 at turn 10): Etali never sacrificed to Eldritch Evolution or Diabolic Intent, Evolution only with a creature to find (goldfish seed 11), and the stolen tutors, mana and clones that are cast now. Per game: 8.60 opponents' cards exiled for us (5.65 before: clones and Displacer Kitten make more Etali triggers), 5.79 cast (3.45), 1.76 on the engine's lists (2.13). Pod `etali kefka kinnan sisay`, 200 games, before (`main` at 5f6d10f) / after: Etali 17.1 / 13.0% (average winning turn 5.79 / 4.54; out first 56.8 / 50.0%), Kefka 21.1 / 27.0%, Kinnan 6.5 / 11.0%, Sisay 54.3 / 48.0% (noise about 7). Kefka and Kinnan gain from their own cards' new rules (Grim Monolith's three mana, the clones, Displacer Kitten, Silence). In a pod Etali is mostly out first (to damage, 61%): it wins fast or not at all.

## The fix pass after the first cEDH pod (2026-12-16, full power)

Pontus asked whether Etali lags because of the deck or the sim. Traces found four sim gaps, now fixed:

- Open the Omenpaths (+{R}{R}{G}{G}) and Metamorphosis (sacrifice a creature: {R} + its mana value) had no rules and were held: now engine rules (`engine/card-rules/mana-spells-and-tutors.ts`), cast only as mana toward Etali (`candidates.ts` manaStepsInHand).
- Chrome Mox imprinted Omenpaths: the cards that make mana toward Etali (rituals, spirit guides, Tinder Wall, Omenpaths, Metamorphosis) are kept (discard value 80) while Etali waits in the command zone.
- Snow-Covered Forest was played over Ancient Tomb: the land choice likes Ancient Tomb more (+3) while Etali waits (not City of Traitors: the next land sacrifices it). Seed 9 now casts Etali on turn 2.

| (3,000 goldfish games) | Etali by turn 2 | 3 | 4 | 6 | win by turn 6 | 10 |
|---|---|---|---|---|---|---|
| before | 11.0% | 31.2% | 47.2% | 65.1% | 24.8% | 54.5% |
| after | 12.9% | 34.1% | 48.3% | 68.1% | 25.9% | 54.5% |

Pod (sisay brigid etali kefka, 2,000 games): Etali 14.8% before, 15.7% after; within noise. The wins are bound by assembling a loop after Etali lands (out by turn 4 in 48% of games, won by turn 4 in 10%), not by casting Etali.

Real-world data (research, 2026-12-16): Etali is mid-tier in cEDH (edhtop16: 1.9% of the meta, 13.8% top-cut conversion; cedhstats: 11.9% Swiss win rate, only 41 entries). So the deck is weaker than Sisay or Kefka, and the sim has gaps on top (below).

## Why it won too little in pods (2026-12-30, full power)

An early Etali won too rarely: 200 traced games of pod 1 had Etali out on turn 2 in 34, and won 7 of them. Reading them found five faults:

- **Food Chain with Etali out needed 3 mana too many.** Exiling Etali to Food Chain gives 8 creature mana, which casts Squee; Etali goes to the command zone and the loop runs. The code never used Etali for it, and did not see Squee in exile.
- **Last Chance off a flip was cast and lost the game** (4 of the 200 games). Final Fortune the same. Now neither is cast from a flip.
- **Tainted Pact and Demonic Consultation off a flip were skipped.** The primer: "go for Food Chain". Our library has no name twice, so they find a loop piece (Consultation loses the library when the piece is in the top six).
- **Clone spells waited in hand for Dualcaster Mage.** Each copy of Etali flips four more cards.
- **Mox Diamond was cast with no land to discard**, which used up the one spell Deafening Silence allows while Food Chain sat in hand.

| 1,000 games a pod, the same seeds | bluefarm, brigid, sisay | gale, kefka, bluefarm | gale, witherbloom, sisay | witherbloom, kefka, brigid | All four |
|---|---|---|---|---|---|
| before | 15.3% | 18.3% | 17.4% | 19.9% | 17.7% |
| loop, Last Chance, the two exile tutors | 16.7% | 20.7% | 20.2% | 22.1% | 19.9% |
| and every clone spell may copy Etali | 16.9% | 21.7% | 22.0% | 23.3% | 21.0% |
| and Mox Diamond, a spare clone with Dualcaster Mage in hand | 17.3% | 21.5% | 21.9% | 24.2% | 21.2% |
| and no loop under Drannith Magistrate (in the deck) | 16.8% | 21.5% | 21.9% | 24.0% | **21.1%** |

On new seeds (600 games a pod): 17.6 -> 20.8%.

(gale is gale-haunted-undying.) Not yet looked at: a shock land entered tapped when paying 2 life would have cast Squee (seed 21, round 4); 78 of the 200 games ended without Etali ever cast.

## Open (Etali is done for now, Pontus 2026-12-12)

- Speed: task 4 in the main `PLAN.md` (Pontus 2026-12-17: 13-15% in the cEDH pod is too low for a turbo deck; investigate the AI first).
- Stolen cards still not cast: Necropotence (replaces our draw step) and Sphinx of the Second Sun (an extra untap, upkeep and draw step). Removal skipped until it has an answer-table entry for its pod use: Abrupt Decay, Cyclonic Rift, Legolas's Quick Reflexes, Redirect Lightning, Sink into Stupor, Deflecting Swat.
- Underworld Breach's escape: done 2026-12-19 (the Breach and Wheel loop).
- Grim Monolith's {4} untap is not modelled: it matters only with Power Artifact, Zirda or Rings of Brighthearth (none in these decks).
- A stolen counterspell is never cast on an opponent's spell (no stack in our turn), and An Offer You Can't Refuse or Swan Song never counter a spell from our hand.
- (2026-12-16) The gap between Etali landing and a win: trace games with Etali out by turn 4 and no win by turn 7, and count what is missing (Food Chain, Squee, mana for Squee, a tutor held or aimed wrong).
- (2026-12-16) Pod: Etali's win attempts are stopped most often (27-32%, the others 5-12%); trace what answered them and whether protection or mana went unused. Etali's worst seat is seat 1 (about 11.7%), where real data has it best.
- (2026-12-16) The mulligan: re-test the primer's strict rule in the pod (rejected on goldfish numbers only); seed 11 kept a one-lander. Done 2026-12-19 with the line mulligan: worse in the pod too.
- (2026-12-16) A goldfish crash, "not in list: Arcane Signet" (seeds 635, 983, 2927 in batch runs, not under --trace) in counterOurOwnSpellsForValue -> castAndCounterOurOwnSpell. Fixed the same day: in a planner copy an entry's card had left exile some other way; the pairs now come only from entries still in exile (isInItsOwnersExile). How the card left exile without its entry is not found.
- (2026-12-16) Cursed Mirror and Chandra, Flameshaper copying Etali; Metamorphosis on Etali itself; Underworld Breach as a value engine (the research: not a win in Etali).
