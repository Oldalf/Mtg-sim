# Stolen cards: what Etali does with each of the pod's real cards

Step C6b-9b, split point (1), 2026-12-12. Source: the nonland cards (commanders and the Kinnan sideboard left out) of `decks/brigid`, `decks/kefka`, `decks/kinnan` and `decks/sisay` `decklist.txt`: **291 copies, 213 different cards**. (The roadmap says 298: the lists give 291 without the Kinnan sideboard and 299 with its 8 nonland cards, so the old count was off by one or two.) The decks: B Brigid, Ke Kefka, Ki Kinnan, S Sisay; a count above 1 is written `x2`.

An engine rule here means a shared one in `engine/` (the card-rules files, `cards/card-facts.ts`, `game/answers.ts`). A rule living only in `decks/<name>/` does not count. The engine has no generic parser for "{T}: Add" text: mana sources are tables (`ROCKS`, `MANA_CREATURES`) and rules.

| Group | Different cards | Copies |
|---|---|---|
| Works as is | 177 | 230 |
| Needs a rule | 2 | 2 |
| Skipped | 34 | 59 |

"Works as is" includes bodies and harmless permanents with no rule: casting them is free, adds a cast for Birgi and Rionya, and a creature is Food Chain fodder. Statics that bind only opponents (Void Winnower, Drannith Magistrate) are in it too; since task 5b Drannith Magistrate, Tax Collector and Opposition Agent work on Etali's opponents in a pod too (engine/card-rules/stax.ts). Pod-only effects (an opponent's permanent as a target) are not modelled and are not counted as needing a rule.

Batches for "needs a rule": A tutors and draw (11), B mana, treasures and untap (7), C clones, blink and bounce (7), D pod protection (6), E counter our own spell (2, plan step 5). B and C can be merged into one task, and so can D and E. Plan (3): cards whose cost the default chooser pays badly, so the plan must decide when to cast them (moved here in point (2), after the first real casts).

## Works as is

