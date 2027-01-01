# Card rules

What each card does, one plain object per card. `card-rules.ts` collects them and runs the right hook at the right moment. To add a card, follow [docs/guides/add-card-rule.md](../../docs/guides/add-card-rule.md).

The goal (Pontus, 2026-11-25): the engine knows what every card does, the deck only decides (what to cast, which target, what a card is worth). A card's rules are one plain object in `engine/card-rules/<topic>.ts`:

```ts
{
  names: ['Eternal Witness', 'Timeless Witness'], // the cards that share these rules word for word
  onEnter(game) { returnBestCardToHand(game); },   // the deck chooses through game.returnToHandValue
}
```

## The hooks

`CardRules` in `card-rule-types.ts` is the full list, with a comment on each. The notes here add which card needed it and who runs it.

- `resolve` (an instant or sorcery resolves)
- `onEnter`
- `onDies` (its own death)
- `onUpkeep` (each of our upkeeps while it is out)
- `onBeginningOfCombat` (our combat: entering the combat step runs `beginningOfCombatTriggers`, turn.ts `moveToStep`; Zopandrel)
- `onOpponentUpkeep` (each opponent's upkeep: the default `opponentUpkeep`)
- `onGoldfishOpponentCastsTwoSpells` (the `busy_opponents` setting: from our turn 3, that many goldfish opponents cast two spells, one noncreature, each turn, run by `playGoldfishOpponentsTurns` after their upkeep; Lotho's Treasure, The Queen of Dale's recruit; never in a pod)
- `onLeaves` and `onAnotherOfOursLeaves` (leave triggers: the default `onLeave`)
- `onAnotherOfOursEnters`
- `onOurPermanentDies` (any of ours dies: runs for each of our permanents and the dead one)
- `onOtherPlayersCreatureDies` (a pod only, with the dead creature's owner as an opponent slot: Massacre Wurm's "that player loses 2 life"; the table passes on creatures only, never a Treasure or a Food)
- `onOurFirstMainPhase` (Ripples of Undeath)
- `onOurCreaturesFightOrBecomeBlocked` (Neyith, Stormsurge Kraken; the pod's combat and fights)
- `onAttacksDefender` (an attacker's part aimed at the defending player, in a pod: Ulamog, the Ceaseless Hunger)
- `onPutIntoOurGraveyard` (Kozilek, Butcher of Truth)
- `onCountersPutOnIt` (`GameCore.addCounters`: Pensive Professor)
- `givesFlashTo` (Radagast)
- `makesOurCreatureSpellsUncounterable` (Rhythm of the Wild)
- `hasUnpayableWard` (Ulamog, the Defiler)
- `onOpponentDiscards` (a pod only: Sangromancer; `GameCore.discard`, an additional cost's discard, Windfall and the pod's wheel announce it with `podAnnounceDiscards`)
- `onOtherPlayersCreatureEnters` (a pod only: Selvala, whose controller-draws check compares with every player's creatures through `greatestPowerAmongOtherPlayersCreatures`; `GameCore.enter` announces a creature only when `mayBeAffectedByOtherPlayers`)
- `opponentsCantGainLife` (Archfiend of Despair: `GameCore.gainLife` asks the other players' permanents)
- `onOpponentSearchesLibrary` (a pod only, with the searcher as an opponent slot: Ob Nixilis, Unshackled; every search of our library goes through `GameCore.searchLibrary`, which announces it once as it ends with `podAnnounceLibrarySearch`, however many cards it takes: a card that takes several lands in one search, such as Cultivate or Skyshroud Claim, calls `fetchLand` inside `searchLibrary`; a deck's own tutor does the same)
- `onOtherPlayerSacrifices` (a pod only: any permanent another player sacrificed, Carmen and Mayhem Devil; `GameCore.sacrifice` announces it with `podAnnounceSacrifice`, and an opponent's edict on us is a sacrifice too: `removeOurPermanent` with `'sacrifice'`)
- `onAttacks` (it attacks; it may return creatures that join the attack, Raph & Mikey)
- `onWeAttack` (we attack while it is out; it may return creatures that join the attack, Undercellar Sweep)
- `onLandfall`
- `onWePlayAnotherLand` (a land drop, not a land put onto the battlefield: City of Traitors)
- `landDropsItGives`
- `ourCreaturesBlockedOnlyByLegendary` (Midnight Pathlighter: `GameCore.evasive` lets every ground creature but the biggest through in a goldfish game, `Game.evasion` says 'legendary' in a pod; `GameCore.fliesNow` is flying from the card or from our cards' keywords: Cloister Gargoyle's `keywordsItGivesTo`, Akroma's Memorial, and `Game.evasion` now says 'flying' for those too)
- `additionalCost` (`{ canPay, pay }`: "as an additional cost to cast this spell", paid by `castAndResolveInstantOrSorcery` after the mana is known to be there; Big Score, Unexpected Windfall, Demand Answers in `draw-spells.ts`; a copy or a free cast doesn't pay it)
- `flashFor` (the spells it lets us cast as though they had flash: `all`, `noncreature`, `sorceries`; `card-rules/flash.ts`; read by `instant-speed.ts`: `mayCastWithFlash(game, card)` and `doPermanentsGiveSorceriesFlash`, which `canCastSorceriesNow` uses)
- `hasFlashWhen` (the card itself has flash now: Scarring Memories while we control an attacking legendary creature)
- `unspentManaBecomesRed` (Ozai: as a step ends, `moveToStep` turns the mana left in the pool into red instead of emptying it; not as a turn begins)
- `whenItCountersSpell` (this counterspell of ours countered a spell in a pod: `GameCore.weCounteredSpell`, called where the pod's counters succeed; Mana Drain adds to `colourlessManaAtNextMainPhase`, which `moveToStep` adds to the pool as our next main phase begins; Codie's `mana_drain_flat` stays a goldfish stand-in, off in a pod)
- `typesPlayableFromGraveyard` (the permanent types it lets us play from our graveyard during our turns, one of each a turn for each such permanent: Muldrotha; `engine/game/graveyard-casting.ts`: the land drop may take a land from the graveyard, `landsPlayableFromGraveyard`, and the deck picks among `permanentCardsCastableFromGraveyard` and casts with `castPermanentFromGraveyard`, through `GameCore.castPermanentFromGraveyard`; a card of several types uses its creature permission last) (extra land drops while it is out; `landDropsFromPermanents` adds them up)
- `beforeFirstDrawEachTurn` (Scion of Halaster)
- `onCreatureCardsMilled` (`millOurselves`)
- `onCardsLeaveOurGraveyard` (once per event: a spell, or `asOneGraveyardEvent`)
- `onWeCast` (a permanent spell we cast, with the mana spent; `GameCore.castPermanent` runs `permanentSpellCastTriggers`)
- `onWeCastSpell` (any spell we cast, a copy we cast too: Pensive Professor, and `card-rules/cast-triggers.ts`: Ruric Thar, Vivi, Fire Lord Azula while `Permanent.isAttacking` (set by `declareAttacking` as attackers are declared, cleared as combat ends), Storm of Saruman, Prismari, Kykar (the choice `creatureToBlinkUntilNextEndStep`), Hullbreaker Horror, Tomb of Horrors Adventurer; "your second spell each turn" is `isOurSecondSpellThisTurn`; `manaSpentOnSpellBeingCast` is the mana paid for an instant or sorcery while its triggers run, `weCastSpellSpending`: Ancient Cellarspawn; every way of casting calls `GameCore.weCastSpell`, which tells a pod (`podAnnounceCast`) and then runs `spellCastTriggers`; a deck that reacts to every spell overrides `weCastSpell`, not `podAnnounceCast`)
- `onWeCastInstantOrSorceryFromHand` (an instant or sorcery cast from our hand, not a free cast from elsewhere: Gale, in `cast-triggers.ts`; `castAndResolveInstantOrSorcery` runs `instantOrSorceryFromHandCastTriggers` after the spell's copies, and a deck that casts a spell its own way calls it at its place: Gale's self-counter; the deck picks the card with the choice `instantOrSorceryToCastFromGraveyard`, which is cast with `castInstantOrSorcery(card, true)`, so timing doesn't matter and it is exiled afterwards)
- `onOurSecondMainPhase` (entering our second main phase runs `secondMainPhaseTriggers`, turn.ts `moveToStep`: Scheming Silvertongue)
- `onEndStep`
- `onOtherPlayersEndStep` ("at the beginning of each end step" has both: Ob Nixilis, the Ascended; `GameCore.otherPlayersEndStep` runs the delayed end step triggers and then these, at each goldfish opponent's end step and each other pod player's; `startOfOtherPlayersTurn` starts `lifeGainedThisTurn` again as another player's turn begins)
- `extraTokensWhenWeCreate` and `replacesTokenWeCreate` (Peregrin Took's Food, Academy Manufactor: `GameCore.createTokenGroup` creates tokens as one event, and `createTokens` goes through it; a token added that way enters untapped, though the others enter tapped)
- `onWeCreateToken` (Mirkwood Bats, Rosie Cotton)
- `onWeGainLife` (`GameCore.gainLife`)
- `onWeSacrifice` and `onWeSacrificeFood` (`GameCore.sacrifice`)
- `onCreatureCardToOurGraveyard` (`GameCore.toGraveyard`, not for a dying permanent's card) and `onCreatureCardLeavesOurGraveyard` (`GameCore.takeCard`; Syr Konrad)
- `onLandTappedForMana` (Crypt Ghast)
- `onOpponentLosesLife`
- `onWeLoseLife`
- `onCombatDamageToPlayer` (Glissa)
- `onOurCreatureDealsCombatDamage` (Ohran Frostfang)
- `onOurCreaturesDealCombatDamage` (one or more of ours, once per combat: Midnight Pathlighter; `creaturesDealtCombatDamageTriggers`)
- `whenCast` ("when you cast this spell": the Eldrazi; it runs after the spell, after our permanents' `onWeCast`, also for free casts: `GameCore.cascade`)
- `annihilator` (the pod's `Game.strike`)
- `onOpponentCasts` (Lurking Predators)
- `onCreaturesAttackUs` (a pod: Thantis)
- the replacement `asAnotherOfOursEnters` (what another creature enters with, before any trigger: riot)
- the static effects `tokenMultiplier`
- `counterMultiplier`
- `manaMultiplier`
- `opponentLifeLossMultiplier`
- `costReduction`
- `powerAndToughnessBonus` (one number, or `{ power, toughness }`; read from the permanent's `effectiveCard`, so a copy has it: Psychosis Crawler and Body of Knowledge, power and toughness equal to the hand)
- `givesOurCreaturesKeywords` and `givesOurCreaturesKeywordsFromGraveyard` (Lavaleaper's haste; Anger, Brawn and Wonder in the graveyard; `GameCore.ourCreaturesHave` asks), and the other players' half of a static effect in a pod: `givesOtherPlayersCreaturesKeywords`
- `otherPlayersCreatureBonus` and `onOtherPlayersLandTappedForMana` (Lavaleaper, Gauntlet of Power; they get the controller's game and the affected player's; `GameCore.otherPlayersPermanentsAffectingUs` asks the arena, and only when `mayBeAffectedByOtherPlayers`, which pod.ts sets when a deck at the table has such a card)

Every trigger runs as many times as it triggers (`triggerCount`: Roaming Throne, whose type is the deck's `chosenCreatureType`; a colour a card names is `chosenColour`; `onAnotherOfOursEnters` also once more per Panharmonicon and Starfield Vocalist: `triggerCountOnEnter`). The static ones and the mana and life triggers run at every power, cost, mana and life check, so `GameCore.mayHaveStaticEffects` skips them until a card with one could be on our battlefield (put permanents there with `putOntoBattlefield`, also in tests), and `rulesOf` keeps each card's rules on its `CardDef` (under a symbol key). A new kind of moment (a cast trigger, an activated ability) gets a new hook when the first card needs it, run from the place the game already handles that moment.

## Who runs the hooks

- `resolveSpellByRules`: the first thing `GameCore.resolve` asks; then the engine's topic files (sacrifice-draw spells, land search, reanimation, blink...) and last the deck's `resolveOther`.
- `triggersOfOthersOnEnter` then `enterTriggerOfCommonCard`, `triggersOnDeath` then `deathTriggerOfCommonCard`, `upkeepOfCommonCards` and `opponentUpkeepTriggers` (both then clear `hasCreatureEnteredSinceLastUpkeep`, Ephara's), `leaveTriggers`, `attackTriggers` (or `attackTriggerOf` and `weAttackTriggers` apart), `landEnterTrigger` (a land's own enter trigger, the Temples' scry 1: `onLandEnter` runs it first, and a deck that overrides `onLandEnter` calls it), `landfallTriggers` (or `landfallTriggerOf` for one permanent), `upkeepOfCommonCards` and `endStepTriggers` (both take the cards a deck runs at its own place: `runsElsewhere`; or `upkeepTriggerOf`, `endStepTriggerOf`), `ourPermanentDiesTriggerOf` (one permanent's, for a deck with death cards of its own in the same loop), `tokensWeCreate`, `tokenCreatedTriggers`, `lifeGainTriggers`, `sacrificeTriggers`: the engine's default `onEnter` / `onDies` / `upkeep` / `onAttack` / `onLandEnter` call them, and a deck that overrides those hooks calls them where it wants them (so a card's rule there runs only for the decks that call it).

## The rules a card rule follows

- The card says what may be taken, the deck chooses within it: a rule calls a `GameCore` choice method wherever the card asks its controller to choose (`chooseLandToFetch`, `creatureToSacrificeFor`, `cardToPutInGraveyard`, `keepsCardFromTaintedPact`, `chosenCreatureType`, `chooseMode`...); the default is a sensible rule, a deck overrides it.
- Each permanent triggers on its own: rules look at permanents, not names, so token copies trigger too. Stolen cards keep their engine rules.
- A deck keeps its trigger order through `orderSimultaneousTriggers` or by calling a dispatcher at its own place (the order of simultaneous triggers is the controller's choice).
- A goldfish game has stand-ins, a pod the real thing (Breach the Multiverse: a 5/5 stand-in from each goldfish opponent, a real card in a pod).
- Deck planning stays in the deck: Gale's kill search, Codie's solver and Azula's combos keep their own model of the cards (what a line of moves would do, not the game's rules).
- A deck may name cards for strategy (what to cast first, what a card is worth), never to make a card do what its text says.

**Whose permanents count.** Each player's game has only its own battlefield, so our hooks see our permanents only: an opponent's creature entering or dying never reaches `onAnotherOfOursEnters` or `onOurPermanentDies`, which matches "you control". A card whose text also counts other players' creatures ("whenever another creature dies": Blood Artist, Elenda, Cordial Vampire) needs `onOtherPlayersCreatureDies` for that half; the pod calls it (`GameCore.onOtherPlayersCreatureDies`, through `announceDeath`). A permanent that changes control doesn't enter (`giveControlTo`); when it dies, its controller's game runs the death.

**What a rule doesn't model** is a comment on the card that starts with `CHECK WHEN ANOTHER DECK PLAYS IT:`: a half of the text not done yet, or a choice that suits only the decks playing it now (Lotus Cobra's colour). When a deck is added (the `/add-deck` skill), each card of its list that has engine rules is looked up in `engine/card-rules/` and every such comment is read and fixed if the new deck needs it.

**Targeting an opponent:** A "target opponent" or "any target" effect gets its target from `GameCore.targetOpponentFor(sourceName, lifeLoss)` (or `targetOpponentLosesLife` / `drainOne`): null means no one is alive or the target countered it (a pod: Siren Stormtamer), and then the whole spell or ability does nothing. A spell with several targets asks `isTargetingCountered` for each (Crackle with Power). `chooseTargetOpponent` is only for choices that don't target (combat). Whether to counter is the target's `wantsToCounterTargetingUs` (default: only when it would kill; `lifeLoss` is before doublers such as Bloodletter of Aclazotz).

Moving a deck's card here changes every deck whose list plays it and reaches the hook, so a move is IDENTICAL only for a card no other deck plays (or whose other decks never reach the hook). A card that two decks code differently gets one version, with a before / after.

## Mechanics and the state they use

### Lands as creatures

`GameCore.areAllLandsCreatures` (Natural Affinity's `areAllLandsCreaturesThisTurn`, Nature's Revolt's hook `makesAllLandsCreatures`), `areOurLandsCreatures` (also Sylvan Awakening's `areOurLandsCreaturesWithHasteUntilOurTurn`) and `doOurLandsHaveHaste`; `beginNextTurn` ends both flags, and `manaSourceKindOf` gives no mana for a land creature that entered this turn without haste (`card-rules/lands-as-creatures.ts`).

### Epic

Where: `engine/game/epic.ts`.

An epic spell cast goes to `GameCore.epicSpells`; then `canCastSpells` is false (`castPermanent` and `castInstantOrSorcery` refuse), and `upkeepTriggersOfTheGame` resolves a copy of each (Endless Swarm, Eternal Dominion's `putCardFromOpponentLibrary` in `card-rules/epic.ts`). Kodama of the East Tree (`onLandfall` and `onAnotherOfOursEnters`, the choice `permanentCardToPutFromHand`), Retreat to Coralhelm and Elven Raft-Steerer (the choice `creatureToUntapOnLandfall`) are in `landfall.ts`.

### Edicts

Where: `card-rules/edicts.ts`.

Each player sacrifices a creature: `podEdict` for a pod's opponents, the choice `creatureToSacrificeToEdict` for ours (D'Ghor Bloodletter's other mode is the choice `shouldShrinkAllOtherCreatures`; Deadly Brew returns `cardToReturnToHand`).

### Modes and the opponents' side

A card with modes asks the deck (`chooseMode(source, modes)`, by default the first; `creatureCardToReturn`; Vindictive Lich's `chooseVindictiveLichTargets`), so any deck that plays it gets the whole card and only scores the choice (`card-rules/modal-death-triggers.ts`: Junji, Vindictive Lich). What a rule does to an opponent goes through `GameCore` (`opponentCreaturePower`, `cardsInOpponentHand`, `opponentSacrificesCreature`, `opponentDiscards`, `creatureCardsOfOpponentGraveyard`, `stealCardFromGraveyard`): nothing in a goldfish game, the arena in a pod (`Game`).

### Persist

`GameCore.returnWithPersist`, run by `onDies`. `hasNonlandPermanentLeftThisTurn` is set by `takeFromBattlefield` and cleared by `beginNextTurn` (Decode Transmissions' void).

### Prepared

Where: `engine/game/prepared.ts`.

`Permanent.isPrepared`; a creature whose text says "enters prepared" is prepared as `GameCore.enter` makes it.

- `preparedSpellOf(card)` is the spell on its back (read from the back face in `data/cards.json`, a card of its own, so its rule resolves it: Demonic Tutor, Sign in Blood, Rampant Growth, Reanimate, All Aboard, Ancestral Recall in `card-rules/prepared.ts`); `GameCore.castPreparedSpell(permanent)` pays its cost and casts a copy, which unprepares it; the deck decides when.
- What prepares a creature again is its rule (`becomePrepared`: Emeritus of Woe at our end step with `creaturesDiedThisTurn` of 2 or more, Scheming Silvertongue as our second main phase begins, Grave Researcher at upkeep, Emeritus of Ideation as it attacks, exiling the choice `cardsToExileFromGraveyard(8)`).
- Shared state a rule needs is on `GameCore`:
  - airbend is `airbendOurPermanent` (a return to hand; `card-rules/airbend.ts`) and `podBounceEveryOpponentsCreatures` (Avatar's Wrath)
  - `podBounceEveryPermanentOfColour` (Wash Out, its colour the deck's `chosenColour`; false in a goldfish game, where the rule returns only ours)
  - `isDamageToUsPreventedUntilOurTurn` (Morningtide's Light: `startTurn` clears it, `Game.fogPrevent` reads it; a deck's own fog calls `super.fogPrevent` first)
  - `Permanent.useLimitedAbility(ability, timesEachTurn)` for "once (twice) each turn" (each permanent's `usesThisTurn`, cleared as each turn begins; `isLimitedAbilityLeft`)
  - `isSacrificing`
  - `drainOne` / `drainAllOpponents`
  - `extraLandDropsThisTurn`
  - `biggestCreature`
  - `millOurselves`
  - `creaturesInGraveyard`
  - `tutorToGraveyard`
  - `rollD20`
  - `opponentHasMoreLands` (Land Tax: an estimate, we don't see their lands)
  - `hasCreatureEnteredSinceLastUpkeep`
  - `hasNoMaximumHandSizeForTheGame` (Sea Gate Restoration)
  - `hasCreatedTokenThisTurn` (Idol of Oblivion)
  - `foodsSacrificedThisTurn` (Elanor Gardner), the choices `paysToDraw` (Dawn of Hope, Well of Lost Dreams, Mentor of the Meek)
  - `creatureForCounter`
  - `tokenToSacrificeFor` (Shire Shirriff)
  - `chooseTokenToCreate` (Tireless Provisioner)
  - `wantsLandFor` (Unlucky Cabbage Merchant)
  - `handCardsToDiscardAndRedraw` (Flux)
  - `instantOrSorceryToPutOnTop` (Mystic Sanctuary)
  - `creatureToSacrificeFor` (Disciple of Bolas)
  - `wantsToReturnToHand` (Haru-Onna and Kiri-Onna on a Spirit or Arcane cast, `permanents.ts`)
  - `creatureCardForMerenToReturn`
  - `landToPutFromHand` and `putLandFromHand` (Growth Spiral)
  - `useAdditionalLandDrop` (Explore)
  - `dealDamageToEachOpponent` (Syr Konrad; Gale routes it through its kill search's opponents)
  - `reanimationValue` (the creature a reanimation spell of `REANIMATION_SPELLS` returns: Gale's Unearth and Zombify by its kill roles), the goldfish opponents (`goldfishOpponentHandSize`, `opponentsWheelTheirHands` for Windfall, `mostCardsInAnOpponentsHand`, `opponentsTappedLands`, `millEachOpponent`, `creatureCardsInOpponentGraveyard` and `exileCreatureCardsFromOpponentGraveyard` (Crypt Incursion; its target is the choice `graveyardWithMostCreatureCards`), `stealCreatureCards` with `enterFromAnotherGraveyard`: a 5/5 `STOLEN_CREATURE` stand-in in a goldfish game, the real cards in a pod, where `Game` overrides them through the arena's `cardsOfGraveyard` and `millOpponent`), the pod hooks (`podEdict`, `podSnipe`, `podSnipeUpTo` returning how many it took, `podFightBestCreature`)
  - in `blink.ts`, `bestCreatureToBlink` and `blinkBestCreature` (the deck's `blinkValue` picks).

### The monarch

Where: rule 724.

`GameCore.isMonarch` and `becomeMonarch` (Grave Venerations, Regal Behemoth in `monarch.ts`); the monarch draws as its end step begins (`endStepTriggersOfTheGame`, run by `moveToStep` before the deck's `endStep`), and in a pod the table keeps one monarch (`PodTable.becomeMonarch`), combat damage to the monarch takes it (`pod-combat.ts`, as for the initiative), attackers prefer the monarch, and a monarch who leaves passes it to the active player (`PodTable.passTo`, shared with the initiative).

### Speed

Where: rule 702.179.

`GameCore.speed` (0 to 4) in `engine/game/speed.ts`; a permanent or land whose text starts "Start your engines!" gives speed 1 as it enters (`enterTriggerOfCommonCard`, `landEnterTrigger`), and `damageOpponent` raises it once in each of our turns (`isOurTurn`: not in a goldfish opponent's end-step window; in a pod the arena's `isTurnOf`). Max-speed abilities read `hasMaxSpeed` (Muraganda Raceway's mana, Avishkar Raceway's draw in `card-rules/speed.ts`); a land's rule may give its `manaSourceKind`.

### Drawing

Where: rules 121, 614.

`GameCore.draw` decides each draw's replacements before any card of it is drawn (a trigger can't resolve in the middle: Crawler's drain giving Vnwxt max speed waits): each permanent whose `drawsTwoInstead(game, permanent)` applies replaces it once, and the two draws it makes may be replaced by the others (Vnwxt and Teferi's Ageless Insight: four; `isFirstDrawOfOurDrawStep` is Teferi's exception).

- Then each card is drawn (`cardsDrawnThisTurn` counts it) and the `onWeDrawCard` triggers run in `orderSimultaneousTriggers` order, each again for every Krang (`drawTriggerCount`).
- A draw from an empty library (`drawFromEmptyLibrary`) loses the game (`died`, rule 704.5b) unless a permanent's `insteadOfDrawingFromEmptyLibrary` replaces it (Laboratory Maniac and Jace win: `winTheGame`, `wonTheGameBy`; Ormos, Living Conundrum); `emptyLibraryReplacementToApply` picks one, by default one that `winsTheGame`.
- The draw triggers and replacements read `effectiveCard(permanent)`.

### Auras and Equipment

Where: `engine/game/attachments.ts`.

A creature keeps the cards attached to it (`Permanent.attached`, copied with the game). An Equipment's rule has `attachment: 'equipment'` and `equipAbility(cost)` (`activateAbility(equipment, 'equip', [creature])`, else the choice `creatureToEquip`); an Aura's (`attachment: 'aura'`) calls `attachAuraAsItEnters` in its `onEnter` (the choice `creatureToEnchant`; with no creature it goes to the graveyard, and when its creature leaves too). What they give is `powerAndToughnessBonus` and `keywordsItGivesTo` for the creature they are attached to (`isAttachedTo`): haste for `canAttack`, 'unblockable' for `evasive`, shroud and hexproof for `podCanTarget` and the pod's abilities; `whenAttachedCreatureAttacks` runs in `attackTriggerOf` after the attacker's own trigger (`card-rules/auras-and-equipment.ts`).

### Alternate wins

A rule calls `GameCore.winTheGame(how)` (Twenty-Toed Toad, and Fblthp on `onOurCreaturesDealCombatDamage`, in `card-rules/alternate-wins.ts`); the cleanup discard is to `maximumHandSize` (none, twenty with the Toad, or seven).

### Copy effects

Where: rule 707.

`GameCore.becomeCopy(permanent, card)` sets `Permanent.copyOf` (Aurora Shifter, its copy chosen by `creatureToBecomeACopyOf`); `effectiveCard` and `countOnBattlefield` read it. Slick Imitator copies `GameCore.lastSpellCast` (`card-rules/copies.ts`, through `copySpell`).

### Mana for creatures' abilities

`GameCore.isPayingForCreatureAbility` is set while a creature's activated ability is paid (`whilePayingFor` in `activated-abilities.ts`); a rule's `manaForCreatureAbilities` kind is a source only then (Shang-Chi, `AA`: two of one colour). `letsCreatureAbilitiesSpendAnyColour` (Agatha's Soul Cauldron) makes a creature's ability cost generic (`manaCostNow`).

### A mana ability that costs {G}

Where: Selvala, `manaAbilityCostsGreen`.

Her kind names what she nets (X - 1) and is a source only while a {G} is in the pool; tapping her spends it (`tapForMana`). The greedy payment taps a green source to feed her when nothing else makes what is short (`feedingGreenSource`), the search counts her as fed (`manaSourceKindIfFedGreen`), and with her out a generic cost spends the pool's {G} last.

### A mana ability with no {T}

Where: Tinder Wall, Wild Cantor: "Sacrifice this creature: Add ...".

`hasManaAbilityWithoutTap` lets a summoning-sick creature be a source; with `isSacrificedForMana` it is spent last and sacrificed.

- A spell whose additional cost sacrifices a creature after the mana (Eldritch Evolution) pays its mana without such creatures when the cost would have none left (`casting.ts`).
- Lion's Eye Diamond has no mana kind (a payment would discard the hand): only a deck activates it.
- The deck hook `rankAdjust` also sees the kinds of `extraRank` (two- and three-colour lands, `A3`...).

### Text boxes

`GameCore.exchangeTextBoxes(first, second)` sets `Permanent.textBoxOf` on both (Deadpool, Trading Card as he enters, the choice `creatureToExchangeTextBoxWith`, default none); `rulesOfPermanent(permanent)` reads it for the activated abilities and the upkeep trigger, the other hooks read the card's own rules. The cards are in `card-rules/draw-triggers.ts`.

### Granted activated abilities

`activatedAbilitiesOf(game, permanent)` in `activated-abilities.ts` is every activated ability a permanent has now: its own (`rulesOfPermanent`), those of the creature cards in `cardsExiledWithIt` of a permanent whose rule has `givesAbilitiesOfExiledCreatureCards` while it has a +1/+1 counter (Agatha's Soul Cauldron, whose 'exile' takes the choice `creatureCardToExileWithCauldron`), and for Marvin those of our other creatures; `abilityOfPermanent` looks there.

### Becomes tapped

The hook `onBecomesTapped(game, permanent)` (Gran-Gran's loot) runs when a {T} ability of it is activated, when it attacks in a goldfish game, and when a committed payment tapped it for mana: then it waits in `tappedForManaWaiting` until the card paid for has left our hand (`runBecameTappedTriggers`, called by the casts in `casting.ts` and by `activateAbility`).

### Earthbend

`GameCore.earthbend(count)` makes the choice `landToEarthbend` a 0/0 creature with haste that is still a land (`Permanent.isEarthbent`, read by `isCreature` and `isCreatureNow`) with `count` +1/+1 counters (Badgermole Cub; its return to the battlefield when it dies is not modelled). Deadpool's exchange is "as he enters", so he gets the other card's enters trigger.

### Token copies with an exception

Where: rule 707.9b.

`makeTokenCopy(card, { power, toughness, colour, creatureTypes })` in `engine/cards/cards.ts` is the card (its name, so its rules, its cost, text, keywords, card types and supertypes) with the new power, toughness, colour and creature types only (Ardyn's Starscourge, in `token-copies.ts`); enter it with `createTokens`, and `hasCreatureType` reads its own type line.

### Keywords for some of our creatures

The hook `keywordsItGivesTo(game, permanent, creature)` (Ardyn: Demons have menace, lifelink and haste); `hasOwnKeyword` asks it, and the haste of `canAttack` and the pod's forced attacks and the lifelink of `gainLifeFromLifelink` read `hasOwnKeyword`.

### Activated and loyalty abilities

Where: rules 602 and 606.

A rule lists `activatedAbilities` (each with its `name`, `manaCost`, `tapsIt`, `loyalty`, `canActivate` and `resolve`), and a planeswalker its `startingLoyalty` (`Permanent.loyalty`, set by `putOntoBattlefield`).

- `GameCore.activateAbility(permanent, name)` pays the costs and resolves it (`engine/game/activated-abilities.ts`; a planeswalker with no loyalty left goes to the graveyard); the deck decides when.
- `playTurn` calls `useLoyaltyAbilities` at the start of the first main phase and after each main phase's development (a planeswalker cast there), one loyalty ability a turn for each (`Permanent.loyaltyAbilityTurn`); `chooseLoyaltyAbility(permanent)` picks it, by default the card's own `chooseLoyaltyAbility` (Professor Dellian Fel in `planeswalkers.ts`).
- `activateAbility`'s third argument `chosen` is what the deck picked for the cost (Witch's Oven's creature, Lobelia's artifact, Savvy Hunter's Foods; `abilities.ts`); without it the rule asks `creatureToSacrificeFor`, `artifactToSacrificeFor` or `foodsOnBattlefield` (a pick of the wrong type, or no longer on our battlefield, can't pay the cost: `creatureToSacrifice`, `creatureOrArtifactToSacrifice`); "one mana of any color" asks `colourOfAnyColourMana` (Phyrexian Altar), and Trading Post's discard asks `cardToDiscardFor`.
- The Food and Clue tokens have theirs too ('eat', 'draw'), and the hook `reducesAbilityCostOf(game, permanent, abilityPermanent)` takes generic mana off another permanent's abilities (Sam, Loyal Attendant: a Food's cost {1} less).
- A card in our graveyard has `graveyardAbilities`, run by `activateFromGraveyard(card, name, chosen)` (Cauldron Familiar's return).
- Only a loyalty ability is logged by the engine; another ability's rule logs what it does.
- With {T} in the cost the permanent is tapped before the mana is paid, so a mana source can't pay for its own ability (Dungeon Map, Rogue's Passage).
- A card in hand has `handAbilities`, run by `activateFromHand` (the Spirit Guides).
- The hook `manaSourceKind(game, permanent)` says what a permanent that is no land or rock taps for (Legion's Landing once it is Adanto, Gilded Goose with a Food, The Notary Hobbits, Selvala); `manaSourceKindOf` asks it, and a summoning-sick creature makes none.
- `onTappedForMana(game, permanent)` is what its mana ability does besides the mana (Gilded Goose eats a Food, Pristine Talisman gains 1 life): `payCost` runs it for each source a committed payment tapped.
- `spellOnlyMana(game, permanent, spell)` is mana for some spells only (Helga: her power, for creature spells of mana value 4 or more); `engine/game/spell-only-mana.ts` has `spellOnlyManaFor`, `costAfterSpellOnlyMana` and `castWithSpellOnlyMana` (it taps the source for what the spell needs, in the rule's `spellOnlyManaColour` or else the colour the spell needs most, so none is left in the pool; `paySpellOnlyManaCost` is a cost besides {T}: Master of Dark Rites' sacrifice).
- A mana ability that costs more than {T} has `manaMade` (Cabal Coffers): the planner tries it like a ritual (`manaAbilityCandidatesThatHelp` in `planner.ts`).
- `makesEveryLandASwamp` (Urborg) is read by `GameCore.isEveryLandASwamp`: `swampTyped`, a land's {B} in `manaSourceKindOf` and the enters-tapped checks (`card-rules/black-mana.ts`).
- Rogue's Passage gives `'unblockable'` until end of turn (`giveUntilEndOfTurn`); `GameCore.evasive` reads it.

### X of a permanent spell

`GameCore.castPermanentWithX(card, x)` pays X with the rest of the cost (`castPermanentSpell`), and the card's enter rule reads `xOfSpellBeingCast` (0 otherwise: Farmer Cotton's tokens, Fated Firepower's fire counters in `otherCounters`).

### Delayed triggers

Where: rule 603.7.

`GameCore.atBeginningOfNextEndStep(source, card)` keeps one (`delayedTriggersAtNextEndStep`), and at the beginning of the next end step the source card's `atNextEndStep` acts on the card (Avacyn, Angel of Horror in `graveyard-creatures.ts`). Our end step runs them as it begins (`endStepTriggersOfTheGame`, before the monarch's draw and the deck's `endStep`), a goldfish opponent's before its `opponentEndStep`, and in a pod the other players' at the end of each turn (`runDelayedTriggersAtEndStep`); one made while they run waits for the next end step. Blink's returns at the end step (`blink.ts`) keep their own list.

### Until end of turn

`GameCore.giveUntilEndOfTurn(permanent, { power, toughness, keywords, firebending })` puts an effect on a permanent there now (`Permanent.untilEndOfTurn`; a creature that enters later doesn't get it: Craterhoof, Pyrewood Gearhulk, Zopandrel, Goreclaw, Sozin's Comet, in `until-end-of-turn.ts`). `power`, `toughness`, `hasOwnKeyword` (printed or given; the pod's trample, menace and vigilance ask it) and `firebendingOf` read it, and `endUntilEndOfTurnEffects` ends it at cleanup: after `endTurn` in `playTurn` and the planner's rollouts, and in a pod for the other players' permanents at the end of each turn. Counters that aren't +1/+1 are `Permanent.otherCounters` (Airbender Ascension's and Firebender Ascension's quest counters, Mindsplice Apparatus's oil counters; unset until a permanent gets one, so a printed permanent stays the same).

### Order

Triggers that happen together run in `orderSimultaneousTriggers` order (the controller's choice; default battlefield order).

### Copies

Each permanent triggers on its own, and a copy is "another" permanent (a rule compares permanents, never names). A rule never decides for the deck: wherever the card's text lets its controller choose, it asks the game (`cardValue`, `battlefieldValue`, `returnToHandValue`, `chooseTargetOpponent`, `chooseLandToSacrifice`, `libraryCardsToKeep`, `cardToPutInGraveyard`, `tutorTarget` through `doTutor`, `chooseLandToFetch`, `chooseAnyLandToFetch` for a search for any land card: Sylvan Scrying, Crop Rotation...). Two rules for the same name throw when the engine loads.

## Special casts

An adventure is the rule's `adventure`, cast with `castAdventure`, the permanent half later with `castFromAdventure` (`engine/game/adventures.ts`); offering is `offeringType`, with `offeringCost` and `castWithOffering` (`engine/game/offering.ts`); `allowsCastingFromTopOfLibrary` with `GameCore.castFromTopOfLibrary` (the solved Case); `castInstantOrSorceryWithX` for an X spell (its X is paid with the cost, the spell and its copies resolve with the mode `x=N`).

- The Moonfolk are `card-rules/moonfolk.ts` (`RETURN_LANDS`; the choices `landsToReturnFor`, `landToUntapFor`, `opponentToMill`); Uyo copies `instantOrSorceryBeingCast`.
- Evoke and escape are the rule's `evokeCost` and `escape`, with `castWithEvoke` and `castWithEscape` (`engine/game/alternative-casts.ts`; the choice `cardsToExileForEscape`).
- A spell with a pick of ours (Saw in Half's target, Eldritch Evolution's sacrifice) is cast with `castInstantOrSorceryChoosing` (`card-rules/creature-spells.ts`; so are Victimize, Village Rites, Corrupted Conviction and Diabolic Intent, whose sacrifice is `SACRIFICE_A_CREATURE`, and a bargained Beseech the Mirror, whose pick is what is sacrificed); an additional cost with `isPaidAfterMana` lets the sacrificed creature tap for the spell first.
- `isExhaust` makes an ability once for each permanent.
- `abilityManaCost(permanent, name)` is what an ability costs after the reducers (`leavesAbilityCostAtLeastOneMana`: Biomancer's Familiar, Training Grounds, Heartstone).

## Cards still handled elsewhere

Cards still handled outside `card-rules/` (to move here step by step): the per-card tables (`ANSWERS`, `BLINK_SPELLS`, `SACRIFICE_DRAW_SPELLS`, `LAND_SEARCH`, `REANIMATION_SPELLS`), the if-chains in the other topic files of `engine/game/`, Baleful Strix and the untap-on-enter cards in `GameCore.enter`, Windfall in `Game.resolveOther`, and the decks' own card code.

U1c moved the decks' card rules to the engine (closed 2026-12-03). Left on purpose as the decks' own models of what a line of moves would do: Gale's kill search and how its lines are played (`kill-play.ts`: what the mill spells do to the opponents, casualty, Singularity Rupture, The Mindskinner's attack), Codie's solver, Azula's combos, Aesi's loop planner, and Edgar's pod explosion with Evereth (`declareExplosion`). The deck keeps the order of a play of several cards (Gale's self-counter casts both spells itself, then asks `weCounteredOurOwnSpell` for what the counterspell gives: the hook `whenItCountersOurSpell`).
