/**
 * What a card rule can say: one optional hook per moment in the game (CardRules), and the shape of an activated ability.
 * card-rules.ts runs the hooks. To add a card: docs/guides/add-card-rule.md.
 */
import type { CardDef, Cost } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { ManaPool, Permanent, Zone } from '../game/game-types';

/** An activated ability of a permanent (rule 602), or a planeswalker's loyalty ability (rule 606). The rule says what
 *  it costs and what it does; the deck says when to activate it (GameCore.activateAbility) and which loyalty ability
 *  to use each turn (GameCore.chooseLoyaltyAbility). engine/game/activated-abilities.ts pays and resolves it. */
export interface ActivatedAbility {
  /** What the deck and the log call it: the loyalty cost ("+2", "0", "-3") or a short name ("draw"). */
  name: string;
  /** A loyalty ability: the loyalty it adds (+2) or removes (-3). One a turn for each planeswalker, in a main phase. */
  loyalty?: number;
  /** The mana it costs ("{1}"). */
  manaCost?: string;
  /** {T} is part of its cost (a creature must not be summoning sick). */
  tapsIt?: boolean;
  /** An exhaust ability: each permanent activates it only once (Liliana the Repentant). */
  isExhaust?: boolean;
  /** A mana ability that costs more than {T} (Cabal Coffers): the mana it would add now. The planner tries it like a
   *  ritual (planner.ts); resolve adds the mana. */
  manaMade?(game: GameCore, permanent: Permanent): Partial<ManaPool>;
  /** Can it be activated now, besides the costs above (a target, something to sacrifice)? `chosen`: as for resolve. */
  canActivate?(
    game: GameCore,
    permanent: Permanent,
    chosen: Permanent[],
  ): boolean;
  /** What it does, with the rest of its cost (a sacrifice). `chosen`: the permanents the deck picked for that cost;
   *  when it is empty, the rule asks a GameCore choice method. */
  resolve(game: GameCore, permanent: Permanent, chosen: Permanent[]): void;
}

/** An ability activated while the card is in our graveyard or hand (Cauldron Familiar: "Sacrifice a Food: return
 *  this card from your graveyard to the battlefield"; Elvish Spirit Guide: "Exile this card from your hand: add {G}").
 *  GameCore.activateFromGraveyard and activateFromHand run it. */
export interface ZoneAbility {
  name: string;
  /** Can it be activated now? `chosen`: as for resolve. */
  canActivate?(game: GameCore, card: CardDef, chosen: Permanent[]): boolean;
  /** What it does, with its cost. `chosen`: the permanents the deck picked for the cost, or empty. */
  resolve(game: GameCore, card: CardDef, chosen: Permanent[]): void;
}

/** An additional cost of a spell (CardRules.additionalCost). What is given up is the game's choice (discardValue). */
export interface AdditionalCost {
  canPay(game: GameCore, spell: CardDef): boolean;
  pay(game: GameCore, spell: CardDef): void;
  /** Paid after the mana: a sacrificed creature may be tapped for it first (Eldritch Evolution). */
  isPaidAfterMana?: boolean;
}

/** How a spell was cast, for a rule that cares. */
export interface HowCast {
  fromGraveyard: boolean;
  /** The chosen mode, or for an X spell 'x=N'; null when there is none. */
  mode: string | null;
}

/** One card's rules. Every hook is optional: a card has only the ones its text has.
 *
 * Whose permanents a hook sees: each player's game has only its own battlefield, so "you control" is built in. Our
 * hooks run for our permanents only (an opponent's creature entering or dying never reaches onAnotherOfOursEnters or
 * onOurPermanentDies); a card whose text also counts other players' creatures ("whenever another creature dies") adds
 * onOtherPlayersCreatureDies, which only a pod calls. A permanent that changes control doesn't enter (no enter
 * triggers); when it dies, its controller's game runs the death. */
