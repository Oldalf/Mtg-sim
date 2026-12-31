# Brigid, Clachan's Heart (a friend's deck): deck plan

Selesnya creature combo, bracket 5 (cEDH). A friend's deck, **pod-only**: no swap proposals, no mulligan study, no goldfish baseline (no `regress`). Run it with `npm run pod -- brigid ...`. This is the first pass (commander and main combo); a fixing-up pass comes later.

## Files

- `cards.ts`: names, `VALUE`, `HOLD`, two mana dorks the engine does not know. `combo.ts`: endless mana and the Ballista win. `game.ts`: `BrigidGame` (extends `CreatureDeckGame`): tutor targets, the pod hooks. `candidates.ts`. `tests/brigid.test.ts`.
- Engine: `engine/card-rules/brigid-combo.ts` (Brigid, Walking Ballista, Staff of Domination, Umbral Mantle, Village Bell-Ringer, Hyrax Tower Scout, Finale of Devastation); Emiel's blink was already in `untappers.ts`.

## How the deck wins (Pontus's friend's primer, 2026-12-09)

Play mana creatures, cast Brigid (3 mana), pay {G} at the start of the next first main phase to flip her. Flipped she taps for {G} or {W} equal to the number of other creatures. Untap her with a combo piece; if she makes more mana than the untap costs, repeat for ever.

