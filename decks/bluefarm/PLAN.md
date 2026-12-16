# Blue Farm (Tymna the Weaver + Kraum, Ludevic's Opus): deck plan

A cEDH turbo / midrange deck (bracket 5), Kinnan's player's deck from 2026-12-16 on: Tremnek's public tournament list. Pod-only (the `/add-deck` light path); root PLAN.md task 10.

## Files

- `decklist.txt`: the list as given. `primer.md`: Tremnek's primer, trimmed (no changelog, results or exclusions).
- `cards.ts`: names, VALUE, HOLD, the tutors and counterspells. `game.ts`: the tutor targets. `candidates.ts`: what the AI may do now.
- `tests/bluefarm.test.ts`: Tymna, the tutor targets, the Oracle win.
- The combo is the engine's: `engine/game/oracle-combo-deck.ts` (shared with Kefka) and `engine/game/breach-loop.ts`. Tymna: `engine/card-rules/attack-triggers.ts`; Kraum: `engine/card-rules/opponent-spell-triggers.ts`.

## How the deck wins (the primer, 2026-12-16)

Turbo first (rituals, fast mana, tutors, one-card wins), a midrange draw-engine game as backup. Win lines: Underworld Breach + Lion's Eye Diamond + Brain Freeze (the centrepiece), then Thassa's Oracle or milling the table; Thassa's Oracle + Demonic Consultation / Tainted Pact; one-card wins (Ad Nauseam, Necropotence, Intuition, a to-hand tutor with Breach).

## Simulation rules (2026-12-16)

- The win: Thassa's Oracle with an empty library, or the Breach loop milling every opponent (as Kefka). A pod: every other player out.
- Second measure: the first opponent dead (rarely; the deck wins by combo).
- Combat: the engine's goldfish combat; Tymna draws one card per opponent dealt combat damage (paid while our life stays at 10 or more), once a turn.
- Opponents: goldfish do nothing; in a pod the other decks play and answer.

## How the AI plays

- Commanders first, then the combo whenever a copy of the game wins with it, then tutors (85 while a piece is missing), then the hand by VALUE.
- Tutors: a missing piece of the line with fewer pieces missing (Breach line on a tie), else a counterspell if none is held, else the best card.
- Ad Nauseam only with 2 mana spare; Wheel of Fortune from a hand of 2 or fewer; Mox Diamond only with a land to discard; Gamble from a hand of 5 or more; Diabolic Intent never sacrifices a commander.

## First results (2026-12-16)

- Goldfish (3,000 games): win by turn 4 / 6 / 8 / 10: 6.9 / 25.1 / 44.5 / 60.9%. Pod race against goldfish (300): 56.3% by round 10, as goldfish.
- Pod `sisay brigid etali bluefarm` (500 games, noise about 4 points): Sisay 39.2, Brigid 27.8, Etali 15.0, Blue Farm 17.6%; Blue Farm's average win turn 5.4, out first 9.2%, win attempts stopped 11.5%.

## Not modelled (held, or played by type and cost)

- Held: Rain of Filth, Culling the Weak, Silence, Borne Upon a Wind, Sevinne's Reclamation, Intuition, Mnemonic Betrayal, Flare of Duplication, Mockingbird, Final Fortune, Last Chance, Deflecting Swat, Snapback, Hexing Squelcher (the pod casts the counters and bounce as answers where answers.ts has them).
- By type: Necrodominance, Gleaming Splendor, Rograkh (a free body), Birgi's Harnfel, Cavern of Souls' uncounterable creature.

## Open (task 10 parts e and f)

- Necropotence / Necrodominance as the primer's one-card wins (pay most life with 2+ mana left, then the combo); Intuition's pile into the Breach loop; Culling the Weak and Rain of Filth as mana toward a win; Wishclaw's search.
- The pod: protection cast before going off (Grand Abolisher, Voice of Victory, Silence, Samut), 5c re-scoped; task 6's pods with Blue Farm in Kinnan's seat at 2,000 games.