export interface CardRules {
  /** The card, or the cards that share these rules word for word. */
  names: string[];
  /** An instant or sorcery resolves (it goes to the graveyard afterwards; the engine does that). */
  resolve?(game: GameCore, spell: CardDef, howCast: HowCast): void;
  /** Its enter trigger. */
  onEnter?(game: GameCore, permanent: Permanent): void;
  /** Its own death trigger (it is already off the battlefield). */
  onDies?(game: GameCore, permanent: Permanent): void;
  /** At the beginning of our upkeep, while it is on the battlefield. */
  onUpkeep?(game: GameCore, permanent: Permanent): void;
  /** One or more of our creatures fought, or became blocked in a pod's combat, while it is on the battlefield
   *  (Neyith of the Dire Hunt, Stormsurge Kraken). `creatures` are the ones that did. */
  onOurCreaturesFightOrBecomeBlocked?(
    game: GameCore,
    permanent: Permanent,
    creatures: Permanent[],
    isFight: boolean,
  ): void;
  /** It attacks opponent `slot` in a pod (the defending player's part: Ulamog, the Ceaseless Hunger). */
  onAttacksDefender?(game: GameCore, permanent: Permanent, slot: number): void;
  /** One or more +1/+1 counters were put on it (GameCore.addCounters: Pensive Professor). */
  onCountersPutOnIt?(game: GameCore, permanent: Permanent): void;
  /** This card was put into our graveyard from anywhere (Kozilek, Butcher of Truth). */
  onPutIntoOurGraveyard?(game: GameCore, card: CardDef): void;
  /** While it is on the battlefield: this card of ours may be cast as though it had flash (Radagast). */
  givesFlashTo?(game: GameCore, permanent: Permanent, card: CardDef): boolean;
  /** An opponent's removal aimed at it is countered (a ward the caster never pays: Ulamog, the Defiler). */
  hasUnpayableWard?: boolean;
  /** While it is on the battlefield: our creature spells can't be countered (Rhythm of the Wild). */
  makesOurCreatureSpellsUncounterable?: boolean;
  /** Green spells we cast can't be countered (Allosaurus Shepherd). */
  makesOurGreenSpellsUncounterable?: boolean;
  /** While it is on the battlefield: our spells can't be countered (Hexing Squelcher). */
  makesOurSpellsUncounterable?: boolean;
  /** While it is on the battlefield: our instant and sorcery spells have split second (Samut, Tyrant of Naktamun). */
  givesOurInstantsAndSorceriesSplitSecond?: boolean;
  /** At the beginning of our combat, while it is on the battlefield. */
  onBeginningOfCombat?(game: GameCore, permanent: Permanent): void;
  /** A goldfish opponent cast two spells this turn, one of them noncreature (the busy_opponents setting): "a player
   *  casts their second spell", "an opponent casts their first noncreature spell" (Lotho, The Queen of Dale). */
  onGoldfishOpponentCastsTwoSpells?(game: GameCore, permanent: Permanent): void;
  /** At the beginning of each opponent's upkeep, while it is on the battlefield. */
  onOpponentUpkeep?(game: GameCore, permanent: Permanent, slot: number): void;
  /** Its own leave trigger ("when this leaves the battlefield": it is already off the battlefield). */
  onLeaves?(game: GameCore, permanent: Permanent): void;
  /** Another permanent of ours left the battlefield (died, blinked, removed), while this one is on the battlefield. */
  onAnotherOfOursLeaves?(
    game: GameCore,
    permanent: Permanent,
    left: Permanent,
  ): void;
  /** Another permanent of ours entered while this one is on the battlefield ("whenever another creature you control
   *  enters"). */
  onAnotherOfOursEnters?(
    game: GameCore,
    permanent: Permanent,
    entered: Permanent,
    from: Zone,
  ): void;
  /** A permanent of ours died: runs for each of our permanents on the battlefield and for the dead one itself
   *  ("whenever this or another creature you control dies"; permanent === dead when it is itself). */
  onOurPermanentDies?(
    game: GameCore,
    permanent: Permanent,
    dead: Permanent,
  ): void;
  /** A land entered under our control while this is on the battlefield (landfall: "a land you control enters"). */
  onLandfall?(game: GameCore, permanent: Permanent, land: Permanent): void;
  /** We play a land (a land drop, not a land put onto the battlefield) while this is on the battlefield (City of
   *  Traitors: "When you play another land, sacrifice"). engine/game/land-play.ts runs it before the land enters. */
  onWePlayAnotherLand?(game: GameCore, permanent: Permanent): void;
  /** The permanent types it lets us play from our graveyard during our turns, a card of each type once a turn
   *  (Muldrotha; engine/game/graveyard-casting.ts). */
  typesPlayableFromGraveyard?: string[];
  /** While it is on the battlefield, our creatures can't be blocked except by legendary creatures (Midnight
   *  Pathlighter): GameCore.evasive, Game.evasion. */
  ourCreaturesBlockedOnlyByLegendary?: boolean;
  /** "As an additional cost to cast this spell" (Big Score: discard a card): paid as an instant or sorcery is cast
   *  (engine/game/casting.ts), after the mana is known to be there; a copy doesn't pay it. */
  additionalCost?: AdditionalCost;
  /** The damage it adds whenever a source of ours deals damage to an opponent (Fated Firepower: its fire counters);
   *  GameCore.damageOpponent adds it, opponentLosesLife (life loss) doesn't. */
  extraDamageToAnOpponent?(game: GameCore, permanent: Permanent): number;
  /** The spells it lets us cast as though they had flash: 'all' (Leyline of Anticipation), 'noncreature' (Valley
   *  Floodcaller) or 'sorceries' (Wizards of Thay); engine/game/instant-speed.ts. */
  flashFor?: 'all' | 'noncreature' | 'sorceries';
  /** The card itself may be cast as though it had flash now (Scarring Memories: while we control an attacking
   *  legendary creature). */
  hasFlashWhen?(game: GameCore): boolean;
  /** "If you would lose unspent mana, that mana becomes red instead" (Ozai): engine/game/turn.ts moveToStep. */
  unspentManaBecomesRed?: boolean;
  /** While it is on the battlefield, every land is a 2/2 creature (Nature's Revolt; GameCore.areAllLandsCreatures). */
  makesAllLandsCreatures?: boolean;
  /** While it is on our battlefield, every land is a Swamp too, so it can tap for {B} (Urborg, Tomb of Yawgmoth;
   *  GameCore.isEveryLandASwamp). */
  makesEveryLandASwamp?: boolean;
  /** The additional land drops it gives each turn while it is on the battlefield. */
  landDropsItGives?(game: GameCore, permanent: Permanent): number;
  /** Another player's creature died (a pod only), while this is on our battlefield ("whenever another creature
   *  dies" counts theirs too). ownerSlot: the opponent slot of the player whose creature it was. */
  onOtherPlayersCreatureDies?(
    game: GameCore,
    permanent: Permanent,
    dead: Permanent,
    ownerSlot: number,
  ): void;
  /** While it is on the battlefield: opponent `drawerSlot` drew its `drawNumber`th card of this turn (Smothering
   *  Tithe; "their second card each turn": Faerie Mastermind, Gleaming Splendor). A goldfish opponent's draws are the
   *  ones our cards make (GameCore.opponentDraws). */
  onOpponentDrawsCard?(
    game: GameCore,
    permanent: Permanent,
    drawerSlot: number,
    drawNumber: number,
  ): void;
  /** A pod, while it is on the battlefield: opponent `searcherSlot` searched its library (Ob Nixilis, Unshackled). */
  onOpponentSearchesLibrary?(
    game: GameCore,
    permanent: Permanent,
    searcherSlot: number,
  ): void;
  /** Eminence: we cast a spell while this commander is in the command zone or on the battlefield (Edgar Markov). */
  eminenceOnWeCastSpell?(
    game: GameCore,
    commander: CardDef,
    spell: CardDef,
  ): void;
  /** A pod, while it is on the battlefield: opponent discarded `count` cards (Sangromancer). */
  onOpponentDiscards?(
    game: GameCore,
    permanent: Permanent,
    count: number,
  ): void;
  /** A pod, while it is on the battlefield: a creature entered under another player's control, whose game is
   *  `controller` (Selvala, Heart of the Wilds: "its controller may draw"). pod.ts announces it only when
   *  affectsOtherPlayers says a deck at the table has such a card. */
  onOtherPlayersCreatureEnters?(
    game: GameCore,
    permanent: Permanent,
    entered: Permanent,
    controller: GameCore,
  ): void;
  /** A pod, while it is on the battlefield: our opponents can't gain life (Archfiend of Despair). */
  opponentsCantGainLife?: boolean;
  /** Another player sacrificed a permanent (a pod only), while this is on our battlefield ("whenever a player
   *  sacrifices a permanent": Carmen, Mayhem Devil). Our own sacrifices are onOurPermanentDies with isSacrificing. */
  onOtherPlayerSacrifices?(
    game: GameCore,
    permanent: Permanent,
    sacrificed: Permanent,
    ownerSlot: number,
  ): void;
  /** The first time we would draw a card this turn, while it is on the battlefield (a replacement: it runs before
   *  that draw). */
  beforeFirstDrawEachTurn?(game: GameCore, permanent: Permanent): void;
  /** It is an Aura or an Equipment (engine/game/attachments.ts): it is attached to a creature. */
  attachment?: 'aura' | 'equipment';
  /** "Whenever equipped (enchanted) creature attacks": the creature it is attached to attacks (Delver's Torch). */
  whenAttachedCreatureAttacks?(
    game: GameCore,
    attachment: Permanent,
    creature: Permanent,
  ): void;
  /** It attacks. Returns the creatures its trigger puts onto the battlefield attacking (Raph & Mikey), if any. */
  onAttacks?(game: GameCore, permanent: Permanent): Permanent[] | void;
  /** We attack, while it is on the battlefield, after the attackers' own triggers ("whenever you attack with...").
   *  Returns the creatures its trigger puts onto the battlefield attacking (Undercellar Sweep), if any. */
  onWeAttack?(
    game: GameCore,
    permanent: Permanent,
    attackers: Permanent[],
  ): Permanent[] | void;
  /** One or more creature cards were milled from our library (millOurselves), while it is on the battlefield. */
  onCreatureCardsMilled?(
    game: GameCore,
    permanent: Permanent,
    creatureCards: CardDef[],
  ): void;
  /** One or more cards left our graveyard, while it is on the battlefield. One trigger per event: a spell's
   *  resolution, or an effect run as GameCore.asOneGraveyardEvent, is one event however many cards leave. */
  onCardsLeaveOurGraveyard?(game: GameCore, permanent: Permanent): void;
  /** While it is on the battlefield: a creature card was put into our graveyard from anywhere but the battlefield
   *  (milled, discarded, a spell's own card). GameCore.toGraveyard runs it. */
  onCreatureCardToOurGraveyard?(
    game: GameCore,
    permanent: Permanent,
    card: CardDef,
  ): void;
  /** While it is on the battlefield: a creature card left our graveyard (each card). GameCore.takeCard runs it. */
  onCreatureCardLeavesOurGraveyard?(
    game: GameCore,
    permanent: Permanent,
    card: CardDef,
  ): void;
  /** While it is on the battlefield: the tokens we create are multiplied by this (Doubling Season: 2). */
  tokenMultiplier?(game: GameCore, permanent: Permanent): number;
  /** While it is on the battlefield: the counters put on our permanents (GameCore.addCounters) are multiplied by this. */
  counterMultiplier?(game: GameCore, permanent: Permanent): number;
  /** While it is on the battlefield: the mana a permanent we tap makes is multiplied by this. */
  manaMultiplier?(game: GameCore, permanent: Permanent): number;
  /** While it is on the battlefield: the power and toughness it gives this creature of ours (itself or another): one
   *  number for both, or each its own (Kozilek, the Broken Reality: +3/+2). */
  powerAndToughnessBonus?(
    game: GameCore,
    permanent: Permanent,
    creature: Permanent,
  ): number | { power: number; toughness: number };
  /** While it is on the battlefield: the keywords our creatures have from it (Lavaleaper: haste). */
  givesOurCreaturesKeywords?(game: GameCore, permanent: Permanent): string[];
  /** While it is on the battlefield: we may activate our creatures' abilities, mana abilities too, as though they had
   *  haste (Tyvar, Shang-Chi). Not haste: they still can't attack. GameCore.mayActivateAsThoughHaste asks it. */
  letsOurCreaturesActivateAsThoughHaste?: boolean;
  /** It has all activated abilities of our creatures with another name (Marvin): activated-abilities.ts. */
  hasActivatedAbilitiesOfOurOtherCreatures?: boolean;
  /** Our creatures with a +1/+1 counter have the activated abilities of the creature cards exiled with it
   *  (Permanent.cardsExiledWithIt; Agatha's Soul Cauldron): activated-abilities.ts. */
  givesAbilitiesOfExiledCreatureCards?: boolean;
  /** While it is on the battlefield: the keywords one creature of ours has from it (Ardyn: Demons have menace,
   *  lifelink and haste). GameCore.hasOwnKeyword asks it. */
  keywordsItGivesTo?(
    game: GameCore,
    permanent: Permanent,
    creature: Permanent,
  ): string[];
  /** A pod, while it is on the battlefield: the keywords the other players' creatures have from it (Lavaleaper's "all
   *  creatures have haste"). `controller` is its controller's game. */
  givesOtherPlayersCreaturesKeywords?(
    controller: GameCore,
    permanent: Permanent,
  ): string[];
  /** A pod, while it is on the battlefield: the power and toughness it gives this creature of another player, whose
   *  game is `game` (Gauntlet of Power: creatures of the chosen colour). `controller` is its controller's game. */
  otherPlayersCreatureBonus?(
    controller: GameCore,
    permanent: Permanent,
    game: GameCore,
    creature: Permanent,
  ): number;
  /** A pod, while it is on the battlefield: another player, whose game is `game`, tapped this land for mana (it adds
   *  the extra mana to that player's pool: Gauntlet of Power, Lavaleaper). `controller` is its controller's game. */
  onOtherPlayersLandTappedForMana?(
    controller: GameCore,
    permanent: Permanent,
    game: GameCore,
    land: Permanent,
  ): void;
  /** While this card is in our graveyard: the keywords our creatures have from it (Wonder: flying, with an Island). */
  givesOurCreaturesKeywordsFromGraveyard?(game: GameCore): string[];
  /** Another creature of ours is entering, while it is on the battlefield: what it enters with (a replacement, before
   *  any trigger: Rhythm of the Wild's riot). */
  asAnotherOfOursEnters?(
    game: GameCore,
    permanent: Permanent,
    entering: Permanent,
  ): void;
  /** It dealt combat damage to a player. */
  onCombatDamageToPlayer?(game: GameCore, permanent: Permanent): void;
  /** A creature of ours dealt combat damage to a player, while it is on the battlefield (Ohran Frostfang). */
  onOurCreatureDealsCombatDamage?(
    game: GameCore,
    permanent: Permanent,
    creature: Permanent,
  ): void;
  /** While it is on our battlefield, our attackers are spread so each opponent is dealt combat damage (Tymna the
   *  Weaver draws one card per opponent hit). */
  wantsEachOpponentHit?: boolean;
  /** One or more creatures of ours dealt combat damage to a player (once per combat), while it is on the battlefield
   *  (Midnight Pathlighter). */
  onOurCreaturesDealCombatDamage?(
    game: GameCore,
    permanent: Permanent,
    connected: Permanent[],
  ): void;
  /** "When you cast this spell" (it has resolved by then: the engine runs it after the spell, as the decks did). */
  whenCast?(game: GameCore, spell: CardDef): void;
  /** Its annihilator N while it attacks (the defending player sacrifices N permanents: a pod). */
  annihilator?(game: GameCore, permanent: Permanent): number;
  /** An opponent cast this spell, while it is on the battlefield (a pod). `caster` is that opponent's game, `casterSlot`
   *  its slot among our opponents (a per-opponent "each turn" count keys on it: Permanent.usesThisTurn). */
  onOpponentCasts?(
    game: GameCore,
    permanent: Permanent,
    spell: CardDef,
    caster: GameCore,
    casterSlot: number,
  ): void;
  /** Creatures attacked us (a pod), while it is on the battlefield. */
  onCreaturesAttackUs?(
    game: GameCore,
    permanent: Permanent,
    attackerCount: number,
  ): void;
  /** While it is on the battlefield: how much less (generic mana) this spell of ours costs. */
  costReduction?(game: GameCore, permanent: Permanent, spell: CardDef): number;
  /** While it is on the battlefield: a cost this spell of ours may be cast for instead of its mana cost (Hunting
   *  Velociraptor's prowl), or null. GameCore.effectiveCost takes the cheaper. */
  alternativeCost?(
    game: GameCore,
    permanent: Permanent,
    spell: CardDef,
  ): Cost | null;
  /** We tapped this land of ours for mana, while it is on the battlefield (it adds its extra mana to the pool). */
  onLandTappedForMana?(
    game: GameCore,
    permanent: Permanent,
    land: Permanent,
    produced: Record<string, number>,
  ): void;
  /** While it is on the battlefield: what an opponent would lose is multiplied by this (Bloodletter of Aclazotz: 2). */
  opponentLifeLossMultiplier?(game: GameCore, permanent: Permanent): number;
  /** An opponent lost life (lost: how much), while it is on the battlefield. */
  onOpponentLosesLife?(
    game: GameCore,
    permanent: Permanent,
    lost: number,
  ): void;
  /** We lost life, while it is on the battlefield. */
  onWeLoseLife?(game: GameCore, permanent: Permanent, amount: number): void;
  /** We cast a permanent spell (manaSpent: the mana we paid for it), while it is on the battlefield. */
  onWeCast?(
    game: GameCore,
    permanent: Permanent,
    spell: CardDef,
    manaSpent: number,
  ): void;
  /** We cast any spell (a permanent, an instant or a sorcery; a copy we cast too), while it is on the battlefield.
   *  GameCore.weCastSpell runs it. */
  onWeCastSpell?(game: GameCore, permanent: Permanent, spell: CardDef): void;
  /** We cast an instant or sorcery from our hand (a free cast from elsewhere doesn't count), while it is on the
   *  battlefield: Gale. castAndResolveInstantOrSorcery runs it after the spell's copies, before it resolves. */
  onWeCastInstantOrSorceryFromHand?(
    game: GameCore,
    permanent: Permanent,
    spell: CardDef,
  ): void;
  /** A spell or ability we control countered a spell, while it is on the battlefield (Baral, Chief of Compliance).
   *  GameCore.weCounteredSpell, weCounteredOurOwnSpell and weCounteredSpellWithAbility run it. */
  onWeCounterSpell?(
    game: GameCore,
    permanent: Permanent,
    countered: CardDef,
  ): void;
  /** This counterspell of ours countered a spell (a pod: GameCore.weCounteredSpell): Mana Drain's mana. */
  whenItCountersSpell?(game: GameCore, countered: CardDef): void;
  /** This counterspell of ours countered a spell of our own (GameCore.weCounteredOurOwnSpell; manaSpent: the mana we
   *  paid for that spell): what it gives the countered spell's controller, its untap, Mana Sculpt's mana. */
  whenItCountersOurSpell?(
    game: GameCore,
    countered: CardDef,
    manaSpent: number,
  ): void;
  /** At the beginning of our second main phase, while it is on the battlefield (Scheming Silvertongue). */
  onOurSecondMainPhase?(game: GameCore, permanent: Permanent): void;
  /** At the beginning of our first main phase, while it is on the battlefield (Ripples of Undeath). */
  onOurFirstMainPhase?(game: GameCore, permanent: Permanent): void;
  /** At the beginning of our end step, while it is on the battlefield. */
  onEndStep?(game: GameCore, permanent: Permanent): void;
  /** At the beginning of another player's end step (a goldfish opponent's or a pod player's), while it is on the
   *  battlefield: "at the beginning of each end step" (Ob Nixilis, the Ascended) has this and onEndStep. */
  onOtherPlayersEndStep?(game: GameCore, permanent: Permanent): void;
  /** A delayed trigger it made (GameCore.atBeginningOfNextEndStep), at the beginning of the next end step: what it
   *  does to the card it was made for. It runs wherever the card that made it is now. */
  atNextEndStep?(game: GameCore, card: CardDef): void;
  /** We create one or more tokens at once, while it is on the battlefield: the tokens it adds to them (Peregrin
   *  Took's Food). GameCore.createTokenGroup asks every permanent, then the replacements below. */
  extraTokensWhenWeCreate?(game: GameCore, permanent: Permanent): CardDef[];
  /** Instead of creating this token, the tokens it gives (Academy Manufactor), or null to leave it. */
  replacesTokenWeCreate?(
    game: GameCore,
    permanent: Permanent,
    token: CardDef,
  ): CardDef[] | null;
  /** We created a token (it has entered), while it is on the battlefield ("whenever you create a token"). */
  onWeCreateToken?(
    game: GameCore,
    permanent: Permanent,
    token: Permanent,
  ): void;
  /** We gained life (amount > 0), while it is on the battlefield. */
  onWeGainLife?(game: GameCore, permanent: Permanent, amount: number): void;
  /** We sacrificed a permanent (it is already gone), while it is on the battlefield. */
  onWeSacrifice?(
    game: GameCore,
    permanent: Permanent,
    sacrificed: Permanent,
  ): void;
  /** We sacrificed a Food, while it is on the battlefield (after every onWeSacrifice). */
  onWeSacrificeFood?(game: GameCore, permanent: Permanent): void;
  /** A planeswalker's printed loyalty: it enters with that many loyalty counters. */
  startingLoyalty?: number;
  /** Its activated abilities, loyalty abilities included. */
  activatedAbilities?: ActivatedAbility[];
  /** A cost with no mana that may be paid rather than its mana cost (Gush: return two Islands): cast that way with
   *  castWithOtherCost (engine/game/alternative-casts.ts); a deck decides when. */
  otherCost?: AdditionalCost;
  /** Its evoke cost: it may be cast for it, and is sacrificed as it enters (engine/game/alternative-casts.ts). */
  evokeCost?: string;
  /** Its evoke cost is exiling a black card from our hand (Grief): the card chosen by cardToExileToEvoke. */
  evokeExilesBlackCardFromHand?: boolean;
  /** Escape: it may be cast from our graveyard for this mana and by exiling that many other cards there, and enters
   *  with that many +1/+1 counters (engine/game/alternative-casts.ts). */
  escape?: { manaCost: string; cardsToExile: number; counters: number };
  /** Its offering's creature type ("Moonfolk offering": Patron of the Moon): it may be cast by sacrificing a creature
   *  of that type and paying the difference in mana costs (engine/game/offering.ts). */
  offeringType?: string;
  /** While it is on the battlefield: may we cast this card from the top of our library (Case of the Locked Hothouse,
   *  solved: creature and enchantment spells)? GameCore.castFromTopOfLibrary asks it. */
  allowsCastingFromTopOfLibrary?(
    game: GameCore,
    permanent: Permanent,
    card: CardDef,
  ): boolean;
  /** Its adventure (rule 715): the instant or sorcery half, cast from hand; the card then waits in exile and its
   *  permanent half may be cast from there (engine/game/adventures.ts). */
  adventure?: { name: string; manaCost: string; resolve(game: GameCore): void };
  /** While it is on the battlefield: how much less generic mana the activated abilities of this other permanent of
   *  ours cost (Sam, Loyal Attendant: a Food's cost {1} less). */
  reducesAbilityCostOf?(
    game: GameCore,
    permanent: Permanent,
    abilityPermanent: Permanent,
  ): number;
  /** Its reducesAbilityCostOf "can't reduce the mana in that cost to less than one mana" (Biomancer's Familiar). */
  leavesAbilityCostAtLeastOneMana?: boolean;
  /** The abilities it has while in our graveyard. */
  graveyardAbilities?: ZoneAbility[];
  /** The abilities it has while in our hand. */
  handAbilities?: ZoneAbility[];
  /** On the battlefield: the mana it taps for, as GameCore.manaSourceKind names it ('W', 'C2'...), or null for none
   *  now (Legion's Landing: {W} once it has become Adanto). */
  manaSourceKind?(game: GameCore, permanent: Permanent): string | null;
  /** Its mana ability costs {G} as well as {T} (Selvala): its manaSourceKind names what it nets (one less than it
   *  makes), it is a source only while a {G} is in the pool, and tapping it spends that {G} (mana-payment.ts). */
  manaAbilityCostsGreen?: boolean;
  /** Mana it taps for that is spent only on activated abilities of creatures (Shang-Chi: 'AA', two of one colour):
   *  a source only while such an ability is paid (GameCore.isPayingForCreatureAbility). */
  manaForCreatureAbilities?: string;
  /** While it is on the battlefield, our creatures' activated abilities may be paid with mana of any colour as though
   *  it were the colour they need (Agatha's Soul Cauldron): their coloured mana counts as generic
   *  (activated-abilities.ts manaCostNow). */
  letsCreatureAbilitiesSpendAnyColour?: boolean;
  /** The damage tapping it for mana deals to us (Ancient Tomb: 2). A pain land's is in its LandInfo (pain). */
  damageWhenTappedForMana?: number;
  /** What tapping it for mana does besides the mana, once a payment that tapped it is made (Gilded Goose sacrifices
   *  a Food, Pristine Talisman gains 1 life). engine/game/mana-payment.ts runs it. */
  onTappedForMana?(game: GameCore, permanent: Permanent): void;
  /** "Whenever this becomes tapped" (Gran-Gran): run when a {T} ability of it is activated, when it attacks in a
   *  goldfish game, and when a committed payment tapped it for mana: then once the card paid for has left our hand
   *  (GameCore.runBecameTappedTriggers), so a loot can't discard it. */
  onBecomesTapped?(game: GameCore, permanent: Permanent): void;
  /** A Background: one of our commander creatures became tapped (Haunted One's trigger, given to our commanders).
   *  `commander` is the one that became tapped. GameCore.becameTapped runs it. */
  onOurCommanderBecomesTapped?(
    game: GameCore,
    permanent: Permanent,
    commander: Permanent,
  ): void;
  /** On the battlefield: another nonland permanent of ours was tapped for mana and made `produced` (by mana type);
   *  the extra mana it adds (Kinnan, Badgermole Cub). GameCore.tap runs it. */
  onOurPermanentTappedForMana?(
    game: GameCore,
    permanent: Permanent,
    tapped: Permanent,
    produced: Record<string, number>,
  ): void;
  /** How much mana its onOurPermanentTappedForMana adds when that permanent is tapped for mana (for the payment
   *  search's count, engine/game/payment-search.ts). */
  extraManaWhenTapped?(
    game: GameCore,
    permanent: Permanent,
    tapped: Permanent,
  ): number;
  /** On the battlefield: the mana ability it gives one of our creatures that has none of its own (Cryptolith Rite,
   *  Esika), as a manaSourceKind; `evenIfSick` when it is no {T} ability of the creature (Relic of Legends taps the
   *  creature as a cost). manaSourceKindOf asks it. */
  grantsManaAbility?(
    game: GameCore,
    permanent: Permanent,
    creature: Permanent,
  ): { kind: string; evenIfSick?: boolean } | null;
  /** While it is on the battlefield, two untapped Foods tap for one mana of any colour (The Cabbage Merchant;
   *  mana-payment.ts). */
  foodPairsTapForMana?: boolean;
  /** While it is on the battlefield, each opponent casts spells only when they could cast a sorcery (Teferi, Time
   *  Raveler): they can't respond to anything of ours (engine/game/goldfish-answers.ts). */
  opponentsCastOnlyAsSorceries?: boolean;
  /** While it is on the battlefield, the opponents can't cast spells during our turn (Grand Abolisher, Voice of
   *  Victory, Jennifer Walters). Its controller's, never its owner's. */
  opponentsCantCastSpellsOnOurTurn?: boolean;
  /** Stax (engine/card-rules/stax.ts), while it is on the battlefield: how much more (generic mana) this spell costs
   *  `caster` (Defense Grid, Tax Collector). `controller` is the game of the player who controls it. */
  spellTax?(
    caster: GameCore,
    permanent: Permanent,
    controller: GameCore,
    spell: CardDef,
  ): number;
  /** Stax: the opponents can't cast spells from anywhere but their hands (Drannith Magistrate). */
  opponentsCastOnlyFromHand?: boolean;
  /** Stax: every spell cast with no mana spent is countered, ours too (Vexing Bauble). */
  countersSpellsCastWithoutMana?: boolean;
  /** Stax: the opponents can't cast noncreature spells with mana value greater than their land count, and a spell they
   *  cast with no mana spent is countered (Lavinia, Azorius Renegade). */
  opponentsNeedLandsAndManaForSpells?: boolean;
  /** Stax: the opponents exile the cards they find in their libraries, and we may play them (Opposition Agent). */
  takesOpponentsSearches?: boolean;
  /** Stax: activated abilities of artifacts can't be activated, anyone's (Collector Ouphe). */
  stopsArtifactAbilities?: boolean;
  /** Stax: a card that would go to an opponent's graveyard is exiled instead (Dauthi Voidwalker). */
  exilesOpponentsCardsGoingToGraveyard?: boolean;
  /** It doesn't untap during our untap step (Mana Vault). */
  doesNotUntapInOurUntapStep?: boolean;
  /** "Skip your draw step" (Necropotence). */
  skipsOurDrawStep?: boolean;
  /** "Whenever you discard a card" (Necropotence: exile it from the graveyard). GameCore.discardedCardTriggers runs it. */
  onWeDiscard?(game: GameCore, permanent: Permanent, card: CardDef): void;
  /** It is sacrificed for its mana (Lotus Petal): spent last, as a Treasure is (GameCore.isExpendableManaSource). */
  isSacrificedForMana?: boolean;
  /** Its mana ability has no {T} in its cost (Tinder Wall: "Sacrifice this creature: Add {R}{R}"), so a creature
   *  uses it the turn it enters (manaSourceKindOf). */
  hasManaAbilityWithoutTap?: boolean;
  /** Its mana ability has no {T} and may be used this many times each turn (Vivi Ornitier: 1): using it adds to the
   *  permanent's usesThisTurn instead of tapping it. */
  manaAbilityUsesEachTurn?: number;
  /** {T}: the mana it makes for this spell only, 0 for none (Helga: her power, for creature spells of mana value 4 or
   *  more). engine/game/spell-only-mana.ts casts with it. */
  spellOnlyMana?(game: GameCore, permanent: Permanent, spell: CardDef): number;
  /** The one colour its spellOnlyMana is (Master of Dark Rites: B); unset, the colour the spell needs most (Helga). */
  spellOnlyManaColour?: 'W' | 'U' | 'B' | 'R' | 'G';
  /** What tapping it for spellOnlyMana costs besides {T} (Master of Dark Rites: sacrifice another creature). */
  paySpellOnlyManaCost?(game: GameCore, permanent: Permanent): void;
  /** On the battlefield: does its "if you would draw a card, draw two cards instead" apply to the draw now (Vnwxt at
   *  max speed, Teferi's Ageless Insight)? GameCore.draw asks before each card (drawReplacementFor). */
  drawsTwoInstead?(game: GameCore, permanent: Permanent): boolean;
  /** On the battlefield: what happens instead when we would draw from an empty library (Laboratory Maniac wins,
   *  Ormos takes counters, Living Conundrum skips the draw). GameCore.drawFromEmptyLibrary runs one. */
  insteadOfDrawingFromEmptyLibrary?(game: GameCore, permanent: Permanent): void;
  /** Its replacement of a draw from an empty library wins the game (the default choice takes it first). */
  winsTheGame?: boolean;
  /** On the battlefield: "whenever you draw a card" (GameCore.cardsDrawnThisTurn counts it already: 2 = the second
   *  card this turn). triggersOnCardDrawn runs it, an extra time for each Krang. */
  onWeDrawCard?(game: GameCore, permanent: Permanent): void;
  /** Which loyalty ability its controller uses this turn, by name (null for none): the card's sensible default.
   *  GameCore.chooseLoyaltyAbility asks it; a deck overrides that. */
  chooseLoyaltyAbility?(game: GameCore, permanent: Permanent): string | null;
}