- Staff of Domination (5 other creatures): {1} untaps the Staff, {3} untaps Brigid. With endless mana the Staff's {5} draws the whole deck.
- Umbral Mantle (4 other creatures): equip {0} to Brigid, {3} untaps her.
- Emiel the Blessed + Village Bell-Ringer or Hyrax Tower Scout (4 other creatures): {3} blinks the untapper, which untaps Brigid as it enters.
- Win: Walking Ballista (endless counters, ping everyone). Backup: Finale of Devastation with X of 10 or more fetches Ballista and gives +X/+X and haste. Still stuck: Duskwatch Recruiter ({2}{G}, over and over) digs for creatures.
- Tutors get the first thing missing: an untapper (Mantle, Staff, Emiel, Bell-Ringer, Hyrax), then Ballista. Protection (Grand Abolisher, Voice of Victory, Silence, Orim's Chant, Ranger-Captain of Eos, Veil of Summer, Giver of Runes) before the combo turn; the golden rule: with blue mana open and no protection, wait a turn.

## Simulation rules

- Win: every opponent at 0 life (a pod: every other player dead). Second measure: first opponent dead. `max_turn` 10. Combat: the engine's.
- **The loop is a shortcut, like Sisay's** (`combo.ts`): flipped Brigid on the battlefield since the start of the turn and her mana (other creatures) beating one untap's cost (Staff 4, Mantle 3 and equipped to her, Emiel with a blinkable creature 3) is endless mana. The Staff's draw is not played step by step: the Ballista is moved to hand. The pool is filled up (60 of each colour) whenever the loop stands, so the AI casts what it holds. With Ballista out (or cast for X = 1), every opponent loses the life it has left, a declared win in a pod (`winAttempt`: Brigid, the untapper, Ballista; Silence or Orim's Chant in hand protects it).
- **Finale** is cast by the combo at X = 10, so Ballista (no counters) lives on +X/+X; before the loop stands, only to fetch a missing creature piece (Emiel, Bell-Ringer, Hyrax) at X = its mana value.
- **Brigid:** the flip ({G}, at the first main phase, before anything is cast), the Kithkin token on entering, her mana counted as any colour, the command zone instead of the graveyard. She never flips back.
- Land creatures count as creatures (Dryad Arbor, Badgermole Cub's earthbend): they make Brigid's mana.

## Not modelled

- Stax (`engine/card-rules/stax.ts`): Drannith Magistrate, Tax Collector and Vexing Bauble work; Bauble's draw and Tax Collector's Arrest mode are not used. Protection (task 3 part 4): Grand Abolisher, Voice of Victory and Jennifer Walters lock the opponents out on our turn (counters at the cast and answers at the win); with endless mana the combo casts the protection in hand before its next step (a lock creature, else Silence, else Veil of Summer, else Orim's Chant), and Silence, Veil or Orim's Chant is cast before the card that completes the loop. Giver of Runes, Skrelv and Legolas's Quick Reflexes shield a creature from removal (engine `pod-answers.ts`). Ranger-Captain of Eos's sacrifice (part 2) locks out noncreature spells before the win when the loop stands without it. The "wait a turn when blue mana is open" rule is not played.
- Played generically (the run prints the list; bodies, spells with no rules): Allosaurus Shepherd, Archivist of Oghma, Aven Interrupter, Beastrider Vanguard, Disciple of Freyalise, Duskwatch Recruiter (only the combo digs with it), Endurance, Esper Sentinel, Flash Thompson, Invasion of Ikoria, Quirion Ranger, Scryb Ranger, Springheart Nantuko, Water Tribe Rallier, Weathered Wayfarer, Wirewood Symbiote, Witch Enchanter, and the lands Boseiju, Bountiful Promenade, Brushland, City of Traitors, Eiganjo, Hushwood Verge, Reflecting Pool, Savannah, Shifting Woodland (its delirium copy is not modelled), Temple Garden. Engine rules (task 8): Horizon Canopy (1 life for its mana, cracked for a card in the opponents' end step with six other lands), Talon Gates ({C}; its filter, phase-out and {4} from hand not modelled), Dryad Arbor (summoning sick). Quirion Ranger, Scryb Ranger and Wirewood Symbiote (engine, `untappers.ts`, once each turn) untap Brigid when her mana pays for a card we can't pay for now; Flash Thompson's enter trigger untaps her (its tap mode is not modelled).
- Arbor Elf and Boreal Druid are given their mana in the deck (`DORK_MANA`); the engine does not know them.
- Staff of Domination's life and tap abilities, Umbral Mantle's +2/+2 beyond the untap, Emiel's {G/W} counter trigger, Finale's graveyard half, Crop Rotation beyond Gaea's Cradle, Chord of Calling for Ballista (it would enter with no counters and die: never picked).
- Tutors to the top of the library (Worldly Tutor, Enlightened Tutor) find the piece for the next draw, not this turn.
- Brigid's mana of one colour per tap is counted as any colour (the deck has no other colours to pay).
- The owner's misplays (the AI plays the list as built).

## First numbers (2026-12-09)

Goldfish, 3,000 games, `npm run sim -- brigid`: endless mana by turn 5 / 7 / 10: 28.7 / 44.9 / 60.3%; won with the Ballista 40.5% of games (the rest of the wins, and the first opponent dead, are combat). Pod with three goldfish (`pod_race=true`, 1,000 games): win by round 5 / 7 / 10 / 14: 17.2 / 28.4 / 39.3 / 54.1%, 69.2% by round 17. Pod `brigid sisay gale meren` (300 games): win share brigid 16.3%, sisay 50.7%, gale 17.0%, meren 15.3%; Brigid's wins come on average on round 5.1 when they come (it goes out first in 67% of its games); 0.22 win attempts per game, 36% of them stopped.

About 20% of the games have endless mana and no Ballista found: the deck needs a tutor, Finale, Duskwatch or the Staff.

## Task 3 (Brigid's pass), part 1 (2026-12-13): endless mana that never won

Goldfish 1,000 games: 264 had endless mana, 161 of them never won (157 with Walking Ballista still in the library). The combo (`combo.ts` `nextComboStep`) now also finds it by: Emiel blinking a creature whose enter trigger finds it (Ranger-Captain of Eos, Ranger of Eos, Recruiter of the Guard, Brightglass Gearhulk, Formidable Speaker with a card to discard), Recruitment Officer's dig (engine rule, `tutors-onto-battlefield.ts`; at most 30 digs a turn), Archdruid's Charm. Seedcradle Witch is a fourth untap loop ({2}{G}{W}, no {T}: 5 other creatures; engine rule in `untappers.ts`).

- Goldfish 1,000: win by turn 5 / 10: 17.8 / 44.5% -> 25.2 / 58.8%, average 6.52 -> 6.35; endless mana with no win 161 -> 78.
- Pod `kefka sisay etali brigid -n 1000`: Brigid 11.6% -> 16.4% (Kefka 25.9 -> 24.5, Sisay 45.9 -> 43.7, Etali 15.8 -> 14.7).
- Left in the 78: Seedcradle Witch out with no way to the Ballista (19: endless +3/+3 and an attack would win), Eternal Witness + Emiel regrowing a tutor (9).
- The 334 games with no endless mana and no win: Umbral Mantle and Staff of Domination stay in the library in 330 (Stoneforge Mystic, out in 64, had no rule); Emiel out without Bell-Ringer or Hyrax in 127, Hyrax without Emiel in 76; Finale held in hand in 49.
- Step 2: Stoneforge Mystic finds an Equipment (engine rule; its put-onto-the-battlefield ability is not modelled), so Umbral Mantle; Finale of Devastation fetches a missing creature piece before the loop. Goldfish 1,000: by turn 5 / 10: 25.2 / 58.8% -> 28.8 / 65.2%, average 6.35 -> 6.33; no endless mana and no win 334 -> 242; endless mana with no win 78 -> 106 (Finale is spent earlier; most of them have nothing that can reach the Ballista). Pod: Brigid 16.4% -> 19.1%.
- Step 3: Green Sun's Zenith, Nature's Rhythm and Chord of Calling wait for the X that finds a missing piece instead of fetching a smaller creature now. Goldfish 1,000: by turn 5 / 10: 28.6 / 64.7% -> 30.5 / 66.3%. Pod: Brigid 19.4% -> 20.0%.
- Checked, no change: a mulligan rule by mana sources (lands plus fast mana, as Sisay's) does no better than the default "keep 2 to 5 lands" (8,000 games: the best rule 67.4% by turn 10 against 66.4%, the first try 64.3%; noise about 1.6): no `mulligan.ts`. Brigid flips on turn 3 or 4 in most games; Gaea's Cradle and Crop Rotation work as they are. What is left of the slow games is the deck finding both halves of a loop (Emiel without Bell-Ringer or Hyrax, or the other way round).

## Task 3 part 2 (2026-12-13): the untappers and Ranger-Captain of Eos

- Quirion Ranger, Scryb Ranger (return a Forest) and Wirewood Symbiote (return an Elf): engine rules, once each turn (the permanent's `usesThisTurn`); Brigid untaps herself with one when her mana lets her cast a candidate she can't pay for now. Flash Thompson untaps her as it enters. They fire in about 100 games of 1,000: goldfish by turn 10 66.3% -> 66.1% (noise), pod 20.0% -> 20.5% (noise).
- Ranger-Captain of Eos: its sacrifice (engine) stops the opponents' noncreature spells this turn, counters at the cast and answers at the win; the combo sacrifices it after Silence and before Veil of Summer, when the loop still stands with one creature fewer. Used in 14 pod games of 1,000, the results the same.
- Already done: Ranger of Eos, Recruiter of the Guard, Eladamri's Call (engine rules), Stoneforge Mystic (part 1), Enlightened Tutor (its target is the deck's `tutorTarget`: the missing Mantle or Staff first).

## Task 3 part 4 (2026-12-13): protection in the pod

Engine (rules fixes, every deck): Silence, Grand Abolisher (and the other lock creatures), Veil of Summer and Orim's Chant now also stop the counterspells at the cast (`Game.podCounters`, `counterSpell`), not only the answers at the win; Veil of Summer makes our spells uncounterable (`turnOurSpellsCantBeCountered`) and is a `PROTECTIONS` entry; Giver of Runes, Skrelv and Legolas's Quick Reflexes shield a creature from removal. Brigid: the protection is cast before the combo's steps and before the card that completes the loop (above).

- Pod `kefka sisay etali brigid -n 1000`: Brigid 19.1% -> 19.4%, win attempts stopped 19.2% -> 15.9%, shielded 0.01 a game. Small: Brigid casts a protection spell in only about 35 games of 1,000 (Kefka's discards take much of it, Etali steals some); most counters hit Brigid and Emiel before the turn she goes off.

## Open

The fixing-up pass: the tutors of Ranger of Eos / Recruiter of the Guard, the other untappers, waiting for protection against open blue mana.

## Lands tried on copies (2026-12-31)

`tries_each_land` (`engine/game/land-for-this-turn.ts`): the deck plays the land that lets it cast the most this turn, and pays 2 life for a shock land when that helps. Its four cEDH pods, 4,000 games: 26.6 -> 27.9%.