| Card | Decks | What it does for us | Where the rule lives |
|---|---|---|---|
| Emiel the Blessed | B S | 4/4; {3}: blink another creature of ours (Etali again) | card-rules/untappers.ts |
| Archivist of Oghma | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Beastrider Vanguard | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Duskwatch Recruiter // Krallenhorde Howler | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Esper Sentinel | B S | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Recruitment Officer | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| The Queen of Dale | B | 2/1; recruit when an opponent casts (pod) | card-rules/permanents.ts |
| Water Tribe Rallier | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Springheart Nantuko | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Allosaurus Shepherd | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Giver of Runes | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Skrelv, Defector Mite | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Avacyn's Pilgrim | B | mana dork | cards/card-facts.ts (MANA_CREATURES) |
| Badgermole Cub | B Ki S | mana or Treasure source | card-rules/mana-sources.ts |
| Birds of Paradise | B Ki S | mana dork | cards/card-facts.ts (MANA_CREATURES) |
| Chrome Mox | B Ke Ki S | fast mana with its own rule | card-rules/mana-sources.ts |
| Crop Rotation | B Ki S | sacrifice a land, fetch a land (a free untapped land) | card-rules/ramp-spells.ts |
| Delighted Halfling | B Ki S | mana dork ({C} only: its legendary-spell any colour is not modelled) | cards/card-facts.ts |
| Elvish Mystic | B Ki | mana dork | cards/card-facts.ts (MANA_CREATURES) |
| Elvish Spirit Guide | B Ki S | cast from exile as a 2/2 body (its hand-exile mana ability is for the hand only) | cr/abilities.ts (hand ability); body here |
| Fyndhorn Elves | B Ki | mana dork | cards/card-facts.ts (MANA_CREATURES) |
| Llanowar Elves | B Ki | mana dork | cards/card-facts.ts (MANA_CREATURES) |
| Lotus Petal | B Ke Ki S | fast mana with its own rule | card-rules/mana-sources.ts |
| Mana Vault | B Ke S | fast mana with its own rule | card-rules/mana-sources.ts |
| Mox Amber | B Ki S | fast mana with its own rule | card-rules/mana-sources.ts |
| Sol Ring | B Ke Ki S | mana rock | cards/card-facts.ts (ROCKS) |
| Starfield Shepherd | B | 3/2 flier; searches Plains or a one-drop creature to hand | card-rules/permanents.ts |
| Weathered Wayfarer | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Eternal Witness | B | returns a card from our graveyard | card-rules/permanents.ts; cards/card-facts.ts |
| Aven Interrupter | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Endurance | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Witch Enchanter // Witch-Blessed Meadow | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Drannith Magistrate | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya; its stax binds Etali's opponents (stax.ts) | generic enter |
| Tax Collector | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya; its stax binds Etali's opponents (stax.ts) | generic enter |
| Eladamri's Call | B S | tutor via tutorTarget | card-rules/tutors-onto-battlefield.ts |
| Enlightened Tutor | B S | tutor via tutorTarget | card-rules/tutors-onto-battlefield.ts |
| Formidable Speaker | B Ki | discard a card, tutor a creature (tutorTarget) | card-rules/untappers.ts, tutors-onto-battlefield.ts |
| Ranger-Captain of Eos | B S | tutors a creature with mana value 1 or less | card-rules/tutors-onto-battlefield.ts |
| Stoneforge Mystic | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Worldly Tutor | B Ki | tutor via tutorTarget | card-rules/tutors-onto-battlefield.ts |
| Flash Thompson, Spider-Fan | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Hyrax Tower Scout | B | untap effects (Brigid's combo pieces): harmless, may untap our dorks | card-rules/brigid-combo.ts |
| Quirion Ranger | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Scryb Ranger | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Seedcradle Witch | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Staff of Domination | B | untap effects (Brigid's combo pieces): harmless, may untap our dorks | card-rules/brigid-combo.ts |
| Umbral Mantle | B | untap effects (Brigid's combo pieces): harmless, may untap our dorks | card-rules/brigid-combo.ts |
| Village Bell-Ringer | B | untap effects (Brigid's combo pieces): harmless, may untap our dorks | card-rules/brigid-combo.ts |
| Wirewood Symbiote | B | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Harmonic Prodigy | Ke | 1/3 prowess; Shaman/Wizard doubling does nothing for Etali | game/trigger-doublers.ts |
| Mockingbird | Ke | copies our creature with the best enter trigger (mana value up to X + 1), else a body | card-rules/copies.ts |
| Faerie Mastermind | Ke | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Rhystic Study | Ke S | draws when an opponent casts (pod) | game/opponent-cast-triggers.ts |
| Thassa's Oracle | Ke | tutor / library look; Oracle wins only with a tiny library | card-rules/library-combo.ts |
| The One Ring | Ke | engine rule for its text | card-rules/permanents.ts |
| Hexing Squelcher | Ke | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Samut, Tyrant of Naktamun | Ke | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Valley Floodcaller | Ke | 2/2 flash; lets us cast noncreature spells at flash speed | card-rules/flash.ts |
| Arcane Signet | Ke Ki S | mana rock | cards/card-facts.ts (ROCKS) |
| Cabal Ritual | Ke | BBB (BBBBB with threshold); spends only on generic costs in a red-green deck | card-rules/mana-spells-and-tutors.ts |
| Dark Ritual | Ke | BBB (BBBBB with threshold); spends only on generic costs in a red-green deck | card-rules/mana-spells-and-tutors.ts |
| Fellwar Stone | Ke | mana rock | cards/card-facts.ts (ROCKS) |
| Lion's Eye Diamond | Ke | fast mana with its own rule | card-rules/mana-sources.ts |
| Mox Diamond | Ke Ki S | fast mana with its own rule | card-rules/mana-sources.ts |
| Mox Opal | Ke S | fast mana with its own rule | card-rules/mana-sources.ts |
| Ragavan, Nimble Pilferer | Ke S | mana or Treasure source | card-rules/mana-sources.ts |
| Simian Spirit Guide | Ke | cast from exile as a 2/2 body (its hand-exile mana ability is for the hand only) | cr/abilities.ts (hand ability); body here |
| Storm-Kiln Artist | Ke | Treasure for each instant or sorcery we cast | game/spell-copies.ts |
| Talisman of Dominance | Ke | mana rock | cards/card-facts.ts (ROCKS) |
| Vivi Ornitier | Ke | mana from its power; grows on noncreature spells | card-rules/cast-triggers.ts |
| Reanimate | Ke | returns a creature from our graveyard (life loss = its mana value) | card-rules/prepared.ts |
| Orcish Bowmasters | Ke | engine rule for its text | card-rules/permanents.ts |
| Snap | Ke | bounce a creature of ours, untap two lands (mana; Etali back in hand is a plan choice) | card-rules/mana-spells-and-tutors.ts |
| Opposition Agent | Ke | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya; takes Etali's opponents' searches (stax.ts) | generic enter |
| Beseech the Mirror | Ke | tutor (Diabolic Intent needs a creature to sacrifice; Beseech's bargain casts the card free) | card-rules/creature-spells.ts |
| Demonic Tutor | Ke S | tutor via tutorTarget (Gifts: opponents choose in a pod) | card-rules/mana-spells-and-tutors.ts |
| Gamble | Ke | tutor / library look; Oracle wins only with a tiny library | card-rules/library-combo.ts |
| Gifts Ungiven | Ke | tutor via tutorTarget (Gifts: opponents choose in a pod) | card-rules/mana-spells-and-tutors.ts |
| Imperial Seal | Ke | tutor via tutorTarget | card-rules/tutors-onto-battlefield.ts |
| Lim-Dûl's Vault | Ke | tutor via tutorTarget (Gifts: opponents choose in a pod) | card-rules/mana-spells-and-tutors.ts |
| Mystical Tutor | Ke | tutor / library look; Oracle wins only with a tiny library | card-rules/library-combo.ts |
| Vampiric Tutor | Ke S | tutor via tutorTarget (Gifts: opponents choose in a pod) | card-rules/mana-spells-and-tutors.ts |
| Deadeye Navigator | Ki | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Wandering Archaic // Explore the Vastlands | Ki | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Shai-Hulud | Ki | text not in data/cards.json: treated as a body (check the card) | generic enter |
| Spellskite | Ki | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Ulvenwald Oddity // Ulvenwald Behemoth | Ki | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Armored Scrapgorger | Ki | mana creature | card-rules/mana-creatures.ts |
| Biomancer's Familiar | Ki | 2/2; cost reducer for creature abilities | card-rules/cost-and-mana.ts |
| Bloom Tender | Ki S | mana or Treasure source | card-rules/mana-sources.ts |
| Circle of Dreams Druid | Ki | mana creature | card-rules/mana-creatures.ts |
| Cryptolith Rite | Ki | our creatures tap for any colour | card-rules/mana-sources.ts |
| Devoted Druid | Ki | mana creature | card-rules/mana-creatures.ts |
| Enduring Vitality | Ki S | our creatures tap for any colour | card-rules/mana-sources.ts |
| Fanatic of Rhonas | Ki | mana creature | card-rules/mana-creatures.ts |
| Gene Pollinator | Ki | mana creature | card-rules/mana-creatures.ts |
| Incubation Druid | Ki | mana creature | card-rules/mana-creatures.ts |
| Jaspera Sentinel | Ki | mana creature | card-rules/mana-creatures.ts |
| Nyxbloom Ancient | Ki | 5/5; triples our mana | card-rules/doublers.ts |
| Priest of Titania | Ki | mana creature | card-rules/mana-creatures.ts |
| Rok-Tahk, Budding Scientist | Ki | mana creature | card-rules/mana-creatures.ts |
| Sanctum Weaver | Ki | mana creature | card-rules/mana-creatures.ts |
| Saruli Caretaker | Ki | mana creature | card-rules/mana-creatures.ts |
| Seedborn Muse | Ki | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Shang-Chi, Master of Kung Fu | Ki S | untap/haste/ability helper: untaps our permanents, which is mana | card-rules/untappers.ts |
| Apex Altisaur | Ki | 10/10 body; its fight needs an opponent's creature (none in a goldfish game) | generic enter |
| Manglehorn | Ki | 2/2; ETB may destroy an artifact (none to choose in a goldfish game; a pod's rock is a later question) | generic enter |
| Terastodon | Ki | 9/9 body; ETB may destroy up to three noncreature permanents (3/3 Elephants for their controllers): the plan must not target our own rocks | card-rules/big-creatures.ts |
| Void Winnower | Ki | 11/9 body: Food Chain exiles it for 10 mana; its text only binds opponents | generic enter |
| Riptide Shapeshifter | Ki | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Knacksaw Clique | Ki | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Pili-Pala | Ki | mana creature | card-rules/mana-creatures.ts |
| Samut, Hazoret's Champion | S | untap/haste/ability helper: untaps our permanents, which is mana | card-rules/untappers.ts |
| Marvin, Murderous Mimic | S | untap/haste/ability helper: untaps our permanents, which is mana | card-rules/untappers.ts |
| Agatha's Soul Cauldron | S | untap/haste/ability helper: untaps our permanents, which is mana | card-rules/untappers.ts |
| Wan Shi Tong, Librarian | S | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Deathrite Shaman | S | mana or Treasure source | card-rules/mana-sources.ts |
| Derevi, Empyrial Tactician | S | untap/haste/ability helper: untaps our permanents, which is mana | card-rules/untappers.ts |
| Esika, God of the Tree // The Prismatic Bridge | S | mana or Treasure source | card-rules/mana-sources.ts |
| Gran-Gran | S | engine rule for its text | card-rules/permanents.ts |
| Ignoble Hierarch | S | mana dork | cards/card-facts.ts (MANA_CREATURES) |
| Kinnan, Bonder Prodigy | S | mana or Treasure source | card-rules/mana-sources.ts |
| Loki's Scepter | S | any-colour rock; its steal-a-creature ETB is not modelled (no opponent creature in a goldfish game) | cards/card-facts.ts (ROCKS) |
| Lotho, Corrupt Shirriff | S | mana or Treasure source | card-rules/mana-sources.ts |
| Noble Hierarch | S | mana dork | cards/card-facts.ts (MANA_CREATURES) |
| Relic of Legends | S | mana or Treasure source | card-rules/mana-sources.ts |
| Selvala, Heart of the Wilds | S | engine rule for its text | card-rules/permanents.ts |
| Smothering Tithe | S | mana or Treasure source | card-rules/mana-sources.ts |
| Tataru Taru | S | mana or Treasure source | card-rules/mana-sources.ts |
| The Cabbage Merchant | S | mana or Treasure source | card-rules/mana-sources.ts |
| Colossal Skyturtle | S | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Deadpool, Trading Card | S | 5/3 body | card-rules/copies.ts |
| Touch the Spirit Realm | S | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Lavinia, Azorius Renegade | S | body or harmless permanent: Food Chain fodder, a cast for Birgi/Rionya | generic enter |
| Teferi, Time Raveler | S | opponents sorcery-speed only (protects the turn in a pod) | card-rules/planeswalkers.ts |
| Ioreth of the Healing House | S | untap/haste/ability helper: untaps our permanents, which is mana | card-rules/untappers.ts |
| Teferi, Who Slows the Sunset | S | untap/haste/ability helper: untaps our permanents, which is mana | card-rules/untappers.ts |
| Tyvar, Jubilant Brawler | S | untap/haste/ability helper: untaps our permanents, which is mana | card-rules/untappers.ts |
| Eldritch Evolution | B | sacrifices the creature we'd miss least, never Etali unless it finds Hellkite Courser; only with a creature to find; cast after the stolen creatures | card-rules/creature-spells.ts; decks/etali/worth-casting.ts |
| Diabolic Intent | Ke | tutor; sacrifices a creature other than Etali (none: not cast); cast after the stolen creatures | card-rules/creature-spells.ts; decks/etali/worth-casting.ts |
| Summoner's Pact | B Ki | tutors a green creature; cast only when the mana that untaps can pay {2}{G}{G} at our next upkeep | card-rules/tutors-onto-battlefield.ts; decks/etali/worth-casting.ts |
| Grand Abolisher | B | 2/2; while it stays, the opponents can't cast spells in our turn (its ability ban is not modelled) | card-rules/protection.ts |
| Jennifer Walters // The Sensational She-Hulk | B | 2/3; while it stays, the opponents can't cast spells in our turn (transform not modelled) | card-rules/protection.ts |
| Orim's Chant | B | one opponent can't cast spells this turn (a pod: the one with the most interaction; no effect in the goldfish table; kicker not modelled) | card-rules/protection.ts |
| Silence | B S | the opponents can't cast spells this turn: cast it before our key spells, never stops us | card-rules/protection.ts |
| Veil of Summer | B | blue and black answers are stopped this turn (its draw is not modelled) | card-rules/protection.ts |
| Voice of Victory | B | 1/3; while it stays, the opponents can't cast spells in our turn (mobilize not modelled) | card-rules/protection.ts |
| Disciple of Freyalise // Garden of Freyalise | B Ki | sacrifices a creature with power 3 or more (the deck picks: creatureToSacrificeFor), gains and draws its power; not a smaller one | card-rules/draw-spells.ts |
| Archdruid's Charm | B | first mode only: a creature to hand or a land onto the battlefield tapped, from our library (the answer table keeps the exile mode; STOLEN_ANSWERS_CAST_FOR_ANOTHER_MODE lets us cast it) | card-rules/tutors-onto-battlefield.ts |
| Brightglass Gearhulk | B | 4/4; searches our library for up to two artifact, creature or enchantment cards with mana value 1 or less | card-rules/tutors-onto-battlefield.ts |
| Ranger of Eos | B | searches our library for up to two creature cards with mana value 1 or less | card-rules/tutors-onto-battlefield.ts |
| Recruiter of the Guard | B | searches our library for a creature with toughness 2 or less | card-rules/tutors-onto-battlefield.ts |
| Borne Upon a Wind | Ke | draws a card; our spells have flash this turn | game/instant-speed.ts (resolveFlashSpell) |
| Gitaxian Probe | Ke | draws a card (2 life for its mana) | card-rules/draw-spells.ts |
| Wishclaw Talisman | Ke | as it enters we pay {1}: any card from our library to hand, then it goes back to its owner (an opponent gains it) | card-rules/tutors-onto-battlefield.ts |
| Woodland Bellower | Ki | 6/5; puts a nonlegendary green creature with mana value 3 or less from our library onto the battlefield | card-rules/tutors-onto-battlefield.ts |
| Arbor Elf | B | {G} while we have a Forest (it untaps a Forest) | card-rules/mana-creatures.ts |
| Boreal Druid | B | mana dork ({C}) | cards/card-facts.ts (MANA_CREATURES) |
| Grim Monolith | Ke | {C}{C}{C} once, does not untap ({4} untap not modelled): like Mana Vault | card-rules/mana-sources.ts |
| Talisman of Creativity | Ke | rock: {U} or {R}, 1 damage to us each tap | card-rules/mana-sources.ts |
| Rite of Flame | Ke | {R}{R}, plus {R} for each Rite in our graveyard | card-rules/mana-spells-and-tutors.ts |
| Professional Face-Breaker | Ke | menace; a Treasure when our creatures deal combat damage (the Treasure sacrifice is not modelled) | card-rules/mana-sources.ts |
| Great Oak Guardian | Ki | 4/5 flash; our creatures get +2/+2 and untap (our dorks make mana again) | card-rules/untappers.ts |
| Displacer Kitten | Ke | each noncreature spell we cast blinks our creature with the best enter trigger (Etali again) | card-rules/cast-triggers.ts |
| Phantasmal Image | Ke Ki | enters as a copy of our creature with the best enter trigger (Etali again; the legend rule puts the clone away) | card-rules/copies.ts |
| Clever Impersonator | Ki | same as Phantasmal Image (creatures of ours only) | card-rules/copies.ts |
| Flesh Duplicate | Ki | same as Phantasmal Image (vanishing not modelled) | card-rules/copies.ts |
| Gigantoplasm | Ki | same as Phantasmal Image ({X} not modelled) | card-rules/copies.ts |
| Imposter Mech | Ke S | copies an opponent's creature with an enter trigger (pod only) | card-rules/copies.ts |
| Chain of Vapor | Ke | a pod only: bounces an opponent's nonland permanent (the copy chain is not modelled); not cast in a goldfish game | game/playable-exile.ts (STOLEN_REMOVAL_CAST_IN_A_POD) |
| Swords to Plowshares | B | a pod only: exiles the creature the pod picks among the opponents (bestRemovalTarget); not cast in a goldfish game (only our targets) | game/playable-exile.ts (STOLEN_REMOVAL_CAST_IN_A_POD) |
| Pyroblast | Ke | a pod only: destroys an opponent's blue permanent; not cast in a goldfish game | game/playable-exile.ts (STOLEN_REMOVAL_CAST_IN_A_POD) |
| Red Elemental Blast | Ke | a pod only: destroys an opponent's blue permanent; not cast in a goldfish game | game/playable-exile.ts (STOLEN_REMOVAL_CAST_IN_A_POD) |
| Force of Vigor | Ki | a pod only: destroys up to two of the opponents' artifacts or enchantments; not cast in a goldfish game | game/playable-exile.ts (STOLEN_REMOVAL_CAST_IN_A_POD) |
| Into the Flood Maw | Ki | a pod only: bounces an opponent's creature; not cast in a goldfish game | game/playable-exile.ts (STOLEN_REMOVAL_CAST_IN_A_POD) |
| An Offer You Can't Refuse | Ke S | counters a stolen spell of the group we would skip anyway (castAndCounterOurOwnSpell): 2 Treasures for us; not cast without one | game/playable-exile.ts; decks/etali/worth-casting.ts; card-rules/cost-and-mana.ts |
| Swan Song | Ke Ki S | counters a stolen instant, sorcery or enchantment of the group we would skip anyway: a 2/2 flying Bird for us; not cast without one | game/playable-exile.ts; decks/etali/worth-casting.ts; card-rules/cost-and-mana.ts |

## Needs a rule

| Card | Decks | What the rule must do for us | Batch |
|---|---|---|---|
| Necropotence | Ke | pay life, exile the top card, put it in hand at the end step: a draw-many plan with a life limit; skips our draw step. Left: it replaces our draw step and the life paid is a plan decision | A |
| Sphinx of the Second Sun | Ki | 6/6 flier; an extra untap, upkeep and draw after our postcombat main: an untap and a draw each turn. Left: it adds an untap, upkeep and draw step after our postcombat main, which the turn loop has no place for | A |

## Skipped

| Card | Decks | Why not cast |
|---|---|---|
| Dryad Arbor | B | a land card: Etali's exile skips it like any land (counts as a land for the exile count) |
| Legolas's Quick Reflexes | B Ki S | removal, bounce or redirect: no target but our own in a goldfish game; in a pod it needs an entry in the answer table (answers.ts) first |
| Walking Ballista | B | X spell: cast free X is 0, it finds or makes nothing |
| Vexing Bauble | B Ki | symmetric stax that hits our own mana, free casts or fast play |
| Chord of Calling | B S | X spell: cast free X is 0, it finds or makes nothing |
| Finale of Devastation | B Ki | X spell: cast free X is 0, it finds or makes nothing |
| Green Sun's Zenith | B Ki S | X spell: cast free X is 0, it finds or makes nothing |
| Invasion of Ikoria // Zilortha, Apex of Ikoria | B | X spell: cast free X is 0, it finds or makes nothing |
| Nature's Rhythm | B Ki S | X spell: cast free X is 0, it finds or makes nothing |
| Flusterstorm | Ke Ki S | counterspell: nothing to counter (a Pact would also cost us {3}{U}{U} next upkeep) |
| Force of Negation | Ke Ki S | counterspell: nothing to counter (a Pact would also cost us {3}{U}{U} next upkeep) |
| Force of Will | Ke Ki S | counterspell: nothing to counter (a Pact would also cost us {3}{U}{U} next upkeep) |
| Mindbreak Trap | Ke Ki S | counterspell: nothing to counter (a Pact would also cost us {3}{U}{U} next upkeep) |
| Miscast | Ke | counterspell: nothing to counter (a Pact would also cost us {3}{U}{U} next upkeep) |
| Pact of Negation | Ke Ki S | counterspell: nothing to counter (a Pact would also cost us {3}{U}{U} next upkeep) |
| Mystic Remora | Ke S | cumulative upkeep we would not pay: draws only in a pod, once |
| Final Fortune | Ke | extra turn, then we lose the game: cast only when the extra turn wins (engine/game/extra-turns.ts) |
| Brain Freeze | Ke | mills a target player: no value for us |
| Redirect Lightning | Ke S | removal, bounce or redirect: no target but our own in a goldfish game; in a pod it needs an entry in the answer table (answers.ts) first |
| Underworld Breach | Ke | escape is not modelled (it would also exile our graveyard at the end step) |
| Fierce Guardianship | Ke Ki S | counterspell: nothing to counter (a Pact would also cost us {3}{U}{U} next upkeep) |
| Sink into Stupor // Soporific Springs | Ke Ki | removal, bounce or redirect: no target but our own in a goldfish game; in a pod it needs an entry in the answer table (answers.ts) first |
| Toxic Deluge | Ke | hurts us: a sweeper of our creatures; destroys our own artifacts |
| Defense Grid | Ke | symmetric stax that hits our own mana, free casts or fast play |
| Demonic Consultation | Ke | exiles our own library |
| Tainted Pact | Ke | exiles our own library |
| Mental Misstep | Ki S | counterspell: nothing to counter (a Pact would also cost us {3}{U}{U} next upkeep) |
| Collector Ouphe | Ki | symmetric stax that hits our own mana, free casts or fast play |
| Damping Sphere | Ki | symmetric stax that hits our own mana, free casts or fast play |
| Root Maze | Ki | symmetric stax that hits our own mana, free casts or fast play |
| Soulless Jailer | Ki | symmetric stax that hits our own mana, free casts or fast play |
| Deflecting Swat | S | removal, bounce or redirect: no target but our own in a goldfish game; in a pod it needs an entry in the answer table (answers.ts) first |
| Abrupt Decay | S | removal, bounce or redirect: no target but our own in a goldfish game; in a pod it needs an entry in the answer table (answers.ts) first |
| Cyclonic Rift | S | removal, bounce or redirect: no target but our own in a goldfish game; in a pod it needs an entry in the answer table (answers.ts) first |

## Kinnan sideboard (not in its library: listed for completeness, not counted above)

| Card | Group | Note |
|---|---|---|
| Endurance | Works as is | body |
| Marvin, Murderous Mimic | Works as is | engine rule |
| Training Grounds | Works as is | cost reducer |
| Koma, Cosmos Serpent | Works as is | body (text not in data/cards.json) |
| Prime Speaker Vannifar | Works as is | text not in data/cards.json: body |
| Bane of Progress | Skipped | destroys all our artifacts and enchantments (rocks) |
| Thorn of Amethyst | Skipped | symmetric: noncreature spells cost 1 more |
| Trinisphere | Skipped | symmetric: every spell costs at least 3 |
