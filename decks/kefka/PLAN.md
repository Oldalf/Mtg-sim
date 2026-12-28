# Kefka, Court Mage (cEDH): deck plan

A friend's bracket 5 Izzet-Dimir-Rakdos (UBR) combo deck, pod-only (no goldfish tuning, no swap proposals, no mulligan study, no regress baseline). Commander: Kefka, Court Mage // Kefka, Ruler of Ruin. Light path of `.claude/skills/add-deck` section 10; scope agreed with Pontus on 2026-12-09: the commander and the main combo, a fixing-up pass later.

## Files

- `decklist.txt`: the Archidekt export as given.
- `index.ts`, `config.ts`: the deck object (`max_turn` 10, pod needs every other player dead).
- `cards.ts`: names, `VALUE`, `HOLD` (cards never cast), the combo pieces, tutors and counterspells.
- `game.ts`: `KefkaGame` (extends `CreatureDeckGame`): the combo helpers, `tutorTarget`, `discardValue`, `winAttempt`, `podLose`, `podClose`.
- `candidates.ts`: what the AI may do now.
- `gifts-piles.ts`, `gifts-line.ts`, `gifts-before-our-turn.ts`: Gifts Ungiven (its piles, in the line search, in the opponents' end step).
- Engine, shared with Blue Farm: `engine/game/breach-loop.ts` (win line 2: Underworld Breach, Lion's Eye Diamond, Brain Freeze) and `engine/game/win-line-deck.ts` (the search for this turn's winning line).
- `primer.md`: Pontus's quick primer.
- `tests/kefka.test.ts`: one check per card rule.
- Engine: `engine/card-rules/discard-draws.ts` (Kefka), `engine/card-rules/library-combo.ts` (Thassa's Oracle, Demonic Consultation, Tainted Pact, Mystical Tutor, Gamble, Underworld Breach, Brain Freeze), `engine/game/alternative-casts.ts` (Breach's escape: `castWithBreachEscape`), storm in `engine/game/casting.ts`, Harmonic Prodigy in `engine/game/trigger-doublers.ts`.

## How the deck wins (`primer.md`: Pontus's quick primer, 2026-12-13)

Kefka makes every player discard each time he enters or attacks and draws us a card per card type discarded: opponents' hands shrink, we stay ahead. Win line 1: Demonic Consultation or Tainted Pact exiles the library, then Thassa's Oracle wins. Win line 2: Underworld Breach + Lion's Eye Diamond + Brain Freeze. Win line 3: Vivi Ornitier pings with every noncreature spell. Tutors (Demonic, Vampiric, Imperial Seal, Diabolic Intent, Gifts, Lim-Dul's Vault) fetch the missing combo piece first, protection second. Free counters back the win up.

## Simulation rules

