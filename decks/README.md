# Decks

One folder per deck. A deck decides; the engine knows the rules. `index.ts` here is the list of decks the program knows.

## A deck folder

| File | What it holds |
|---|---|
| `index.ts` | The `deck` object: name, list, config, tests, what to report (the `Deck` type in `engine/run/runner.ts`) |
| `decklist.txt` | The deck as it is built in real life. Changes go in `lists/` |
| `game.ts` | The deck's class: its state, its win, and the hooks it overrides |
| `candidates.ts` | Everything the AI may do now, each with a score |
| `cards.ts` | Card names, `VALUE` (how much the AI wants each card out), `HOLD` (cards not to cast) |
| `config.ts` | Settings, and a sentence on each. Change one for a run with `--set name=value` |
| `mulligan.ts` | Which hands to keep, as plain data. Without it: keep 2 to 5 lands |
| `tests/` | The deck's tests (`npm run sim -- <deck> --test`) |
| `PLAN.md` | How it wins, what is simplified, results, what is open |
| `lists/`, `logs/` | Other versions of the list, and real games |

Bigger decks split `game.ts` by topic (`combat.ts`, `loops.ts`, `drawing.ts`). Each `game.ts` starts with a list of its files.

## Where to start reading

1. `goldfish/index.ts` (46 lines): a player that does nothing.
2. `helga/`: a small real deck on `CreatureDeckGame`.
3. `edgar/`: a full creature deck.
4. `bluefarm/`: a combo deck on the engine's combo classes.
5. `gale/`, `codie/`, `aesi/` and `sisay/` have searches of their own. Leave them for last.

## The decks

