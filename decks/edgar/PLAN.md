# Edgar Markov (William's deck): deck plan

Mardu Vampire tribal / aristocrats, bracket 2–3. It is William's deck, not Pontus's: no swap proposals unless Pontus asks. Goals: consistency, and a deck for the pod. Run it with `npm run sim -- edgar` (see the root README).

**The list (2026-11-16):** `decklist.txt` is Pontus's up-to-date list (the first one was out of date). Out: Arnyn, Blasphemous Act, Dreadhorde Invasion, Indulgent Aristocrat, Keen Duelist, Marionette Apprentice, Nine-Lives Familiar, Phyrexian Tower, Swords to Plowshares, a Swamp. In: Bontu's, Oketra's and Eldrazi Monument, Herald's Horn (Vampires), Twilight Prophet, Sorin Imperious Bloodlord, Flare of Malice (held), Reliquary Tower, Savai Triome, Susur Secundi (a tapped land making {B}; Station is not modelled). Modelled: the Monuments' cost cut and creature-spell triggers (Bontu drains 1, Oketra a Warrior), Horn's cost cut and upkeep reveal, Twilight Prophet's upkeep with ten permanents, Eldrazi Monument (+1/+1, flying, a creature sacrificed each upkeep, cast only with three tokens), Sorin's first +1 (a counter on our best Vampire each upkeep; his other abilities are not). The code of the removed cards was deleted on 2026-11-24 (step 12, U1). Goldfish (2,000 games): win by turn 10 66.5%; pod with Meren, Gale and Helga (1,000 games): Edgar 25.6%, Meren 30.7%, Gale 22.2%, Helga 21.5%.

## Files

