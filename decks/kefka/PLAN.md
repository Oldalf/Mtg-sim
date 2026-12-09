# Kefka, Court Mage (cEDH): deck plan

A friend's bracket 5 Izzet-Dimir-Rakdos (UBR) combo deck, pod-only (no goldfish tuning, no swap proposals, no mulligan study, no regress baseline). Commander: Kefka, Court Mage // Kefka, Ruler of Ruin. Light path of `.claude/skills/add-deck` section 10; scope agreed with Pontus on 2026-12-09: the commander and the main combo, a fixing-up pass later.

## Files

- `decklist.txt`: the Archidekt export as given.
- `index.ts`, `config.ts`: the deck object (`max_turn` 10, pod needs every other player dead).
- `cards.ts`: names, `VALUE`, `HOLD` (cards never cast), the combo pieces, tutors and counterspells.
- `game.ts`: `KefkaGame` (extends `CreatureDeckGame`): the combo helpers, `tutorTarget`, `discardValue`, `winAttempt`, `podLose`, `podClose`.
- `candidates.ts`: what the AI may do now.
- `tests/kefka.test.ts`: one check per card rule.
- Engine: `engine/card-rules/discard-draws.ts` (Kefka), `engine/card-rules/library-combo.ts` (Thassa's Oracle, Demonic Consultation, Tainted Pact, Mystical Tutor, Gamble), Harmonic Prodigy in `engine/game/trigger-doublers.ts`.

## How the deck wins (Pontus's friend's primer, 2026-12-09)

Kefka makes every player discard each time he enters or attacks and draws us a card per card type discarded: opponents' hands shrink, we stay ahead. Win line 1: Demonic Consultation or Tainted Pact exiles the library, then Thassa's Oracle wins. Win line 2: Underworld Breach + Lion's Eye Diamond + Brain Freeze. Win line 3: Vivi Ornitier pings with every noncreature spell. Tutors (Demonic, Vampiric, Imperial Seal, Diabolic Intent, Gifts, Lim-Dul's Vault) fetch the missing combo piece first, protection second. Free counters back the win up.

## Simulation rules

- The win: Thassa's Oracle with devotion to blue at least the cards in the library ("you win the game", the whole game, not only the goldfish opponents). Otherwise every other player dead (`win_dead = players - 1`).
- Demonic Consultation: the AI names a card that is not in the library, so the whole library is exiled. Tainted Pact: in a singleton deck nothing repeats and the AI never keeps a card, so everything is exiled. Both only after Thassa's Oracle is in hand (see below).
- Kefka's trigger: we discard first (the card we want least; combo pieces never), then each living opponent discards one card; we draw one card per distinct card type (artifact, creature, enchantment, instant, land, planeswalker, sorcery...). In a pod the opponents' discards are real (their own choice). Against a goldfish opponent, which has no hand, the discard is a card of a random type drawn with the game's rng from a plain table of 38 typical cards (15 land, 9 creature, 4 instant, 3 sorcery, 3 artifact, 2 enchantment, 1 planeswalker, 1 artifact creature): deterministic per seed. Harmonic Prodigy makes the trigger happen twice (enter and attack).
- Kefka's {8}: transforms him (5/7; whenever an opponent loses life on our turn we draw that many cards, mandatory). The AI uses it in main phase 2 only with 8 spare mana and at least 50 cards left in the library (the draw can deck us). The sacrifice (each opponent sacrifices a permanent) is not modelled.
- The kill order: one candidate casts the exiler and then Thassa's Oracle, planned with the mana for both ({B}{U}{U} or {1}{B}{U}{U}; rituals and rocks may help to pay). Oracle alone is cast when its devotion (its own {U}{U} too) covers the library. A pod only goes for it when we hold a counterspell we can pay for, or no opponent holds more than one card (Kefka strips them); a goldfish game always goes.
- A pod answers the win at the declaration: `winAttempt()` names Thassa's Oracle as the spell to counter (removal does nothing: the trigger is already on the stack), backup = the counterspells we can still cast. A countered Oracle goes to the graveyard, the library stays exiled and we are decked at our next draw (that is the real risk of the line). A counter aimed at Consultation or Pact is not modelled separately.
- Tutors: `tutorTarget` takes Thassa's Oracle if missing, then the cheaper exiler, then a counterspell if we hold none. Gamble is cast with a piece in hand only from 5 cards in hand (its discard is random).
- `podClose()`: 0.4 for each combo piece in hand (the others see it coming).

## How the AI plays

Commander first (score 95), then the combo (100), tutors for a missing piece (85), the rest of the hand by `VALUE`. Reanimation only with a creature in the graveyard. Counterspells, removal and the unmodelled cards are in `HOLD` (counterspells are used by the pod's answers).

## Not modelled (played generically, or never cast)

- Played generically (as a permanent or spell with no effect beyond its type and cost, so a body, a rock by its text, or nothing): Badlands and the other dual lands (read from their text), Cavern of Souls (no uncounterable Kefka), Defense Grid, Opposition Agent (a 3/2 body), Displacer Kitten (no blink), Gitaxian Probe (no draw), Grim Monolith, Mystic Remora and Rhystic Study (the engine's pod triggers), Professional Face-Breaker, Samut, Talisman of Creativity, The One Ring (no protection, no draw), Vivi Ornitier (no pings, no mana), Storm-Kiln Artist (no Treasures from spells beyond the engine), Faerie Mastermind, Ragavan, Valley Floodcaller, Wishclaw Talisman.
- Never cast (`HOLD`): Underworld Breach, Lion's Eye Diamond, Brain Freeze (win line 2), Necropotence, Rite of Flame, Mockingbird, Phantasmal Image, Imposter Mech (copies with nothing to copy), Final Fortune, and the interaction (counterspells, removal, protection), which the pod uses as answers.
- Left for the fixing-up pass: win lines 2 and 3 (Breach + LED + Brain Freeze, Vivi damage), copying or blinking Thassa's Oracle (Kitten, Mockingbird, Image, Mech), stax (Opposition Agent, Defense Grid), Cavern of Souls for Kefka, Kefka's {8} sacrifice, the politics.
- Scryfall's keyword list gives the front face of Kefka Flying; only the back face has it.

## First results (full power, seeded)

- Goldfish (3 opponents, 200 games, `node dist/sim.js kefka -n 200`): win by turn 5 21.5%, turn 7 48%, turn 10 80%, average 6.8.
- Pod with 3 goldfish decks (`pod kefka goldfish goldfish goldfish --set pod_race=true -n 300`): Kefka wins 90.0%, average round 7.5, 79% by round 10.
- Pod `kefka sisay gale meren -n 200`: Kefka 26.0%, Sisay 48.5%, Gale 9.0%, Meren 16.5% (about +/-7 points). Kefka is out first in 61% of games (killed by life loss and attacks); 0.28 win attempts per game, 8.8% of them stopped.

## Open

- The fixing-up pass above, and a look at when the AI should wait for backup.