- The win: Thassa's Oracle with devotion to blue at least the cards in the library ("you win the game", the whole game, not only the goldfish opponents). Otherwise every other player dead (`win_dead = players - 1`).
- Demonic Consultation: the AI names a card that is not in the library, so the whole library is exiled. Tainted Pact: in a singleton deck nothing repeats and the AI never keeps a card, so everything is exiled. Both only after Thassa's Oracle is in hand (see below).
- Kefka's trigger: we discard first (the card we want least; combo pieces never), then each living opponent discards one card; we draw one card per distinct card type (artifact, creature, enchantment, instant, land, planeswalker, sorcery...). In a pod the opponents' discards are real (their own choice). Against a goldfish opponent, which has no hand, the discard is a card of a random type drawn with the game's rng from a plain table of 38 typical cards (15 land, 9 creature, 4 instant, 3 sorcery, 3 artifact, 2 enchantment, 1 planeswalker, 1 artifact creature): deterministic per seed. Harmonic Prodigy makes the trigger happen twice (enter and attack).
- Kefka's {8}: transforms him (5/7; whenever an opponent loses life on our turn we draw that many cards, mandatory). The AI uses it in main phase 2 only with 8 spare mana and at least 50 cards left in the library (the draw can deck us). The sacrifice (each opponent sacrifices a permanent) is not modelled.
- The kill order: one candidate casts the exiler and then Thassa's Oracle, planned with the mana for both ({B}{U}{U} or {1}{B}{U}{U}; rituals and rocks may help to pay). Oracle alone is cast when its devotion (its own {U}{U} too) covers the library. It goes as soon as it can, in a pod too (task 2 part d: waiting for the opponents' hands to shrink won less).
- A pod answers the win at the declaration: `winAttempt()` names Thassa's Oracle as the spell to counter (removal does nothing: the trigger is already on the stack), backup = the counterspells we can still cast. A countered Oracle goes to the graveyard, the library stays exiled and we are decked at our next draw (that is the real risk of the line). A counter aimed at Consultation or Pact is not modelled separately.
- Tutors: `tutorTarget` takes Thassa's Oracle if missing, then the cheaper exiler (also when the search can't find the Oracle: Mystical Tutor), then a counterspell if we hold none. Gamble is cast only from 5 cards in hand, Gamble counted (its random discard can hit the card found).
- Gifts Ungiven (`gifts-piles.ts`): the opponent bins the two of four cards we want most. Without a win in sight the pile is one exiler at most (the other stays in the library) and tutors, never Thassa's Oracle without Underworld Breach. Of one or two cards the opponent has no choice: both go to our graveyard. For a win see "Gifts Ungiven for a win".
- Reanimate: with Thassa's Oracle in our graveyard (binned, discarded), the exiler and then Reanimate on the Oracle wins (its enter trigger); Reanimate is kept for that and never discarded. A pod counters Reanimate then.
- The One Ring: tapped to draw until 4 burden counters (as Etali).
- The rituals (Dark Ritual, Cabal Ritual, Rite of Flame) are the engine's: cast only when they pay for a better play (Rite of Flame joined the engine's rituals).
- Win line 2 (`breach-loop.ts`): with Underworld Breach (cast as part of the line), Lion's Eye Diamond and Brain Freeze in hand, out or in the graveyard: Brain Freeze (from hand, else escaped for {1}{U} and three cards), Lion's Eye Diamond (cast, or escaped for {0}) sacrificed for three blue mana (our hand is discarded), round after round: one mana up each round, storm two more. Brain Freeze mills us while Thassa's Oracle can be reached, then the Oracle (hand, else escaped for {U}{U}) wins; otherwise the copies mill the opponents out (a win: they are out). Escape never exiles the loop's pieces or the Oracle. The line is played only when a copy of the game wins with it; when milling us would deck us (a draw on our turn: Kefka, Ruler of Ruin with Vivi's pings) it mills the opponents instead. A pod counters the spell that brought the Oracle in, or Brain Freeze for a mill (no counterspells left as backup: the Diamond discarded them).
- With Underworld Breach in hand or out, an Oracle in the graveyard still counts (escape), and Gifts Ungiven may offer it. Tutors take the Breach loop's last missing piece when the Oracle line misses both pieces.
- The planner's score (`positionValue`) adds 60 for each combo piece held (Thassa's Oracle or Reanimate for it, an exiler), so it tutors before it develops.
- `podClose()`: 0.4 for each combo piece in hand (the others see it coming).

## How the AI plays