- `cards.ts`: the card names, the Vampire check, the tokens, `VALUE` and `HOLD`. `game.ts`: `EdgarGame` (state, win check, anthems, upkeep and end step, tutors, the planner's score). Emeritus of Woe's and Scheming Silvertongue's prepared spells are engine card rules (`prepared.ts`, U1b step 5a, 2026-11-30). Evereth's death trigger is an engine card rule (`abilities.ts`, U1b step 5a, 2026-11-30: damage apart from life loss; IDENTICAL); its damage still counts as the explosion (`GameCore.cardDealingDamage`). `actions.ts`: sacrifice outlets, the all-in sacrifice turn, activated abilities. `candidates.ts`: what the AI may do now, with a score. `index.ts`: deck registration and the `--diag` / `--hands` measures. `mulligan.ts`, `config.ts`, `tests/`. Legion's Landing's {W} as Adanto is an engine card rule (`attack-triggers.ts`, the hook `manaSourceKind`; U1b step 5a, 2026-11-29). The sacrifice outlets (Viscera Seer, Ashnod's and Phyrexian Altar, Evereth, Pitiless Pontiff, Vampiric Rites, Baron Bertram) and Bloodline Keeper's abilities are engine card rules (`engine/card-rules/abilities.ts`, U1b step 5a, 2026-11-29); `actions.ts` picks the outlet and the fodder (Phyrexian Altar's colour: black, `colourOfAnyColourMana`), and Skullclamp is the engine's `clampCreature`. Rule fixes with it: a creature outlet no longer takes a Treasure, Viscera Seer scries, Evereth's counter goes through `addCounters` and a Treasure gives her lifelink. 47 of 600 regress seeds changed; 4,000 games win by turn 10 68.2 → 67.6%, average turn 9.92 → 9.95; the pod (Gale, Meren, Sam & Frodo, Aesi, Edgar, 400 games) 6.8 → 7.3%, within noise; the baseline was re-recorded.

## How the deck wins (Pontus, 2026-11-14)

- Edgar Markov leads an Aristocrats / Vampire tribal strategy. It builds board presence with +1/+1 counters, and closes with a Vampire token swarm (eminence) and drain / sacrifice.
- It runs plenty of ramp, a strong control package (selective answers), and drains, counters and flying creatures. Evereth, Viceroy of Plunder is how it explodes.

## Simulation rules (agreed 2026-11-14)

- **Opponents:** 3, at 40 life each, tracked separately. **Win: all three at 0.** Second measure: first opponent dead.
- **Combat:** the engine's goldfish combat for creature decks (flyers connect, opponents block half of the other attackers, the biggest first; the crackback for a big swing; `combat_safety` 10). Edgar attacks with haste and first strike; his attack puts a +1/+1 counter on each Vampire.
- **Single-target drains** ("target opponent loses ...") hit the opponent closest to dead.
- **Not modelled:** removal in a goldfish game (no targets: Feed the Swarm, New Blood, Kindred Dominance, Saw in Half are held; in a pod they are answers, see U3), Songs of the Damned (held); Culling the Weak is the engine's ritual since 2026-12-16 (cast when its four black make a better play; 4,000 games by turn 10 68.9 -> 69.5%, within noise; baseline re-recorded), Pit Fighter's ability, Gas Guzzler's speed, Clavileño's Demon, Captivating Vampire's steal, Legion's Landing's land side making tokens, the first-strike and lifelink of single attackers, Forerunner's pump, Vampire Gourmand's unblockable.

## How the AI plays (the main rules in `game.ts`, `actions.ts`)

- **Eminence:** casting another Vampire makes a 1/1 Vampire token while Edgar is in the command zone or on the battlefield (the token is made after the spell, which is close enough). Vanquisher's Banner (type Vampire) draws for each Vampire spell.
- **Edgar himself (2026-11-16):** he stays in the command zone and is cast only with mana nothing else wants (`COMMANDER_CAST_SCORE` in `candidates.ts`, below every other play). Before, casting him was the first play, six mana on turn 6. The eminence works from the command zone, a cast Edgar is open to removal, and the tax grows each time. Goldfish (2,000 games): win by turn 10 65.0% against 66.2%; never casting him 43.9% (his attack puts counters on every Vampire), so he is still cast late, in about three games in four. Pod with Meren, Gale and Helga (1,000 games): Edgar 26.2% against 24.9%.
- **Yahenni and Pitiless Pontiff (pod, 2026-11-16):** an opponent's destroy or damage effect (removal, or a wipe that destroys) makes them sacrifice another creature (Pontiff also pays {1}) and become indestructible for the turn; exile, bounce and Toxic Deluge still work. Seen at the table: the Edgar player keeps Yahenni alive this way. The pod barely moved (Edgar 26.2% in both): they are rarely the target.
- **Anthems:** Legion Lieutenant, Markov Baron, Stromkirk Captain, Captivating Vampire (+1/+1 to other Vampires), Vanquisher's Banner (all Vampires), Lord of Lineage (+2/+2 to other Vampires, Bloodline Keeper transforms with five Vampires).
- **Deaths:** Blood Artist, Vengeful Bloodwitch, Susurian Voidborn (one target opponent loses 1), Cruel Celebrant (each opponent loses 1), Cordial Vampire (counters on every Vampire), Elenda (counters, then tokens when it dies), Pitiless Plunderer (Treasure), Pawn of Ulamog (Eldrazi Spawn), Carmen and Mayhem Devil (sacrifices only).
- **Sacrifice outlets:** Evereth, Viscera Seer, Ashnod's Altar (makes {C}{C}), Phyrexian Altar (makes {B}), Pitiless Pontiff ({1}), Vampiric Rites and Baron Bertram ({1}{B}, draw). In the second main phase the AI sacrifices spare tokens when it has drain engines (a Vampire token only with two drains or more: it attacks and takes anthems). Skullclamp kills a 1-toughness token for two cards.
- **The all-in sacrifice turn:** when an outlet and enough fodder could kill the table (a cheap guess first, then a tried play on a copy of the game), the AI sacrifices everything that is not a drain engine, then Evereth itself to a second outlet and pays {1}{B}: Evereth hits each opponent for its power.
- **Mana:** Treasures and Eldrazi Spawn are spent only when lands and rocks are not enough (an engine rule since task M6). Cabal Coffers ({2}, {T}: {B} for each Swamp) is used by the engine's planner like a ritual: when its mana pays for a better play, or one more. Urborg makes every land a Swamp (each taps for {B} too). Master of Dark Rites' {B}{B}{B} casts a Vampire we can't pay for otherwise, sacrificing the creature we can spare most (engine rules: `engine/card-rules/black-mana.ts`, U3).
- **Life:** Phyrexian Arena above 20, Black Market Connections above 20 (it draws, makes Treasures early and a 3/2 when life is high).
- **Tutors:** the AI wants a missing drain engine or outlet first (`tutorValue`). Beseech the Mirror is bargained with a token and casts what it finds for free up to mana value 4.
- **Prepared spells:** Emeritus of Woe (Demonic Tutor, {1}{B}) and Scheming Silvertongue (Sign in Blood, {B}{B}); Emeritus is prepared again at our end step after two creatures died this turn, Silvertongue as our second main phase begins after two life gained (engine rules: `engine/card-rules/prepared.ts`; the deck decides when to cast).

## Log board check (engine change, 2026-11-14)

The log of a game names permanents by name only, so identical Vampire tokens with different counters or tapped state could end up wrong in a replay of the log. `MoveRecorder` (`engine/game-log/game-log-moves.ts`) now keeps the board as a replay builds it and adds a correcting line only when the replay would end with a different number of tapped permanents or counters in all. Other decks' logs are unchanged unless they were wrong.

## First results (decklist as given, 2026-11-14)

8,000 games: win by turn 8 / 10 / 12 / 14: **12.2 / 67.4 / 89.4 / 95.2%**, average turn 9.94; first opponent dead by turn 10: 95.7%; no win by turn 14: 4.8%. Edgar is cast from the command zone on turn 6 or later (six mana), so the early game is made by the cheap Vampires, lords and the eminence tokens.

## U3: Master of Dark Rites, Cabal Coffers, Urborg, and the removal in a pod (2026-12-03)

Engine rules (`engine/card-rules/black-mana.ts`): Urborg taps for {B} and makes every land a Swamp (before: a colourless land); Cabal Coffers makes no mana by tapping (its `LANDS` entry, so land play and the mulligan don't take it for a black source), its ability makes {B} for each Swamp; Master of Dark Rites' mana pays for a Vampire, Cleric or Demon spell, never sacrificing a mana source. 4,000 games, the same seeds: win by turn 10 **68.3 → 67.7%**, average turn **9.92 → 9.92**. A first version left Coffers' printed {B} for land play and the mulligan: the AI played it like a Swamp on early turns, and the deck fell to 66.0% (9.97); with Coffers as the old {B} land 69.1%. Coffers is used in about one game in eight, the Master in one in nine.

**Its removal in a pod** (`engine/game/answers.ts`, cast after its turn like the other decks' removal): Feed the Swarm (Edgar loses life equal to the mana value), New Blood (a steal: `giveControlTo`; it taps an untapped Vampire; the text change is not modelled), Kindred Dominance (every creature not of the type Edgar names, Vampire, dies; a changeling lives) and Saw in Half (the owner gets two token copies at half size, none for a commander; it doesn't answer a win: the copies would go on with it, `canAnswerAWin`). Meren keeps its Saw in Half for its combo (`answer` override); Ardyn's Saw in Half and Kindred Dominance (Demon) are answers now too. A goldfish game doesn't change.

Pods of 400, before U3 → after (mana and removal), within the noise: with Gale, Meren, Sam & Frodo, Aesi: Edgar 13.5 → 13.3%; with Ardyn, Thantis, Meren: Edgar 32.8 → 36.5%, Ardyn 24.0 → 23.0% (its Coffers, Saw in Half, Kindred Dominance), Meren 28.3 → 25.3%; with Meren, Helga, Teval: Edgar 19.5 → 21.3%, Teval 28.8 → 27.5% (its Coffers and Urborg); Azula (Urborg, with Mike, Codie, DnD) 7.3 → 8.0%. Edgar casts removal 0.17 to 0.20 times a game (0 before). The regress baseline (135 of 600 seeds changed) and `pod.txt` were re-recorded 2026-12-03, approved by Pontus.

## Opening hands (`--hands`, 8,000 hands, 2026-11-14)

2–5 lands are all fine (avg turn 10.1–10.5), 0–1 lands are a mulligan (1 land: 11.3, 0 lands: 12.5). A black source and a second colour is worth +0.56 turns, all three colours +0.43. Best cards in the opening 7: Bloodline Keeper (+1.04), Welcoming Vampire (+0.69), Preacher of the Schism (+0.66), Sol Ring, Arcane Signet, Fellwar Stone (+0.6 each). A token maker in the opening 7 is worth +0.63; a drain engine or an outlet alone is worth nothing (they need each other).

**Mulligan rule** (`mulligan.ts`): keep 3–4 lands with a black source, or 2 / 5 lands with a black source and a ramp piece, drain engine, outlet, token maker or cheap Vampire; after the free mulligan 2–6 lands with a black source. Against "keep 2–5 lands" (8,000 games each): win by turn 10 67.4% against 64.3%, average turn 9.94 against 10.03.

## Pod (2026-11-14)

Edgar against three goldfish: 99.8% wins, average round 9.95 (goldfish 9.94). In a pod with Meren, Sam & Frodo and Gale (300 games): Edgar 23.7%, Meren 25.0%, Sam & Frodo 31.3%, Gale 19.0%. Edgar is in the fixed-seed pod run (`POD_DECKS` in `scripts/verify.mjs`: the pod baseline was re-recorded for five decks). `podClose()` is Edgar out, six Vampires, drain engines and Evereth with a second outlet.

**`winAttempt()` (Evereth's explosion).** Sacrificing Evereth to an outlet is a cost, so nobody can respond to it; only her own pump ("sacrifice another creature: +1/+1 counter") uses the stack. So the others can answer only when the all-in sacrifice turn pumped her (a line with no pump has nothing to answer): the turn then keeps Evereth on the battlefield while the win is declared, we pay for it ({1}{B} and the outlet), deal the damage and keep the old life totals, and an exile or bounce effect on Evereth in response to the last pump stops the win (the engine puts the life totals back; what the pumps drained already happened). A destroy effect does not stop it (her dying is what makes her explode), so those answers are not used (`podCanTarget`). Not modelled: a Stifle effect on her death trigger. In a five-deck pod (600 games) 1.7% of Edgar's games declare the explosion and 16.7% of those are stopped. Edgar won 10.0% there (Meren 22.7%, Sam & Frodo 28.8%, Gale 15.3%, Aesi 23.2%; an even pod is 20%) and was the first one out in 15.8% of games.

## How the deck wins (`--diag`, 8,000 games, 2026-11-14)

The kind of damage that killed the last opponent, in wins: **combat 57.0%, drains and pings 34.3%, Evereth's explosion 8.7%.** Damage per won game: combat 104, drains and pings 14, Evereth's explosion 1.4 (the explosion hits each opponent at once, so it is counted per opponent). Combat is the main damage, from a Vampire board that Edgar's attacks and the lords and counters make big; the drains finish the games where the last few life points are out of reach of the attackers, and Evereth's explosion decides about one win in eleven. Pings count Mayhem Devil's damage.

## Simulator bug found on the way

The engine pays for a Dark Ritual by really paying and then undoing it. A payment that sacrifices Treasures or Spawn must not do that while the engine only tests: the engine now keeps them out of such tests (`withoutExpendableMana`, task M6).

## Open

- Pod: a better model of the explosion (the outlet and the {1}{B} are paid before the others may answer; response by a counterspell on the ability is not modelled).
- The cards not modelled (see Simulation rules).
- Pontus's game logs: none yet.
- Cuts and replacements: wait for Pontus's ideas (the deck is William's).