- `gale`: Gale, Waterdeep Prodigy + Scion of Halaster, Dimir spellslinger combo. See [gale/README.md](gale/README.md) and its `PLAN.md`.
- `meren`: Meren of Clan Nel Toth, Golgari reanimator (bracket 2–3). Wins with 2 opponents dead or 100 damage in total; combat uses goldfish blocking and crackback rules (`decks/meren/PLAN.md`). Run `npm run sim -- meren`.
- `samfrodo`: Sam & Frodo, Abzan tokens / aristocrats (bracket 2–3). Wins with all three opponents drained from 40; only Frodo and Gollum attack, unless an all-in attack kills the table. Run `npm run sim -- samfrodo` (rules and results: `decks/samfrodo/PLAN.md`).
- `aesi`: Aesi, Tyrant of Gyre Strait, Simic "reverse landfall" (bracket 3). Extra land drops, lands returned and replayed, and loops shortcut by a solver (mill, endless flyers, Uyo copies). Run `npm run sim -- aesi` (rules and results: `decks/aesi/PLAN.md`).
- `mike`: Vnwxt, Verbose Host, mono-blue card draw (bracket 2–3). Three wins: mill yourself out with Laboratory Maniac / Jace, Twenty-Toed Toad with 20 cards in hand, or drain/attack all three opponents (Psychosis Crawler, Krakens, Hand of Vecna). Every draw is modelled (Vnwxt at max speed and Teferi double it). Run `npm run sim -- mike` (rules and results: `decks/mike/PLAN.md`).
- `codie`: Codie, Vociferous Codex, five-colour spells combo (bracket 4, someone else's deck). Wins with an X spell (Exsanguinate, Crackle with Power, Torment of Hailfire), copied by Reiterate. A solver finds the kill line each turn and recognises Reiterate loops (Jeska's Will, Mana Geyser, Brass's Bounty), treating the mana they make as bottomless. Run `npm run sim -- codie` (rules and results: `decks/codie/PLAN.md`).
- `edgar`: Edgar Markov, Mardu Vampire tribal / aristocrats (bracket 2–3, William's deck). Wins with all three opponents dead from 40: Vampire tokens from Edgar's eminence and a board of lords (anthems, counters), drains on every death (Blood Artist, Cruel Celebrant, Bloodwitch, Voidborn, Marionette Apprentice) and Evereth's explosion. Run `npm run sim -- edgar` (rules and results: `decks/edgar/PLAN.md`).
- `helga`: Helga, Skittish Seer, Bant ramp into Eldrazi and big creatures (bracket 2–3, Friend 2's deck, pod-only). Helga taps for her power toward big creature spells and grows with each one. Run `npm run pod -- helga ...` (rules: `decks/helga/PLAN.md`).
- `ardyn`: Ardyn, the Usurper, mono-black Demons (bracket 3, Friend 3's deck, pod-only). Swamp mana doublers, Roaming Throne, drains (Gray Merchant, Archfiend of Despair, Bloodletter, Exquisite Blood) and Starscourge's 5/5 Demon copies. Run `npm run pod -- ardyn ...` (rules: `decks/ardyn/PLAN.md`).
- `teval`: Teval, the Balanced Scale, Sultai self-mill and graveyard value (strong bracket 3, Friend 4's deck, pod-only). Cards leaving the graveyard make Zombies (Teval, Tormod, Teval's Judgment, doubled by Doubling Season and Parallel Lives); lands come back for landfall. Run `npm run pod -- teval ...` (rules: `decks/teval/PLAN.md`).
- `kefka`: Kefka, Court Mage, UBR cEDH combo (bracket 5, a friend's deck, pod-only). Kefka's discards draw cards; Demonic Consultation or Tainted Pact exiles the library and Thassa's Oracle wins. Run `npm run pod -- kefka ...` (rules: `decks/kefka/PLAN.md`).
- `thantis`: Thantis, the Warweaver, Jund forced combat (bracket 2-3, Friend 2's deck, pod-only). Every creature must attack each combat; Thantis, Taurean Mauler and Ruric Thar grow or punish, and Syr Konrad, Sangromancer and the reanimation (Avacyn, Meren) profit from the deaths. Run `npm run pod -- thantis ...` (rules: `decks/thantis/PLAN.md`).
- `dnd`: Hama Pashar, Ruin Seeker, Azorius blink and dungeons (bracket 2-3, William's deck, pod-only). Blinks its enter and leave triggers to venture into the dungeon again and again (Lost Mine of Phandelver, the Undercity through the initiative), and wins by combat. Run `npm run pod -- dnd ...` (rules: `decks/dnd/PLAN.md`).
- `sisay`: Sisay, Weatherlight Captain, five-colour legends combo (cEDH, Pontus's own; three lists, `lists/pontus_mixed.txt` (Pontus's mix, the default and the one he sleeved up), `decklist.txt` (the Swaney classic) and `lists/swaney_new.txt`, Swaney's newest). Sisay fetches legends at the end of the opponents' turns until two untappers make endless mana, then Mount Doom is untapped again and again. Second number: the win while holding a counterspell we could cast. Run `npm run sim -- sisay` (rules and results: `decks/sisay/PLAN.md`).
- `etali`: Etali, Primal Conqueror, red-green fast mana and Food Chain + Squee (cEDH, bracket 5, a friend's deck, pod-only). Etali comes down early on fast mana and rituals and each free cast finds more; the win is Food Chain and Squee with Etali castable (endless creature mana, Etali again and again). The opponents' exiled cards are a small table, not their real cards. Run `npm run pod -- etali ...` (rules: `decks/etali/PLAN.md`).
- `bluefarm`: Tymna the Weaver and Kraum, Ludevic's Opus, cEDH turbo / midrange (bracket 5, a friend's deck, pod-only). A search finds the turn it wins with the Thassa's Oracle combo or a Breach loop. Run `npm run pod -- bluefarm ...` (rules: `decks/bluefarm/PLAN.md`).
- `brigid`: Brigid, Clachan's Heart, Selesnya creature combo (cEDH, a friend's deck, pod-only). Brigid flips and taps for one mana per other creature; Staff of Domination, Umbral Mantle, or Emiel blinking Village Bell-Ringer / Hyrax Tower Scout untap her for endless mana, then Walking Ballista pings everyone out. Run `npm run pod -- brigid ...` (rules and first numbers: `decks/brigid/PLAN.md`).
- `kinnan`: Kinnan, Bonder Prodigy, Simic dorks and a creature combo (cEDH, a friend's deck, pod-only). Kinnan makes every nonland mana source add one mana, flips the top five for a non-Human creature, and Deadeye Navigator + Great Oak Guardian blink for endless mana, then Ulvenwald Behemoth gives the team haste and trample. Run `npm run pod -- kinnan ...` or `npm run sim -- kinnan` (rules and results: `decks/kinnan/PLAN.md`).
- `witherbloom`: Witherbloom, the Balancer, Golgari midrange (cEDH, bracket 5, Pontus's own deck). Affinity makes the tutors and rituals cheap; wins with Warren Soultrader and a drain (Sephiroth or Marionette Apprentice) over Chatterfang squirrels, Corpse Dance with buyback or Sprout Swarm. Run `npm run sim -- witherbloom` (rules and results: `decks/witherbloom/PLAN.md`).
- `gale-haunted-undying`: Gale, Waterdeep Prodigy with Haunted One, a Dimir Thassa's Oracle build (cEDH, Pontus's own, pod-only). A line search finds the winning turn: Gale casts the same tutor twice, and Spellseeker comes back with undying. Run `npm run pod -- gale-haunted-undying ...` (rules: `decks/cedh-gale/haunted-undying/PLAN.md`). Six other Gale builds are archived in `decks/cedh-gale/`.
- `azula`: Fire Lord Azula, Grixis spells and combos (bracket 4, Friend 3's deck, pod-only). Run `npm run pod -- azula ...` (rules: `decks/azula/PLAN.md`).

Which decks have a regress baseline: `ls regress_baseline`. The others are checked by the fixed-seed pod runs in `verify`.

`pod-tests/` holds the tests that need decks at a pod table (`npm run pod -- --test` runs them after the engine's).

`cedh-gale/` holds several builds of one deck. Only `haunted-undying` is in use; see its [README](cedh-gale/README.md).
