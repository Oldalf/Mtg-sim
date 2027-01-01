# One game

`GameCore` (`game-core.ts`) is one player's game: zones, mana, casting, creatures, the turn, and the hooks a deck fills in. `Game` (`game.ts`) adds what a pod needs. The bodies live in topic files.

## How the game class is split

`GameCore` (`engine/game/game-core.ts`) is the class a deck subclasses. It keeps its state (the fields), the constructor, `clone`, the log lines (`say`, `sayEvent`), the hooks a deck fills in, and every method a deck calls on the game (`this.pay(...)`, `game.draw(...)`), under the same names, so no deck changes when code moves. Methods of a few lines stay as they are.

A large method body lives in a topic file as a plain function that takes the game first, as `blink.ts`, `instant-speed.ts` and `land-search.ts` already did. The method stays as one line that calls it (`pay(cost, ...) { return payCost(this, cost, ...); }`); a private helper moves with no method left. Inside a topic file the game's own methods are called on the game (`game.tap(...)`, `game.manaSourceKind(...)`), never as the topic file's function, so a deck's override still runs wherever it ran before. Moving code changes no logic: every deck stays IDENTICAL.

| File | What lives there |
|---|---|
| `mana-payment.ts` | What a mana source makes (`manaSourceKind`), what the pool is short of, which source to tap, tapping (`tap`), paying (`pay`), and the taps and untaps a kill search planned |
| `untap-lands.ts` | Which tapped lands an untap effect untaps (`untapLands`) |
| `land-for-this-turn.ts` | With `tries_each_land: true` in a deck's config (Witherbloom, Brigid, Sisay): which land to play, by trying each one on copies of the game (what a fetch land finds, a shock land's 2 life); the one that lets the deck make the most of its own plays (`candidates`) this turn wins, then the one that makes the colours still needed. Measured in the cEDH pods (4,000 games a deck, 2026-12-31): Brigid 26.6 -> 27.9%, Sisay 24.5 -> 25.9%; no gain for Etali (20.3 -> 20.5), Blue Farm (30.4 -> 30.3) and Kefka (24.0 -> 23.9), which keep the scores of `land-play.ts` |
| `land-play.ts` | Whether a land enters tapped (`entersTapped`), which land to play and playing it (`playLand`, Evolving Wilds, bounce lands) |
| `planner.ts` | What to do next: the deck's candidates in order (rituals that help, a rock first), `develop`, and the turn planner with its rollouts |
| `kill-line.ts` | `checkKill` (the kill search at each step of the turn) and playing a found line on a copy |
| `turn.ts` | The mulligan, the start of our turn (`startTurn`, `beginNewTurn`), moving from step to step (`enterStep`), `developWin`, and one turn of ours (`takeTurn`) |
| `casting.ts` | Casting an instant or sorcery (with rebound, and Blue Sun's Zenith going back into the library) or a permanent spell, the cast triggers, flashback, Wishclaw, transmute, cycling |
| `goldfish-combat.ts` | Goldfish combat for creature decks (`creatureCombat`) |

The pod parts of a game (`Game` in `game.ts`) are split the same way: `pod-attacks.ts` is our side of a pod combat (`arenaCombat`, `planAttack`, `pickDefender`, `homeGuard`, the creatures that must attack, `podDefence`), and `pod-answers.ts` our answers (`answerCost`, `podCast`, `podRespond`, the counter abilities, `podShield`, and what an opponent's answer does to our cards). On the table's side, `engine/pod/pod-interaction.ts` keeps the removal after a turn (a steal, `how: 'steal'`, is `giveControlTo`; Kindred Dominance's `other-types` wipe spares the caster's `chosenCreatureType`) and the attack preference, `pod-win-answers.ts` answers a win and counters spells, `pod-card-effects.ts` has what one player's card does to the others (Stormdrake, goad, edicts, fight, graveyards, -X/-X).

Two other ways were left out. A chain of classes (`GameMana extends GameZones extends ...`) would need every method one layer uses from a later one declared abstract in the earlier one, and all fields would still sit in the first class (a subclass's fields are set after the base constructor runs). Calling functions from the decks (`pay(game, cost)` for `game.pay(cost)`) would change hundreds of lines in every deck and make them harder to read.

Files still over the guide's 800 lines (step 12, U1, 2026-11-25), and why:
- `game-core.ts`, about 4,500 lines (1,620 after U1; 2026-12-22): it grew with the card rules of steps U1b to 14, a few dozen lines a task, as hooks and state on the class. Of about 490 methods none is over 85 lines, and only about 950 lines are in methods of 12 or more lines that no deck overrides, most of them core (`tap`, `putCard`, `restore`). Moving bodies out would save about 200 lines of card-specific code, so it stays: about 630 lines are the pod hooks' goldfish defaults (they must be on the class), about 850 are comments.
- `decks/aesi/game.ts` and `decks/mike/game.ts`, about 890 each, and `decks/meren/game.ts`, about 830: each moved a topic to its own file (Aesi `land-drops.ts` and `combat.ts`, Mike `drawing.ts`, Meren `sacrifice.ts` and `end-step.ts`) and its cards that no other deck plays to the engine. What is left are the deck's state, its turn steps, its win and its overrides. Their other card rules are tied to the deck's own overrides: Aesi's and Mike's `onEnter` and `onLandEnter` don't call the engine's, and Aesi's lands go through its own land drops. Moving them would change what those decks run, so it is a change of its own and not a move.

## Rules followed

The reference is the Comprehensive Rules (Wizards' rules text; numbers as in the 2026-06-19 edition, and rule numbers shift between editions). The engine follows the rules where they change results, and says here where it does not.

**The turn and its steps.** `GameCore.step` is `upkeep | draw | main1 | combat | main2 | end`; `enterStep(step)` moves to the next one, empties the pool and, with the log on, notes mana that was lost. A deck reads `step`, or fills in `onEnterStep(step)` (Codie's Mana Drain adds its mana at the start of `main1`). Mana made in a step must be spent in that step.

Followed:
- 106.4: the mana pool empties at the end of each step and phase (`enterStep`). There is no mana burn.
- 500–514: the turn's steps, in order (see the exception for combat below).
- 514.1: discard down to seven cards at cleanup (`endTurn`).
- 514.2: "until end of turn" effects end at cleanup (High Tide, Bubbling Muck and Energybending are per-turn flags, reset in `startTurn`).
- 302.6: a creature with summoning sickness can't tap for mana.
- 601.2g–h and 605: mana abilities are activated while paying a cost, and don't use the stack (`pay` taps sources into the pool, then pays from the pool). The greedy order comes first (the best source for what the pool is short of); when it fails but the untapped sources could pay at all, `engine/game/payment-search.ts` tries other sources and colours (bounded, with the same undo). A committed payment leaves `lastPayment`: each source tapped and what it made.
- 111.10a: a Treasure (`engine/cards/tokens.ts`, `TREASURE`) is a source of any colour that is sacrificed for its mana; an Eldrazi Spawn (`ELDRAZI_SPAWN`) the same for {C}. `pay` spends them last: it first tries without them (`isKeepingExpendableManaBack`), and a committed payment that needed them sacrifices the ones it tapped (`sacrifice`, so the log and death triggers see it); a tested payment keeps them. A test that pays for real and restores a snapshot (`ritualCandidates`, `moveRockFirst` in `planner.ts`) runs `withoutExpendableMana`, since a restore can't bring a sacrificed token back. A candidate whose action pays as it goes (Etali's rituals, then Etali) has an empty `cost` and sets `isPaidInItsAction`, so `moveRockFirst` never puts a rock before it. `SearchMana` counts untapped Treasures (`treasures`, `addTreasures`) and spends them last the same way.
- 602.2: a Signet's {1} is a cost of activating it. A filter source (Dimir Signet, Darkwater Catacombs) is fed from the pool, never with the colour it should make; when nothing else pays, another source is tapped to feed it.
- 117: priority, only as far as the pod's answer window goes.
- 508.1d and 701.15 (pod only): a creature that "attacks each combat if able" (its own text, or Thantis's "All creatures...") and a goaded creature attack each combat if able; a goaded one attacks a player who didn't goad it if it can. Goad ends at the goader's next turn (`PodTable.goaders`). A forced creature the deck's combat didn't send attacks just after it (`attackWithForcedCreatures`), as a second attack.
- 603.2 (pod only): when a player casts a spell, each living opponent's "whenever an opponent casts a spell" permanents trigger before any counterspell (`podAnnounceCast` -> `Arena.announceCast` -> `onOpponentCast`; Taurean Mauler, Rhystic Study in `opponent-cast-triggers.ts`). A new cast path in a deck calls `podAnnounceCast(card)`.

**Dungeons and the initiative** (`engine/game/dungeons.ts`, rules 309, 701.49, 725): rooms are data with small effect functions; `ventureIntoDungeon` enters or moves on (the deck picks the dungeon and the path: `chooseDungeon`, `chooseDungeonRoom`). The initiative ventures into Undercity when taken and at its holder's upkeep; combat damage to the holder takes it; a pod keeps one holder.

### Blink

Where: `engine/game/blink.ts`, rule 400.7.

A blinked permanent comes back as a new object through `enter` (its enter triggers again; counters, marks and summoning sickness start anew), a token is gone, and `onLeave` fires.

- "Until the next end step" returns wait in `cardsReturningAtEndStep`.
- The blink spells are card facts (`BLINK_SPELLS`); which permanents is the deck's `blinkValue`.
- Rebound is an engine rule.
- A blink in answer to an opponent's removal or wipe: a deck overrides `podShield` (removal aimed at one creature) or `podAnswerWipe` (a wipe about to kill creatures; called for every player before they die) and casts the spell with `resolveBlinkSpell(game, spell, { targets })`, which blinks those permanents until the end of that opponent's turn (`inOpponentTurn`).
- `podShield(permanent, answer)` also gets the removal, so a deck can answer only a destroy effect (Edgar's Yahenni); `podAnswerWipe` returns the creatures that survive.

**Extra turns** (`engine/game/extra-turns.ts`, 2026-12-21): Final Fortune and Last Chance queue a turn in `GameCore.pendingExtraTurns`; `turn.ts` and `pod.ts` take it next (no opponent's turn between) and we lose at its end step. A win in it counts for the turn it follows (`GameCore.turnForResults`, used for the kill turns and `max_turn`). The AI casts one in main 2 or our end step only when the extra turn wins on every one of 8 copies with the library shuffled.

### The playable exile

Where: `engine/game/playable-exile.ts`, C6b-9a, 2026-12-12.

Exiled cards a player may play.

- The cards are in exile like any other (our own in `GameCore.exile`, so the other exile code keeps working; another player's in its owner's exile); `GameCore.playableExile` holds one `PlayableExileEntry` per card, the permission: `card`, `owner` and `playableBy` (`PlayerOfGame`: `'us'` or an opponent's slot; `playableBy` may be `'everyone'`, unused so far), `cost` (`'normal'`, `'any type of mana'`, `'free'`), `mayPlayLands` (play, or cast only), `duration` (`'now'`: while the effect that exiled it resolves; a number: our turn ends left, 1 this turn, 2 until the end of our next turn; `'while it stays exiled'`), `source` (the card) and `group` (the cards one effect exiled together, numbered by `playableExileGroupsMade`).
- `exileAsPlayable(cards, terms)` puts a group in (our own cards, already taken from their zone, go to our exile, so the log records the move) and logs it as one line; `entriesPlayableFromExile()` is what we have permission to play; `endPlayableExileGroup(group)` ends a group's `'now'` entries when its effect has finished (the cards left are skipped); `expirePlayableExileAtEndOfOurTurn()` (our turn's cleanup, in `turn.ts` and the planner's rollouts, after `endUntilEndOfTurnEffects`: not in `endTurn`, which Mike overrides) lowers the counters and ends the entries at 0, and those whose owner or player has left the game (they stop being playable at once).
- An entry that ends leaves its card exiled for good.
- Entries and the list are never changed in place, so `clone` keeps them apart.

### Playing from it

Is a real play: `playFromPlayableExile(entry)` plays a land with our land drop (`playLandCard` in `land-play.ts`; `playBestLand` also looks at the zone's lands when `mayPlayLands`), and casts a spell through the same paths as from hand (`castInstantOrSorceryFromExile`, `castPermanentFromExile`: `casting.ts` with the zone `'exile'`), so `weCastSpell`, the cast triggers (Birgi, Rionya's count), `spellsCast` and `podCounters` all see it; an instant or sorcery goes to the graveyard (no rebound, no "cast from hand" triggers).

- Its cost is `effectiveCost` of the card's cost (`'normal'`), of the same amount of generic mana (`'any type of mana'`), or of nothing (`'free'`) (`baseCostOf`).
- `canPlayFromExileNow` says what can be played: its card still in its owner's exile, payable, and never a counterspell or a card of the answer table (`ANSWERS`: nothing to target from our main phase), nor another player's card the engine can't cast for us yet (`engine/game/stolen-cards.ts`: `canCastAnotherPlayersCard`, the lists of `decks/etali/stolen-cards.md`).
- The deck's choice `chooseEntriesToPlayFromExile(entries)` picks what to play and in what order (default: what can be played now, best `cardValue` first).
- `playPlayableExileGroupNow(group)` plays a `'now'` group's choice, then ends the group.
- The other entries are candidates of every deck's turn: `orderedCandidates` adds `playableExileCandidates()`, scored by the hook `scoreToPlayFromExile(entry)` (default: a permanent's `battlefieldValue`, else `cardValue`; 0 or less leaves it out).
- The log: a group's line has `playableExileChange` (`exiled`; a play's own cast or land line `played`; a `'now'` group's leftovers `skipped`; an ended group's line `expired`), and every line of a player with a non-empty playable exile carries it as `playableExile` (`PlayableExileCard`, in `shared/game-log-types.ts`; the board's `PlayerBoard.playableExile`).
- Harnfel, Horn of Bounty and Jeska's Will exile onto it (`playThisTurnTerms`: our own cards, lands too, at their cost, this turn; their cards no longer wait in hand, and `cardsPlayableThisTurnOnly` is gone); Etali and Codie play them as their hand's cards (`buildPlayableExileCandidates`; Codie's solver finds them through `cardInHand`, `cardsWePlay` and `takeCardWePlay`), the other decks through the default candidates.
- A deck that casts a card itself with `castInstantOrSorcery` or `castPermanent` casts it from the playable exile when it isn't in hand (`entryToCastCard`).

### Another player's cards

Where: C6b-9b.

`exileGroupAsPlayable(exiled, terms)` puts in a group whose cards have several owners (`ExiledCardOfPlayer`; Etali's trigger: ours and each opponent's).

- Casting one (`castAnotherPlayersCard`) moves it from its owner's exile to ours (`takeCardFromOpponentsExile`: the arena's `takeFromExile` in a pod) and marks it `GameCore.anotherPlayersCardBeingCast`: `putCard` sends it from the stack to its owner's zone (a goldfish opponent's leaves the game: `cardsGoingToTheirOwner` with a null owner), and `enter` keeps a permanent its owner's (`Permanent.owner`, or `isOwnedByGoldfishOpponent` for a goldfish opponent; `isAnotherPlayersCard` is either), so it goes home when it leaves.
- A cast that fails puts it back in its owner's exile.
- The other players' cards are counted for `--diag` (`anotherPlayersCardsExiledForUs`, `anotherPlayersCardsCast`, `anotherPlayersCardsWeCantCastYet`).
- `exileFromOpponentLibraryUntilNonland(slot)` gives an opponent's card: the real library in a pod (`Arena.exileUntilNonland`; a planner's copy only counts one card off), and in a goldfish game a stand-in library (`engine/game/goldfish-opponent-libraries.ts`) built the first time it is needed from the decklists the deck names (`goldfishOpponentDecklistFiles`, default none: then one card is counted off and nothing is found), one deck per slot, picked and shuffled with the game's `rng`; the library is the last `opponentLibrarySizes[slot]` cards of that order, so draws and mills keep it right.

### Copies and magecraft

Where: `engine/game/spell-copies.ts`, rule 707.10.

`copySpell` resolves a copy of an instant or sorcery (it is not cast: no cast triggers) and makes a token of a nonlegendary permanent spell's copy.

- Twinning Staff adds one copy each time, counted once before copying.
- Casting an instant or sorcery draws with Archmage Emeritus and Archmage of Runes and makes a Treasure with Storm-Kiln Artist; a copy triggers the magecraft ones (Emeritus, Storm-Kiln Artist); Veyran makes each trigger once more.
- "Whenever you cast a spell" effects of a deck's own cards go in its `podAnnounceCast` override (every cast passes there).

### Thunderclap Drake

Where: 2026-11-17.

`activateThunderclapDrake` pays {2}{U} and sacrifices it; the next instant or sorcery we cast this turn is copied once per commander cast (`commandCasts`, which `castPermanent` now fills for every deck). The copies are made as the spell is cast (`copyNextInstantOrSorcery` in `castInstantOrSorcery`, rebound and flashback), after the deck's `castTriggers` (Gale's recast), and resolve before the spell. When to sacrifice it is the deck's choice (Mike: before a big draw spell; Gale: only in a kill line its search found).

### Mizzix's Mastery

Where: 2026-11-18.

It exiles an instant or sorcery card from our graveyard (the spell's mode names it; overloaded, mode `overload`, every one) and casts a free copy of each (`GameCore.castCopyWithoutPaying`: a cast, so cast triggers fire, with no mana spent (`weCastSpellSpending(card, 0)`); X is 0; a permanent spell's copy is a token; `source` names the card for the log; also Arcane Bombardment, Mysterious Stranger and Torrential Gearhulk in `card-rules/free-casts.ts`, Harmonized Trio; Arcane Bombardment keeps its exiled cards on `Permanent.cardsExiledWithIt`), then exiles itself (`EXILES_ITSELF`). Each copy is optional: the deck's `wantsToCastCopy`.

### Codie's trigger

Where: 2026-11-30.

`exileUntilInstantOrSorceryCheaperThan` finds the card, `castCardWithoutPaying` casts the card itself and puts it in the graveyard.

### Life loss apart from damage

Where: 2026-11-30.

`damageOpponent` calls `opponentLosesLife`; our permanents add to damage with the hook `extraDamageToAnOpponent` (Fated Firepower; `damageOpponent` adds it, the engine's drains included), and life loss (Torment of Hailfire, Scarring Memories) calls `opponentLosesLife`. `withCardDealingDamage(name, deal)` names the card whose damage is dealt (`cardDealingDamage`), for a deck that counts damage by source (Edgar: Evereth's explosion). `cardsAndPermanentsOfOpponent(slot)`: what an opponent can give up to Torment of Hailfire (a pod: hand and permanents; a goldfish opponent: none unless the deck sets it).

**Split second** (rule 702.61): `hasSplitSecond(game, spell)` in `card-rules.ts`, the keyword or a rule's `givesOurInstantsAndSorceriesSplitSecond` (Samut, Tyrant of Naktamun) for an instant or sorcery. The sim resolves each spell before the next action, so we never act in response to our own spells anyway; what it stops is the others' answers: `Game.podCounters` (no counterspell or counter ability when it is cast), `counterableSpellsOf` (a win attempt's spells, pod and interactive goldfish), the counter-back of a split second answer (`pod-win-answers.ts`), and Siren Stormtamer's ability (`Game.isTargetingCountered`). Removal of a win's permanents is still answered: the others could do it earlier in the turn.

**Firebending** (`engine/game/firebending.ts`): an attacker's printed "Firebending N" adds N {R} when the attack is declared, before the deck's `onAttack`, so the deck can cast spells in combat; the pool empties when the second main phase starts. Firebending a card grants for a turn is the deck's.

**No maximum hand size:** `hasNoMaximumHandSize()` (Reliquary Tower; a deck adds its own cards, as Azula does with Thought Vessel). Thought Vessel is not in the engine's default yet: Ardyn and Helga play it and discard to seven (Mike counts it itself).

### Kill lines are played, not declared

Where: `engine/game/kill-line.ts`.

.

- When a deck's kill search finds a line, `checkKill` plays it on a copy of the game, step by step, through the deck's `playKillStep` (Gale: `decks/gale/kill-play.ts`; Codie does its solver's moves again and casts the finisher).
- Every cost is paid with `pay`, every card moves.
- The copy becomes the game only when the line wins there, and in a pod only when no one answers the win (`developWin`, `adoptKillLineCopy`).
- A line that cannot be played is no win: the log gets a `KILL MISS` line and `killMisses` counts it (the search counted something wrong; `--test` fails on any miss over 300 seeds).
- A line that only wins on average and falls short with the real cards is a `killChanceFails`.
- Both are in every deck's `--diag`.
- A run of the same step (a loop) is logged for 3 rounds, then summed up.
- Planner rollouts don't play lines: they keep the search's answer.
- A deck without `playsKillLines()` (no search, or Aesi, whose loops already play in the game) is unchanged.
- A search that knows what it tapped (`engine/game/search-mana.ts`: sources kept untapped until a payment needs them, so High Tide, Muck and untaps count right; it records the taps) can say so in `plannedPayments`: `pay` taps the sources it names first (`sourcesPlannedFor` in `mana-payment.ts`) and an untap effect untaps the lands it names (`landsToUntap` in `common-spells.ts`) (Gale's search records both, so the played line pays as the search did).
- Gale's opponents are hit by the search's own rules (`KillSearchState`, through `applyOpponentStep`), so a goldfish opponent's creature cards milled stay the expected share, while our own library is the real cards.

**The search for this turn's winning line** (`engine/game/win-line.ts`; Blue Farm and Kefka). A deck with the Thassa's Oracle combo extends `WinLineDeckGame` (`win-line-deck.ts`), names its tutors and mana cards (`winLineCards`), lets `tutorTarget` return `plannedTutorTarget` first and adds `winLineCandidates` and `bargainedBeseechCandidates` to its candidates. Each move is played on a copy whose library is shuffled, so the search never knows a draw. Moves of the deck's own go in the hooks of `win-line-deck.ts` (`ownMovesOpponentsChoose`: played only when it wins whatever the opponent chooses). The planner's copies reuse the line found, they never search.

Knowingly not followed:
- Goldfish opponents never act, and in a pod they act only in answer windows. There is no full stack and no priority. The interactive goldfish (`engine/game/goldfish-answers.ts`, settings `goldfish_answers_start` and `goldfish_answers_per_cycle`, off by default) gives them held answers, the interaction of Pontus's playgroup (`GOLDFISH_ANSWER_POOL`, plain data; cards with no instant answer at a win are drawn but never cast), cast at our win attempt through the pod's `winAttempt` / `podAnswersWin` / `podLose` / `podWinStopped`.
- Combat's steps (506–511) are one step, `combat`.
- Instant-speed plays on other players' turns: the deck hooks `opponentUpkeep` and `opponentEndStep` at each other player's turn (a goldfish game plays one upkeep and one end step for each living opponent between our turns, `playGoldfishOpponentsTurns` in `turn.ts`; Meren sacrifices there), the pod's answers, and one window at the end of the turn just before ours for a deck with `opponents_end_step` on (`engine/game/instant-speed.ts`: instants, and sorceries with flash from Wizards of Thay, Leyline of Anticipation, Vedalken Orrery, Borne Upon a Wind, Quicken or Emergence Zone).
  - No kill is looked for in that window.
  - With it on, Leyline of Anticipation starts on the battlefield from the opening hand (Azula plays it without the window, so not yet for her).
  - A second window, in our own end step, for a deck with `our_end_step` on (`playOurEndStep`, called from `endTurn` after the end step's triggers and before the cleanup discard; not in the planner's rollouts): the deck's `candidates` see `isInOurEndStep` and offer what is legal at instant speed (`canCastSorceriesNow` is false there without flash); a kill is looked for and goes through `developWin`, so a pod answers it as a main-phase win.
  - The turbo decks' end-step win: Necropotence's cards, then Borne Upon a Wind, Thassa's Oracle and an exiler (Blue Farm).
- A goldfish opponent's library is a number, not cards (unless a deck names decklists for Etali's trigger: the playable exile above).
- Filter lands, Hideaway and Bojuka Bog's exile are not modelled.
- Loops are cut short after their first rounds, as rule 732 (Taking Shortcuts) lets a player do.
- Untap has no step value: nothing happens in it.
