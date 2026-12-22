# Sam & Frodo: deck plan

Abzan tokens / aristocrats, bracket 2–3. Wins by draining: tokens and Foods are created and sacrificed, and drain payoffs (Mirkwood Bats, Marionette Apprentice and Master, Popular Egotist, Susurian Voidborn, Sanguine Bond, Gollum) turn that into life loss. Run it with `npm run sim -- samfrodo` (see the root README). The phases of the project are in the root `ROADMAP.md` (this is phase 2).

## Files

- `cards.ts`: the card names and facts about them. `game.ts`: `SamFrodoGame` (state, its choices for the engine's card rules, sacrifice values, mana, turn steps, the order of the triggers). `triggers.ts`: Farmer Cotton's enter trigger and the death loop (Susurian Voidborn). The other cards' rules are in the engine (`engine/card-rules/tokens-and-life-gain.ts`, `landfall.ts`; U1b step 2, 2026-11-26). `candidates.ts`: what the AI may do now, with a score. `actions.ts`: helpers for the candidates (what life gain is worth, the spare Foods, Gilded Goose's Food, Farmer Cotton). Farmer Cotton is an engine card rule, cast with `castPermanentWithX` (IDENTICAL). Sam's Food at the beginning of combat is an engine card rule (`onBeginningOfCombat`; the phase is marked in `onEnterStep`, IDENTICAL). Every activated ability is an engine card rule (U1b step 5a, 2026-11-29), and so are the mana of Gilded Goose (it eats a Food), The Notary Hobbits and Pristine Talisman (1 life). Gilded Goose now taps before its {1}{G} is paid, so it can't pay for its own Food: 5 of 600 regress seeds changed, 4,000 games win by turn 10 73.5 → 73.6%; the baseline was re-recorded. The others: Witch's Oven, Umbral Collar Zealot, Lobelia, Trading Post, Idol of Oblivion, Savvy Hunter, Shire Terrace and the Food ('eat') and Clue ('draw') tokens in `engine/card-rules/abilities.ts`; Peregrin Took, Pippin, Nuka-Cola, Dawn of Hope and Sam's {1} off a Food's ability in `tokens-and-life-gain.ts`; Cauldron Familiar's return (its graveyard ability). The deck picks when and what they sacrifice (`chosen`), and the card Trading Post discards (`cardToDiscardFor`). Three rule fixes came with the rest (2026-11-29): Shire Terrace and a Food tap before their mana is paid (the Terrace no longer pays its own {1}), and the Food that Peregrin Took or Tippy-Toe adds to Nuka-Cola's tapped Treasure enters untapped. 4,000 games on the same seeds: win by turn 9 / 10 / 11 46.0 / 73.8 / 90.7% before, 45.7 / 73.5 / 90.6% after, average turn 9.67 → 9.68; the pod (Gale, Meren, Sam & Frodo, Aesi, Edgar, 400 games): Sam & Frodo 13.8% before and after. `combat.ts`: goldfish combat, pod combat, the all-in attack. `index.ts`: deck registration and --diag / --hands measures. `mulligan.ts`, `config.ts`, `tests/`.

## How the deck wins (Pontus, 2026-11-05)

- Drain with the drain cards: on tokens or creatures created or sacrificed, or with life gain through Gollum (and Sanguine Bond).
- Attacks: generally only Gollum (for its end-step trigger) and Frodo (for the Ring and the card draw).
- Mechanics to model: tokens, Treasures, Food, life gain, the Ring tempting you (always Frodo as Ring-bearer), Merry / Pippin partners.

## Simulation rules (agreed 2026-11-05)