Commander first (score 95), then the combo (100), tutors for a missing piece (85), the rest of the hand by `VALUE`. Reanimation only with a creature in the graveyard. Counterspells, removal and the unmodelled cards are in `HOLD` (counterspells are used by the pod's answers).

## Not modelled (played generically, or never cast)

- Played generically (as a permanent or spell with no effect beyond its type and cost, so a body, a rock by its text, or nothing): Badlands and the other dual lands (read from their text), Cavern of Souls (no uncounterable Kefka), Defense Grid, Opposition Agent (a 3/2 body), Displacer Kitten (no blink), Grim Monolith, Mystic Remora and Rhystic Study (the engine's pod triggers), Professional Face-Breaker, Talisman of Creativity, The One Ring (no protection), Faerie Mastermind, Ragavan, Valley Floodcaller, Wishclaw Talisman.
- Never cast (`HOLD`): Underworld Breach, Lion's Eye Diamond, Brain Freeze outside win line 2's loop, Mockingbird (cast only by the Oracle combo to copy a spent Thassa's Oracle), Phantasmal Image (nothing to copy), Imposter Mech (cast in a pod only, to copy an opponent's creature with an enter trigger), Final Fortune (cast by the engine only when the extra turn wins on every copy: engine/game/extra-turns.ts), and the interaction (counterspells, removal, protection), which the pod uses as answers.
- Left for the fixing-up pass: win line 3 (Vivi damage with the Breach loop), Lion's Eye Diamond as plain fast mana, copying or blinking Thassa's Oracle (Kitten, Image; Mockingbird done), stax (Opposition Agent, Defense Grid), Cavern of Souls for Kefka, Kefka's {8} sacrifice, the politics.
- Scryfall's keyword list gives the front face of Kefka Flying; only the back face has it.

## First results (full power, seeded)

- Goldfish (3 opponents, 200 games, `node dist/sim.js kefka -n 200`): win by turn 5 21.5%, turn 7 48%, turn 10 80%, average 6.8.
- Pod with 3 goldfish decks (`pod kefka goldfish goldfish goldfish --set pod_race=true -n 300`): Kefka wins 90.0%, average round 7.5, 79% by round 10.
- Pod `kefka sisay gale meren -n 200`: Kefka 26.0%, Sisay 48.5%, Gale 9.0%, Meren 16.5% (about +/-7 points). Kefka is out first in 61% of games (killed by life loss and attacks); 0.28 win attempts per game, 8.8% of them stopped.

## Task 2 part 1 (2026-12-13): the slow games

Goldfish, 500 games (`npm run sim -- kefka -n 500`), before and after: win by turn 5 23.4% -> 25.2%, turn 6 41.6% -> 45.2%, turn 10 84.6% -> 88.4%, average 6.62 -> 6.55; no win by turn 10 77 -> 58 games (Thassa's Oracle lost: 52 -> 13). Etali (Rite of Flame in the engine's rituals): within noise (500 games, at most 0.2 points).

What the slow games showed: the turns go to gathering the two pieces (in 131 of the wins both were held the turn before); the colours (fast mana is colourless, the combo wants {B}{U}{U}) hold a few games a turn or two. Tried and dropped (2,000 games, within noise): a mulligan rule (3+ sources with a tutor, a piece or an engine), Kefka cast below a tutor for a missing piece. What is left is the win lines and engines the deck does not have yet (parts 2 and 3).

## Task 2 part 2 (2026-12-13): Underworld Breach

Goldfish 500 games: win by turn 6 45.2% -> 47.2%, turn 10 88.4% -> 91.6%, average 6.55 -> 6.51; the Breach loop wins 48 of 500 games (all with the Oracle). Pod `kefka sisay etali brigid -n 400` (same seeds), before / after: Kefka 23.0% -> 22.8%, Sisay 47.0% -> 47.0%, Etali 15.5% -> 16.0%, Brigid 13.0% -> 12.8% (noise). Etali's goldfish IDENTICAL (its own Breach still held). In the pod Kefka is out first in 65% of games (life 74%: attacks): it dies before it combos, the next thing to look at (part d).

## Task 2 part 4 (2026-12-13): Kefka in the pod

Pod `kefka sisay etali brigid`, 1,000 games, Kefka's wins by how long it waited for the opponents' hands before the combo (without a counterspell of its own): wait while an opponent holds more than 1 card (before) 22.9% (average round 5.96), more than 3 23.9%, more than 5 24.5%, never 25.0% (5.57); noise about 3 points. The opponents stop 9% of the attempts. The wait is gone (400 games: 22.8% -> 26.8%); a pod with more counterspells (Blue Farm) may want it back.

What the pod logs showed:
- "Out first" (65%) is mostly not Kefka dying early: when Sisay's Mount Doom loop kills the table at once, the first player listed counts as out first. Kefka goes out alone before the game ends in about 36 of 400 games (9%). Fixed: "out first" now counts only a player out in a round before the game ended (Kefka about 5-8%).
- Sisay wins 43-46%; its kill is an ability loop (Mount Doom, Emiel), so Kefka's counterspells can't answer it; only its removal (Snap, Chain of Vapor) or countering the setup creatures could. Done (Pontus, 2026-12-13): each cEDH deck names its combo pieces (`podComboPieces`), +50 counter weight (`engine/game/game.ts`). Pod 1,000 games, bonus 0 -> 50: Brigid's pieces countered 0.05 -> 0.14 a game (its stopped attempts 24% -> 15%), Kefka 25.0 -> 25.0%, Sisay 44.2 -> 45.9%, Etali 15.6 -> 15.8%, Brigid 14.4 -> 12.4% (0, 30, 50, 70 all within noise). Sisay's pieces come in by Sisay's ability (not cast), so counterspells can't stop them; Sisay herself as a piece did nothing (she is cast again from the command zone).

## Task 2 part 3 (2026-12-13): Vivi Ornitier, Necropotence, Storm-Kiln Artist and Samut

- Vivi Ornitier (engine, `cast-triggers.ts`): {0} makes X mana of {U} and/or {R} (X her power), in our turn, once a turn (counted in the permanent's `usesThisTurn`, reset at cleanup; she is not tapped), the turn she enters too; the payment uses her last. A new mana kind, 'UR*3' (`colourCombinationKind`), so she never pays {B}. Her ping already counted, also for spells escaped with Breach (win line 3 needs nothing more). Goldfish 500: by turn 10 91.6% -> 92.6%, average 6.51 -> 6.53 (noise). Pod `kefka sisay etali brigid -n 1000`: Kefka 25.0% -> 25.5%, Sisay 45.9% -> 45.8%, Etali 15.8% -> 15.9%, Brigid 12.4% -> 11.9% (noise). Azula plays her too.
- Necropotence (engine, `life-loss.ts`): no draw step; a discarded card is exiled (every discard path, now through `discardedCardTriggers`; Windfall, Wheel of Fortune and Lion's Eye Diamond share `discardHand`); at the end of our turn it pays life for a hand of seven, keeping 10 life (`lifeToPayForNecropotence`), the cards coming at the end step before the cleanup. Out of `HOLD`. Goldfish 500: by turn 10 92.6% -> 92.6%, average 6.53 -> 6.52. Pod 1,000 by the life kept: 10: Kefka 25.7%, 20: 25.9%, 30: 25.0% (all noise; 10 kept).
- Storm-Kiln Artist: already the engine's (`spell-copies.ts`): a Treasure for each instant or sorcery cast or copied, Brain Freeze escaped in the Breach loop too. Nothing to add.
- Samut, Tyrant of Naktamun (engine, `permanents.ts`; split second in ENGINE.md): our instants and sorceries have split second, so Demonic Consultation, Tainted Pact, Reanimate and Brain Freeze can't be countered, at the cast or in the win attempt; the Oracle (a creature) still can. In `VALUE` (72) and known. Goldfish 500: by turn 10 92.0% -> 91.4%, average 6.50 -> 6.50 (noise). Pod `kefka sisay etali brigid -n 1000`: Kefka 26.0% -> 25.9%: these three hold few counterspells (Kefka's spells countered 0.00 a game either way), so it matters against blue tables (task 6).

## The line search (2026-12-28)

Kefka chose one card at a time. It now has Blue Farm's search (`win-line.ts`: mana, tutors to hand, Underworld Breach with escaped tutors), Beseech the Mirror bargained (`bargained-beseech.ts`) and Vampiric or Mystical Tutor in the upkeep for a win this turn (`upkeep-tutor.ts`). For Kefka the search also finds Reanimate for a binned Thassa's Oracle, puts out Grim Monolith and knows when Vivi's mana is used. Wishclaw Talisman is cast and activated at once as a tutor (it was only a permanent).

| Kefka's wins, 1,000 pods each | `bluefarm brigid kefka sisay` | `kefka etali brigid sisay` |
|---|---|---|
| before (seeds 1001-2000) | 16.8% | 20.7% |
| line search and Beseech | 18.7% | 23.0% |
| and the upkeep tutor | 19.2% | 23.1% |
| and Wishclaw as a tutor (in the deck) | 19.8% (+3.0 +/- 0.8) | 23.6% (+2.9 +/- 0.8) |
| seeds 2001-3000, before -> in the deck | 18.3 -> 19.3% (+1.0 +/- 0.7) | 25.3 -> 27.6% (+2.3 +/- 0.7) |

- A line found was won in about 77% of the tries; the rest were stopped by an opponent or by a tax the search can't foresee.

## Gifts Ungiven for a win (2026-12-28)

- The ordinary pile offered both exilers and the opponent binned both. Now one exiler and tutors.
- In the line search (`gifts-line.ts`), from hand, escaped or cast by Beseech the Mirror: with Breach the missing loop pieces (alone, or with two cheap spells); Thassa's Oracle for Reanimate; an exiler and tutors. Played only when every way to split the pile wins.
- At the end of the opponents' turns (`gifts-before-our-turn.ts`, `opponents_end_step`), when it wins next turn whatever we draw; its four mana is kept.
- Tutors find Gifts for Breach, and Breach for Gifts, when both win lines miss two pieces or more. Gifts is discarded last but for the combo pieces.

| Kefka's wins | `bluefarm brigid kefka sisay` | `kefka etali brigid sisay` |
|---|---|---|
| Gifts drawn on turn 3 (600 pods), before | 16.2% | 21.2% |
| the pile | 23.3% | 28.8% |
| and the line search | 24.2% | 30.3% |
| and the end step | 24.7% | 31.3% |
| and the tutors | 25.8% | 32.7% |
| and the discard value | 26.3% | 33.5% |
| normal pods, seeds 1001-2000, before -> all | 19.8 -> 21.2% (+1.4 +/- 0.6) | 23.6 -> 26.8% (+3.2 +/- 0.7) |
| seeds 3001-4000 | 19.8 -> 21.9% (+2.1 +/- 0.6) | 22.7 -> 25.6% (+2.9 +/- 0.7) |

- Kefka cast Gifts in 7% of its games before, one time in seven with Breach in hand or out.

## Open

What the primer adds for the rest of task 2 (2026-12-13):

- (b) Underworld Breach gives every nonland card in the graveyard escape, Thassa's Oracle too: with Breach out (or findable) a binned Oracle is still a piece. Brain Freeze mills opponents out with the loop, or mills us for the Oracle.
- (c) Vivi Ornitier taps for {U} or {R} equal to its power and pings with each noncreature spell (line 3 with the Breach loop); Storm-Kiln Artist's Treasures; Samut gives instants and sorceries split second (a pod can't counter the exiler, only the Oracle); Necropotence.
- The mulligan: the primer keeps fast mana with a draw engine and protection, and goes down to 5 for a turn-2 Kefka. The tutor rule tried in (a) did nothing; a "Kefka on turn 2" rule (mana by turn 2, as Etali's) is worth one try, mostly for the pod (Kefka early is the grind plan, not the fastest goldfish).
- The pod: Kefka early strips hands before the combo (`isSafeToGoForTheCombo` already waits for that); Cavern of Souls makes him uncounterable.

- The fixing-up pass above, and a look at when the AI should wait for backup.