- **Opponents:** 3, at 40 life each, tracked separately. **Win: all three at 0.** Second measure: first opponent dead.
- **Single-target drains** ("target opponent loses ...") hit the opponent with the most life, so all three go down together and "each opponent" drains never hit a dead player.
- **Attacks:** Frodo and Gollum only. Gollum always connects (skulk) and hits an opponent he hasn't hit yet, so his end-step drain grows to all three. Frodo connects once the Ring has tempted us (the Ring-bearer can't be blocked by bigger creatures); before attacking, the AI eats a Food (Sam makes one each combat and makes Foods cost {1}) to reach 3 life gained, so the Ring tempts us. Ring level 2: Frodo loots on attack; Frodo draws once tempted twice; level 4: Frodo's hit drains 3 from each opponent. No crackback (the attacks are tiny).
- **All-in:** if attacking with everything kills the whole table (flyers connect, half the ground attackers blocked, biggest first; Pippin's +3/+3 and haste if needed), the AI does it. `--set all_in=false` turns that off.
- **Our life counts** (Night's Whisper, Trading Post's Goat); we start at 40.

## How the cards are played (the main rules in `game.ts`)

- **Token creation** is one event: Peregrin Took and Tippy-Toe add a Food each, then Academy Manufactor turns each Food, Clue or Treasure into one of each (so one Food with all three out = 3 Food, 3 Clue, 3 Treasure). Mirkwood Bats and Rosie Cotton trigger per token; Belladonna Took, Merry (once a turn), Mentor of the Meek, Prosperous Innkeeper trigger as they enter.
- **Sacrifice and death:** Bats (tokens), Egotist (any permanent), Apprentice (creature or artifact), Master (artifacts, drains its power; fabricate goes on Master as counters), Voidborn, Rapacious Guest. Food sacrifices also trigger Nuka-Cola, Rapacious Guest, Unlucky Cabbage Merchant and Elanor.
- **Life gain:** Sanguine Bond, Prize Pig (untaps), Cat Collector, Dawn of Hope and Well of Lost Dreams (paid outside the first main phase), Gollum, The Gaffer, Tippy-Toe, Gwaihir.
- **Mana:** Treasures are sacrificed when used, Gilded Goose eats a Food, Pristine Talisman gains 1, The Notary Hobbits tap for {C} per Halfling, Chromatic Lantern makes lands any colour, two-colour lands only make their two colours, snarls enter untapped when you can reveal a matching basic.
- **Partner with:** Merry and Pippin fetch each other from the library when cast.
- **Sacrifice outlets:** Umbral Collar Zealot sacrifices spare tokens worth 3+ drain in the second main phase. Witch's Oven eats Cauldron Familiar (which comes back for a Food) or a spare token. Lobelia sacrifices a spare artifact for 2 each. Trading Post draws for a spare artifact, or turns dead removal into 4 life with Bond / Gollum out. Spare = all tokens except a Food for Cauldron Familiar and one for Frodo when Sam isn't out, and two Treasures before turn 7.
- **Foods are eaten** (3 life) for Frodo before combat, and in the second main phase only when something rewards it (Bond, Gollum's hit opponents, The Gaffer / Gwaihir reaching 3, Tippy-Toe, Cat Collector, Dawn of Hope / Well).
- **Removal on our own Rapacious Guest** (from Pontus's log): in the second main phase, once its power is 6+, Swords (we gain its power), Path (we get a basic: landfall), Go for the Throat, Mortify or Anguished Unmaking on it; it drains its power as it leaves. On average no change (68.4 vs 68.5% by turn 10: it needs Guest, Foods and removal together), kept because it's a real line (`own_removal`).
- **Not modelled:** Savvy Hunter's Food when it attacks or blocks, other removal (no targets in a goldfish game; held, discarded first), Supper for Spiders, Lobelia's exiled cards, Voidborn's warp, Ash Barrens' landcycling.
- **Turn planner** is on: it's worth +8 points win by turn 10 (planner off: 59.5%).

## First results (decklist as given, 2026-11-05)

3,000 games: win by turn 9 / 10 / 11 / 12 / 14: **42.1 / 68.5 / 87.0 / 95.9 / 99.4%**, average turn 9.8. First opponent dead by turn 10: 72.9%. The AI never died in 600 games (lowest life at a win: 42).

- About a quarter of the wins end with an all-in attack (average turn 10.5, against 9.8 for drain wins): the slower games, where a big token board finishes it. Without all-in attacks: −1.2 points by turn 10 (noise), so the drains carry the deck.
- 3,000 games take about 50 s with the planner on.

## Card ranking (6,000 games, 2026-11-05)

How many turns sooner the deck wins when you've seen the card by turn 4 (correlation, not proof; noise about ±0.08 turns). Removal isn't judged.

- **Best:** Academy Manufactor (+1.32), Peregrin Took (+0.95), Nuka-Cola Vending Machine (+0.72), The Notary Hobbits (+0.70), Mirkwood Bats (+0.70), Gollum (+0.67), Sol Ring (+0.65), Marionette Apprentice (+0.34), Tippy-Toe (+0.33), Birds of Paradise and Prize Pig (+0.28). The token multipliers are the engine; Bats and Apprentice turn every token into drain.
- **Worst:** Farmer Cotton (−0.51), Mentor of the Meek (−0.33), Unlucky Cabbage Merchant (−0.28), Merry (−0.28 before its partner tutor, −0.16 after), Supper for Spiders (−0.27, dead in a goldfish game), Cultivate (−0.25), Dawn of Hope, Pristine Talisman, Gwaihir, Witch's Oven (−0.22 each), Trading Post (−0.21).
- Farmer Cotton isn't a misplay: holding it for X ≥ 3, 4 or 5 changed nothing beyond noise.
- No cut tests until Pontus has cut ideas.

## Pontus's game 1 (`logs/game1_t8_pippin_alpha.txt`, 2026-11-05)

Turn 8: Pippin's +3/+3 alpha strike, then Path to Exile on his own Rapacious Guest. The AI with the same draws wins on turn 9 in 99% of runs (turn 8: 0.5%), so the real game was a turn ahead.

- Analyzer: tokens read from the log (Food, Treasure, Soldier, ...), the Ring card's counter = temptations, +1/+1 counters carried over. Archidekt doesn't log tokens leaving, so a tapped Food or Treasure counts as sacrificed (`logSacOnTap`); Foods sacrificed without tapping (Pippin, Savvy Hunter) stay on the analyzer's board.
- Looks off in the log (see the reply of 2026-11-05): the loot on the turn-5 attack, the Ring counter not raised on turns 6 and 7, Tippy-Toe's Food on Merry's Soldier and Sam's Food missing on turn 8, Rapacious Guest's counters from Pippin's four Foods, the basic land from Path to Exile.

## Pontus's game 2 (`logs/game2_t9_marionette_master.txt`, 2026-11-23)

The log ends on turn 9 without a win, but by Pontus's count it was won: a huge board with Marionette Master at 7 counters (each artifact that goes to the graveyard drains one opponent for its power; Cats and Goats are not artifacts), more than 12 life to gain on the last turn and Gollum to ping one player. Pontus did not work out the damage exactly (the log has no opponent life). His plan: alternate the Master drains between the opponents, send Gollum at the third, gain life with Foods so Gollum's end-step ping finishes the one it hit.

- Opening hand: Plains x2, Sol Ring, Trading Post, Evolving Wilds, Gilded Goose, Supper for Spiders, Marionette Master (the Master went back to the library and was drawn again on turn 1). Sol Ring on turn 2, Sam, Frodo and Belladonna on turn 3, Cat Collector on turn 4, Marionette Master on turn 6.
- The AI with the same opening hand and draws wins on turn 10 in 99.5% of 200 runs (turn 9: 32%), by an all-in attack for 42 (opponents at 20 / 21 / 21 after the turn-9 attack). Pontus's game was about a turn ahead of that by his own count, as in game 1.
- **There is no kill finder for this deck** (`GameWithoutKillSearch`: the analyzer's "no kill" is always printed), so it could not have found the Master line. The AI itself never aims at the Master drain: it eats a Food only when the life gain is worth something (Sanguine Bond, Gollum, ...), and a Food or Treasure sacrificed for its own sake never counts the Master's power in its score.
- **Master finish** (`drain-finish.ts`, setting `drain_finish`, ON by default since 2026-11-23; `--set drain_finish=0` plays without it; the regress baseline was re-recorded): in main phase 2, if the Master is out, play on a copy: eat every Food (1 mana each with Sam), sacrifice the Treasures, one more artifact into Trading Post, then the end step (Gollum's ping), also with Second Harvest cast first when it is in hand. If either copy wins, do it for real. 6,000 games on the same seeds: win by turn 10 66.5 → 67.4%, by turn 12 95.3 → 95.6%, average turn 9.91 → 9.88, all within noise (about ±1.8). On this log's draws the AI wins by turn 9 in 33.5% of runs (was 32.0%): its board is far smaller than Pontus's was, and the finish needs both artifacts and mana. Tests: "Master finish" in `--test`.
- Pontus's own count for the real game (2026-11-23): the Master's power was raised by making three tokens at a time for Belladonna Took, so each artifact drained about 7; with Second Harvest 6 artifacts (7 with a combat for Sam's Food) = about 49, Gollum 15-16, plus Frodo unblockable, two flyers and the Cats and Goats: over 70 from pings alone, so the game was a kill. Several earlier turns had the same chance. Not modelled: Frodo's damage so far (the log has no opponent life), the Trading Post life gain. A drain finish for the analyzer (so it can say "you had it on turn N") would need the real opponents' life from the player.
- **Belladonna Took's third token** (+1/+1 counter on every creature, how Pontus pumped the Master and the Cats and Goats): tried a score bonus for token makers (Trading Post's Goat, Goose, Nuka-Cola, Pippin, Dawn of Hope) once Belladonna had triggered. 6,000 games: no change at all (67.4% win by turn 10 either way). In 40 traced games the third trigger fired 41 times with Belladonna cast 16 times, the same with and without the bonus: the AI already gets there through Cat Collector, Foods and mana, so the bonus was removed. If a log shows a turn where the AI stops one token short, look at that turn's mana, not the scores.
- Analyzer: no new token names needed (Food, Cat, Goat, Treasure and the Ring were already read from the log).
- Added to the regress (`decklist.txt`, baseline recorded for the new log only; the rest stayed IDENTICAL).

## Opening hands (`--hands`, 6,000 hands; the basis of the MULLIGANS section in `PRIMER.txt`)

3–4 lands are best, 2 and 5–6 fine; 0–1 lands are a mulligan (a one-lander is nearly a turn slower than a fresh 7). Sources for all three colours are worth about 0.4 turns. One of Academy Manufactor, Peregrin Took, Nuka-Cola, The Notary Hobbits, Mirkwood Bats, Gollum or Sol Ring in the opening 7 wins about a turn sooner (Manufactor +1.2, Peregrin +0.9, Bats +0.8).

**Mulligan rule** (`mulligan.ts`): keep 3–4 lands, or 2 / 5–6 lands with a ramp piece, token maker or drain payoff; after the free mulligan 2–6 lands. No measurable change against "keep 2–5 lands" (6,000 games: win by turn 10 67.2% either way); it changes about 2% of games.

**Lands (2026-11-07):** the check lands (Isolated Chapel, Sunpetal Grove, Woodland Cemetery), the battle land (Canopy Vista), the snarls and Fortified Village now enter tapped when their condition fails. Murmuring Bosk is tapped and costs 1 life for {W} or {B} ({G} is free), Brushland costs 1 life for a colour and nothing for {C}. Effect: win by turn 10 / 12 / 14 now 67.2 / 95.5 / 99.3% (was 69.0 / 95.6 / 99.3), average turn 9.88 (was 9.81). The AI with your logged game's draws still wins on turn 9 in 99% of runs.

## Swap test: Agent of the Iron Throne and list B (2026-11-23)

Pontus's request: a solid mid bracket 3 deck, more card draw that is a token payoff, more resilience (Eternal Witness, freed from Meren), the two colourless utility lands out. Base `decklist.txt`, same seeds, default settings, full power. Goldfish 16,000 games a list (noise about ±1.1); pod `samfrodo:<list> gale meren aesi edgar`, 16,000 games (an even share is 20%, noise about ±1).

- **List B** (37 lands): Access Tunnel → Llanowar Wastes, Graypelt Refuge (always tapped) → Caves of Koilos, Rogue's Passage → the draw card, Pristine Talisman → Eternal Witness, Farmer Cotton → Agent of the Iron Throne.
- New rules: Agent of the Iron Throne (each of Sam and Frodo on the battlefield drains 1 from each opponent when an artifact or creature of ours goes to the graveyard), Idol of Oblivion (draws in a turn we created a token; the 10/10 is not modelled), Deadly Dispute (sacrifices the spare token that drains most, never a Treasure; its Treasure goes through `makeTokens`), Eternal Witness's enter trigger (in a pod it prefers held removal). The pain lands play by their text.

| list (price, Scryfall 2026-11-13) | win T10 | win T12 | 1st dead T12 | avg turn | pod win | pod out first |
| --- | --- | --- | --- | --- | --- | --- |
| decklist.txt | 67.9 | 95.5 | 96.2 | 9.87 | 15.1% | 23.4% |
| Agent of the Iron Throne for Farmer Cotton (€0.92) | +5.3 | +1.2 | +1.0 | 9.70 | 16.3% | 22.9% |
| List B with Idol of Oblivion (€3.17) | +6.7 | +1.6 | +1.3 | 9.65 | 16.2% | 23.4% |
| List B with Deadly Dispute (€0.54) | +6.6 | +1.6 | +1.3 | 9.64 | 16.6% | 22.8% |

(Eternal Witness €0.93; Pontus already owns both pain lands. Check Cardmarket before buying.)

- **Agent of the Iron Throne is real** (+5.3 by turn 10 on its own, 4,000 games +5.9): most of list B's gain. Every Food, Treasure and Clue sacrificed with both commanders out is 2 to each opponent.
- **The other four swaps add about +1.4 more** by turn 10 together (beyond noise only just). Idol and Dispute are the same (74.6 vs 74.5): pick by taste.
- **Pod:** about +1 to +1.5 points (15.1 → 16.2–16.6%, at the edge of the noise), still below an even share, out first unchanged. Eternal Witness's value (getting removal back) does not show beyond that. The deck stays mid-pack: no sign of it becoming oppressive.
- Pontus (2026-11-23): list B with Deadly Dispute looks best so far. It is `lists/proposed.txt` (the swaps on the same lines); `decklist.txt` stays the deck as it is built until the cards are in hand.
- The fixed-seed pod report (`regress_baseline/pod.txt`) was re-recorded with this work: it had drifted on main with the Master drain finish (d97ee19) and the Meren list update (f31d471), not with these rules.

## Next

- Pontus's game logs (two so far): replay them with `npm run sim -- samfrodo --analyze logs/<file>.txt` (the analyzer may need token names from the logs, `logToken`).
- Cut and replacement ideas from Pontus, tested with the same seeds.
