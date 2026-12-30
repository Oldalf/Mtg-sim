/**
 * What a card does, one object per card: the engine owns the rules, the deck owns the choices. A rule calls the game's
 * choice methods (cardValue, returnToHandValue, chooseLandToFetch, tutorTarget...) wherever the card asks its
 * controller to choose, so the deck decides without knowing how the card works.
 *
 * The topic files (draw-spells.ts, mana-spells-and-tutors.ts, permanents.ts, aristocrats.ts, attack-triggers.ts,
 * ramp-spells.ts, landfall.ts,
 * graveyard-creatures.ts, damage-spells.ts, self-mill.ts, doublers.ts, cost-and-mana.ts, life-loss.ts, big-creatures.ts, blink-and-dungeons.ts, tokens-and-life-gain.ts, until-end-of-turn.ts, monarch.ts, token-copies.ts, planeswalkers.ts, abilities.ts, speed.ts, draw-triggers.ts, copies.ts, alternate-wins.ts, auras-and-equipment.ts, cast-triggers.ts, free-casts.ts, flash.ts, airbend.ts, prepared.ts, lands-as-creatures.ts, epic.ts, edicts.ts, modal-death-triggers.ts, black-mana.ts) list
 * the cards; this file collects them
 * and runs the hook a moment in the game asks for. A card with no rules here may still be handled by an engine topic
 * file (blink, reanimation, land search...) or by its deck.
 */
import { CARD_RULES, coloursOf } from '../cards/cards';
import { FOOD } from '../cards/tokens';
import type { CardDef, Cost } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { ManaPool, Permanent, Zone } from '../game/game-types';
import {
  takesInitiativeOnEnter,
  ventureIntoDungeon,
  venturesOnEnter,
} from '../game/dungeons';
import { startsYourEngines, startYourEngines } from '../game/speed';
import {
  drawTriggerCount,
  triggerCount,
  triggerCountOnEnter,
} from '../game/trigger-doublers';
import { ARISTOCRATS } from './aristocrats';
import { ATTACK_TRIGGERS } from './attack-triggers';
import { DAMAGE_SPELLS } from './damage-spells';
import { DOUBLERS } from './doublers';
import { COST_AND_MANA } from './cost-and-mana';
import { GRAVEYARD_SPELLS } from './graveyard-spells';
import { SACRIFICE_ENGINES } from './sacrifice-engines';
import { LIFE_LOSS } from './life-loss';
import { BIG_CREATURES } from './big-creatures';
import { BLINK_AND_DUNGEONS } from './blink-and-dungeons';
import { SELF_MILL } from './self-mill';
import { DRAW_SPELLS } from './draw-spells';
import { GRAVEYARD_CREATURES } from './graveyard-creatures';
import { LANDFALL } from './landfall';
import { MANA_SPELLS_AND_TUTORS } from './mana-spells-and-tutors';
import { PERMANENTS } from './permanents';
import { RAMP_SPELLS } from './ramp-spells';
import { TOKENS_AND_LIFE_GAIN } from './tokens-and-life-gain';
import { UNTIL_END_OF_TURN } from './until-end-of-turn';
import { PROTECTION_CARDS } from './protection';
import { OPPONENT_SPELL_TRIGGERS } from './opponent-spell-triggers';
import { STAX } from './stax';
import { MONARCH } from './monarch';
import { TOKEN_COPIES } from './token-copies';
import { PLANESWALKERS } from './planeswalkers';
import { ABILITIES } from './abilities';
import { DISCARD_DRAWS } from './discard-draws';
import { OPPONENT_HAND_DISCARDS } from './opponent-hand-discards';
import { EXTRA_TURN_SPELL_RULES } from './extra-turn-spells';
import { MNEMONIC_BETRAYAL_RULES } from './mnemonic-betrayal';
import { LIBRARY_COMBO } from './library-combo';
import { SPEED } from './speed';
import { DRAW_TRIGGERS } from './draw-triggers';
import { COPIES } from './copies';
import { AURAS_AND_EQUIPMENT } from './auras-and-equipment';
import { ALTERNATE_WINS } from './alternate-wins';
import { CAST_TRIGGERS } from './cast-triggers';
import { CHEAT_INTO_PLAY } from './cheat-into-play';
import { DOOMSDAY } from './doomsday';
import { FREE_CASTS } from './free-casts';
import { ETALI_AND_FOOD_CHAIN } from './etali-and-food-chain';
import { DUALCASTER_AND_CLONE_SPELLS } from './dualcaster-and-clone-spells';
import { HASTY_TOKEN_COPIERS } from './hasty-token-copies';
import { BIRGI_AND_HARNFEL } from './birgi-and-harnfel';
import { FLASH } from './flash';
import { AIRBEND } from './airbend';
import { PREPARED } from './prepared';
import { LANDS_AS_CREATURES } from './lands-as-creatures';
import { EPIC } from './epic';
import { EDICTS } from './edicts';
import { MODAL_DEATH_TRIGGERS } from './modal-death-triggers';
import { ANTHEMS } from './anthems';
import { BATTLES } from './battles';
import { MOONFOLK } from './moonfolk';
import { CREATURE_SPELLS } from './creature-spells';
import { BLACK_MANA } from './black-mana';
import { MANA_SOURCES } from './mana-sources';
import { ALTERNATIVE_COSTS } from './alternative-costs';
import { MANA_CREATURE_RULES } from './mana-creatures';
import { CHEAP_ARTIFACTS, drawCardsWaitingForUpkeep } from './cheap-artifacts';
import { ISOCHRON_SCEPTER_RULES } from './isochron-scepter';
import { BANISHING_KNACK_RULES } from './banishing-knack';
import { LAND_CHANNELS } from './land-channels';
import { TUTORS_ONTO_BATTLEFIELD } from './tutors-onto-battlefield';
import { LIBRARY_DIGS } from './library-digs';
import { UNTAPPERS } from './untappers';
import { GRAVEYARD_RETURNS } from './graveyard-returns';
import { SYMMETRIC_DRAWS } from './symmetric-draws';
import { TUTOR_AND_VALUE_CREATURES } from './tutor-and-value-creatures';
import { BLUE_CREATURES } from './blue-creatures';
import { BLACK_CREATURES } from './black-creatures';
import { BRIGID_COMBO } from './brigid-combo';
import { VALUE_SPELLS } from './value-spells';
import { THE_RING, hasRingLoot, ringBearerDealtCombatDamage } from './the-ring';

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

const RULES_BY_NAME = new Map<string, CardRules>();
for (const rules of [
  ...DRAW_SPELLS,
  ...MANA_SPELLS_AND_TUTORS,
  ...PERMANENTS,
  ...ARISTOCRATS,
  ...ATTACK_TRIGGERS,
  ...RAMP_SPELLS,
  ...LANDFALL,
  ...GRAVEYARD_CREATURES,
  ...GRAVEYARD_SPELLS,
  ...SACRIFICE_ENGINES,
  ...DAMAGE_SPELLS,
  ...SELF_MILL,
  ...DOUBLERS,
  ...COST_AND_MANA,
  ...LIFE_LOSS,
  ...BIG_CREATURES,
  ...BLINK_AND_DUNGEONS,
  ...TOKENS_AND_LIFE_GAIN,
  ...UNTIL_END_OF_TURN,
  ...PROTECTION_CARDS,
  ...OPPONENT_SPELL_TRIGGERS,
  ...STAX,
  ...MONARCH,
  ...TOKEN_COPIES,
  ...PLANESWALKERS,
  ...ABILITIES,
  ...SPEED,
  ...DRAW_TRIGGERS,
  ...COPIES,
  ...ALTERNATE_WINS,
  ...CAST_TRIGGERS,
  ...CHEAT_INTO_PLAY,
  ...DOOMSDAY,
  ...FREE_CASTS,
  ...ETALI_AND_FOOD_CHAIN,
  ...DUALCASTER_AND_CLONE_SPELLS,
  ...HASTY_TOKEN_COPIERS,
  ...BIRGI_AND_HARNFEL,
  ...FLASH,
  ...AIRBEND,
  ...PREPARED,
  ...LANDS_AS_CREATURES,
  ...EPIC,
  ...EDICTS,
  ...MODAL_DEATH_TRIGGERS,
  ...AURAS_AND_EQUIPMENT,
  ...THE_RING,
  ...ANTHEMS,
  ...BATTLES,
  ...MOONFOLK,
  ...CREATURE_SPELLS,
  ...BLACK_MANA,
  ...MANA_SOURCES,
  ...ALTERNATIVE_COSTS,
  ...MANA_CREATURE_RULES,
  ...CHEAP_ARTIFACTS,
  ...ISOCHRON_SCEPTER_RULES,
  ...BANISHING_KNACK_RULES,
  ...LAND_CHANNELS,
  ...TUTORS_ONTO_BATTLEFIELD,
  ...LIBRARY_DIGS,
  ...UNTAPPERS,
  ...GRAVEYARD_RETURNS,
  ...SYMMETRIC_DRAWS,
  ...BRIGID_COMBO,
  ...DISCARD_DRAWS,
  ...OPPONENT_HAND_DISCARDS,
  ...EXTRA_TURN_SPELL_RULES,
  ...MNEMONIC_BETRAYAL_RULES,
  ...LIBRARY_COMBO,
  ...TUTOR_AND_VALUE_CREATURES,
  ...BLUE_CREATURES,
  ...BLACK_CREATURES,
  ...VALUE_SPELLS,
])
  for (const name of rules.names) {
    if (RULES_BY_NAME.has(name)) throw new Error(`two rules for ${name}`);
    RULES_BY_NAME.set(name, rules);
  }

/** Runs a permanent's triggered ability as many times as it triggers (Roaming Throne: triggerCount). */
function runTrigger(
  game: GameCore,
  permanent: Permanent,
  trigger: () => void,
): void {
  const times = triggerCount(game, permanent);
  for (let i = 0; i < times; i++) trigger();
}

/** The engine's rules for this card, or undefined if it has none here. */
/** The rules a permanent has now: those of the card whose text box it has (Permanent.textBoxOf), else its own. Read
 *  for activated abilities and the upkeep trigger; the other hooks read the card's own rules. */
export function rulesOfPermanent(permanent: Permanent): CardRules | undefined {
  return rulesOf(permanent.textBoxOf ?? permanent.card);
}

export function rulesOf(card: CardDef): CardRules | undefined {
  // looked up once per card: the static-effect hooks ask at every power and mana check
  let rules = card[CARD_RULES] as CardRules | null | undefined;
  if (rules === undefined) {
    rules = RULES_BY_NAME.get(card.name) ?? null;
    card[CARD_RULES] = rules;
  }
  return rules ?? undefined;
}

/** Resolves a spell the engine has rules for. False if it has none (the next topic file or the deck handles it). */
export function resolveSpellByRules(
  game: GameCore,
  spell: CardDef,
  howCast: HowCast,
): boolean {
  const resolve = rulesOf(spell)?.resolve;
  if (!resolve) return false;
  resolve(game, spell, howCast);
  return true;
}

/** The engine's enter trigger for this permanent. False if it has none. The engine's onEnter calls it; a deck that
 *  overrides onEnter calls it where it wants it. */
export function enterTriggerOfCommonCard(
  game: GameCore,
  permanent: Permanent,
): boolean {
  // what the card's text says (any card): start your engines, venture, take the initiative
  if (startsYourEngines(permanent.card)) startYourEngines(game);
  if (venturesOnEnter(permanent.card)) {
    ventureIntoDungeon(game);
    return true;
  }
  if (takesInitiativeOnEnter(permanent.card)) {
    game.takeInitiative();
    return true;
  }
  const onEnter = rulesOf(permanent.card)?.onEnter;
  if (!onEnter) return false;
  onEnter(game, permanent);
  return true;
}

/** The engine's death trigger for this permanent. False if it has none. */
export function deathTriggerOfCommonCard(
  game: GameCore,
  permanent: Permanent,
): boolean {
  const onDies = rulesOf(permanent.card)?.onDies;
  if (!onDies) return false;
  onDies(game, permanent);
  return true;
}

/** The upkeep triggers of our permanents that the engine has rules for. Then a new "since the last upkeep" begins
 *  (Ephara). */
export function upkeepOfCommonCards(
  game: GameCore,
  runsElsewhere: (permanent: Permanent) => boolean = () => false,
): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  ))
    if (!runsElsewhere(permanent)) upkeepTriggerOf(game, permanent);
  game.hasCreatureEnteredSinceLastUpkeep = false;
  drawCardsWaitingForUpkeep(game);
}

/** The triggers of our permanents at an opponent's upkeep. Then a new "since the last upkeep" begins (Ephara).
 *  GameCore.opponentUpkeep runs them. */
export function opponentUpkeepTriggers(game: GameCore, slot: number): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOpponentUpkeep)
      runTrigger(game, permanent, () =>
        rules.onOpponentUpkeep!(game, permanent, slot),
      );
  }
  game.hasCreatureEnteredSinceLastUpkeep = false;
  drawCardsWaitingForUpkeep(game);
}

/** The leave triggers: the permanent's own, then our other permanents' "whenever another permanent you control
 *  leaves". GameCore.onLeave runs them. */
export function leaveTriggers(game: GameCore, left: Permanent): void {
  const ownRules = rulesOf(left.card);
  if (ownRules?.onLeaves)
    runTrigger(game, left, () => ownRules.onLeaves!(game, left));
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (permanent !== left && rules?.onAnotherOfOursLeaves)
      runTrigger(game, permanent, () =>
        rules.onAnotherOfOursLeaves!(game, permanent, left),
      );
  }
}

/** The "whenever another permanent enters" triggers of our other permanents. The engine's onEnter runs them before the
 *  entering permanent's own trigger. */
export function triggersOfOthersOnEnter(
  game: GameCore,
  entered: Permanent,
  from: Zone,
): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (permanent === entered || !rules?.onAnotherOfOursEnters) continue;
    const times = triggerCountOnEnter(game, permanent, entered);
    for (let i = 0; i < times; i++)
      rules.onAnotherOfOursEnters(game, permanent, entered, from);
  }
}

/** The "whenever this or another permanent dies" triggers: our permanents on the battlefield, then the dead one. The
 *  engine's onDies runs them before the dead permanent's own death trigger. */
export function triggersOnDeath(game: GameCore, dead: Permanent): void {
  for (const permanent of game.orderSimultaneousTriggers([
    ...game.battlefield,
    dead,
  ])) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOurPermanentDies)
      runTrigger(game, permanent, () =>
        rules.onOurPermanentDies!(game, permanent, dead),
      );
  }
}

/** The attack triggers: each attacker's own, then our permanents' "whenever you attack" ones. Returns the creatures
 *  they put onto the battlefield attacking. */
export function attackTriggers(
  game: GameCore,
  attackers: Permanent[],
): Permanent[] {
  const joined: Permanent[] = [];
  for (const attacker of attackers)
    joined.push(...attackTriggerOf(game, attacker));
  joined.push(...weAttackTriggers(game, attackers));
  return joined;
}

/** Our permanents' "whenever you attack" triggers (after the attackers' own). Returns the creatures they put onto the
 *  battlefield attacking. */
export function weAttackTriggers(
  game: GameCore,
  attackers: Permanent[],
): Permanent[] {
  const joined: Permanent[] = [];
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeAttack)
      runTrigger(game, permanent, () =>
        joined.push(...(rules.onWeAttack!(game, permanent, attackers) ?? [])),
      );
  }
  return joined;
}

/** One attacker's own attack trigger, then those of the Auras and Equipment attached to it. Returns the creatures
 *  they put onto the battlefield attacking. */
export function attackTriggerOf(
  game: GameCore,
  attacker: Permanent,
): Permanent[] {
  const joined: Permanent[] = [];
  const loots = hasRingLoot(game, attacker); // the Ring's loot, as it was when the bearer attacked
  const rules = rulesOf(attacker.card);
  if (rules?.onAttacks)
    runTrigger(game, attacker, () =>
      joined.push(...(rules.onAttacks!(game, attacker) ?? [])),
    );
  if (loots) {
    game.draw(1);
    game.discard(1);
  }
  for (const card of attacker.attached) {
    const attachment = game.battlefield.find(
      (permanent) => permanent.card === card,
    );
    const whenAttacks = rulesOf(card)?.whenAttachedCreatureAttacks;
    if (attachment && whenAttacks) whenAttacks(game, attachment, attacker);
  }
  return joined;
}

/** One permanent's landfall trigger. False if it has none (a deck with landfall cards of its own runs them in the same
 *  loop, so the order stays the battlefield's). */
export function landfallTriggerOf(
  game: GameCore,
  permanent: Permanent,
  land: Permanent,
): boolean {
  const rules = rulesOf(permanent.card);
  if (!rules?.onLandfall) return false;
  runTrigger(game, permanent, () => rules.onLandfall!(game, permanent, land));
  return true;
}

/** The landfall triggers of our permanents. The engine's onLandEnter runs them. */
export function landfallTriggers(game: GameCore, land: Permanent): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  ))
    landfallTriggerOf(game, permanent, land);
}

/** The additional land drops our permanents give this turn (Azusa, Druid Class...). */
export function landDropsFromPermanents(game: GameCore): number {
  let drops = 0;
  for (const permanent of game.battlefield)
    drops += rulesOf(permanent.card)?.landDropsItGives?.(game, permanent) ?? 0;
  return drops;
}

/** One permanent's upkeep trigger (a deck with upkeep cards of its own runs them in the same loop, so the order stays
 *  the battlefield's). */
export function upkeepTriggerOf(game: GameCore, permanent: Permanent): void {
  const rules = rulesOfPermanent(permanent);
  if (rules?.onUpkeep)
    runTrigger(game, permanent, () => rules.onUpkeep!(game, permanent));
}

/** Our permanents' "at the beginning of combat on your turn" triggers. Entering the combat step runs them
 *  (turn.ts moveToStep). */
export function beginningOfCombatTriggers(game: GameCore): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onBeginningOfCombat)
      runTrigger(game, permanent, () =>
        rules.onBeginningOfCombat!(game, permanent),
      );
  }
}

/** The triggers of our permanents for creature cards milled from our library. GameCore.millOurselves runs them. */
export function millTriggers(game: GameCore, creatureCards: CardDef[]): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onCreatureCardsMilled)
      runTrigger(game, permanent, () =>
        rules.onCreatureCardsMilled!(game, permanent, creatureCards),
      );
  }
}

/** The triggers of our permanents for cards leaving our graveyard (GameCore.takeCard runs them, once per event). */
export function graveyardLeaveTriggers(game: GameCore): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onCardsLeaveOurGraveyard)
      runTrigger(game, permanent, () =>
        rules.onCardsLeaveOurGraveyard!(game, permanent),
      );
  }
}

/** The triggers of our permanents for a creature card put into our graveyard from anywhere but the battlefield. */
export function creatureCardToGraveyardTriggers(
  game: GameCore,
  card: CardDef,
): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onCreatureCardToOurGraveyard)
      runTrigger(game, permanent, () =>
        rules.onCreatureCardToOurGraveyard!(game, permanent, card),
      );
  }
}

/** The triggers of our permanents for a creature card leaving our graveyard. */
export function creatureCardLeavesGraveyardTriggers(
  game: GameCore,
  card: CardDef,
): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onCreatureCardLeavesOurGraveyard)
      runTrigger(game, permanent, () =>
        rules.onCreatureCardLeavesOurGraveyard!(game, permanent, card),
      );
  }
}

/** Does the card do something to the other players' creatures, lands or life, or watch their creatures enter (a pod:
 *  Gauntlet of Power, Lavaleaper, Archfiend of Despair, Selvala)? A pod looks at the other players' permanents, and
 *  announces creatures entering, only if a deck there has such a card. */
export function affectsOtherPlayers(card: CardDef): boolean {
  const rules = rulesOf(card);
  return (
    rules !== undefined &&
    (rules.givesOtherPlayersCreaturesKeywords !== undefined ||
      rules.otherPlayersCreatureBonus !== undefined ||
      rules.onOtherPlayersLandTappedForMana !== undefined ||
      rules.onOtherPlayersCreatureEnters !== undefined ||
      rules.opponentsCantGainLife !== undefined)
  );
}

/** Is it a stax piece (engine/card-rules/stax.ts): it taxes or restricts spells, or takes the opponents' searches? A
 *  game looks for stax on the battlefields only when a deck at the table, or its own deck, has one (mayFaceStax). */
export function isStaxPiece(card: CardDef): boolean {
  const rules = rulesOf(card);
  return (
    rules !== undefined &&
    (rules.spellTax !== undefined ||
      rules.opponentsCastOnlyFromHand !== undefined ||
      rules.countersSpellsCastWithoutMana !== undefined ||
      rules.opponentsNeedLandsAndManaForSpells !== undefined ||
      rules.takesOpponentsSearches !== undefined ||
      rules.stopsArtifactAbilities !== undefined ||
      rules.exilesOpponentsCardsGoingToGraveyard !== undefined)
  );
}

/** A permanent of another pod player, with that player's game. */
export interface PermanentOfAnotherPlayer {
  controller: GameCore;
  permanent: Permanent;
}

/** The power (and toughness) the other players' permanents give this creature of ours (Gauntlet of Power). */
export function bonusFromOtherPlayersPermanents(
  game: GameCore,
  creature: Permanent,
): number {
  let total = 0;
  for (const {
    controller,
    permanent,
  } of game.otherPlayersPermanentsAffectingUs())
    total +=
      rulesOf(permanent.card)?.otherPlayersCreatureBonus?.(
        controller,
        permanent,
        game,
        creature,
      ) ?? 0;
  return total;
}

/** Do our creatures have this keyword from another player's permanent (Lavaleaper's haste)? */
export function ourCreaturesHaveKeywordFromOtherPlayers(
  game: GameCore,
  keyword: string,
): boolean {
  return game
    .otherPlayersPermanentsAffectingUs()
    .some(
      ({ controller, permanent }) =>
        rulesOf(permanent.card)
          ?.givesOtherPlayersCreaturesKeywords?.(controller, permanent)
          .includes(keyword) ?? false,
    );
}

/** Does another player's permanent stop us gaining life (Archfiend of Despair)? */
export function isOurLifeGainStoppedByOtherPlayers(game: GameCore): boolean {
  return game
    .otherPlayersPermanentsAffectingUs()
    .some(
      ({ permanent }) =>
        rulesOf(permanent.card)?.opponentsCantGainLife === true,
    );
}

/** The triggers of our permanents for an opponent's discard (a pod). GameCore.onOpponentDiscards runs them. */
export function opponentDiscardTriggers(game: GameCore, count: number): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOpponentDiscards)
      runTrigger(game, permanent, () =>
        rules.onOpponentDiscards!(game, permanent, count),
      );
  }
}

/** The triggers of our permanents for a creature entering under another player's control (a pod).
 *  GameCore.onOtherPlayersCreatureEnters runs them. */
export function otherPlayersCreatureEntersTriggers(
  game: GameCore,
  entered: Permanent,
  controller: GameCore,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOtherPlayersCreatureEnters)
      runTrigger(game, permanent, () =>
        rules.onOtherPlayersCreatureEnters!(
          game,
          permanent,
          entered,
          controller,
        ),
      );
  }
}

/** The triggers of the other players' permanents for a land of ours tapped for mana (Gauntlet of Power, Lavaleaper).
 *  GameCore.tap runs them. */
export function otherPlayersLandTappedForManaTriggers(
  game: GameCore,
  land: Permanent,
): void {
  for (const {
    controller,
    permanent,
  } of game.otherPlayersPermanentsAffectingUs())
    rulesOf(permanent.card)?.onOtherPlayersLandTappedForMana?.(
      controller,
      permanent,
      game,
      land,
    );
}

/** Does the card have a static effect (a multiplier, a power bonus, a cost reduction, flying from the graveyard) or a
 *  trigger on mana or life (a land tapped, life lost)? GameCore skips those checks, which run very often, until a card
 *  with one could be on its battlefield (mayHaveStaticEffects). */
export function hasStaticEffect(card: CardDef): boolean {
  const rules = rulesOf(card);
  return (
    rules !== undefined &&
    (rules.tokenMultiplier !== undefined ||
      rules.counterMultiplier !== undefined ||
      rules.manaMultiplier !== undefined ||
      rules.powerAndToughnessBonus !== undefined ||
      rules.givesOurCreaturesKeywords !== undefined ||
      rules.letsOurCreaturesActivateAsThoughHaste !== undefined ||
      rules.keywordsItGivesTo !== undefined ||
      rules.givesOurCreaturesKeywordsFromGraveyard !== undefined ||
      rules.costReduction !== undefined ||
      rules.alternativeCost !== undefined ||
      rules.reducesAbilityCostOf !== undefined ||
      rules.onLandTappedForMana !== undefined ||
      rules.onTappedForMana !== undefined ||
      rules.onBecomesTapped !== undefined ||
      rules.onOurCommanderBecomesTapped !== undefined ||
      rules.onOurPermanentTappedForMana !== undefined ||
      rules.grantsManaAbility !== undefined ||
      rules.opponentLifeLossMultiplier !== undefined ||
      rules.extraDamageToAnOpponent !== undefined ||
      rules.makesAllLandsCreatures !== undefined ||
      rules.makesEveryLandASwamp !== undefined ||
      rules.onOpponentLosesLife !== undefined ||
      rules.onWeLoseLife !== undefined ||
      rules.extraTokensWhenWeCreate !== undefined ||
      rules.replacesTokenWeCreate !== undefined ||
      rules.onWeCreateToken !== undefined ||
      rules.onWeGainLife !== undefined ||
      rules.onWeSacrifice !== undefined ||
      rules.onWeSacrificeFood !== undefined ||
      rules.onOurCreaturesFightOrBecomeBlocked !== undefined ||
      rules.givesFlashTo !== undefined ||
      rules.onCreatureCardToOurGraveyard !== undefined ||
      rules.onCreatureCardLeavesOurGraveyard !== undefined)
  );
}

/** The product of a multiplier our permanents give (tokens, counters, mana, the opponents' life loss); 1 without
 *  one. */
export function multiplierFromPermanents(
  game: GameCore,
  which:
    | 'tokenMultiplier'
    | 'counterMultiplier'
    | 'manaMultiplier'
    | 'opponentLifeLossMultiplier',
): number {
  let multiplier = 1;
  for (const permanent of game.battlefield)
    multiplier *= rulesOf(permanent.card)?.[which]?.(game, permanent) ?? 1;
  return multiplier;
}

/** The damage our permanents add to damage our sources deal to an opponent (Fated Firepower). */
export function extraDamageToAnOpponent(game: GameCore): number {
  let extraDamage = 0;
  for (const permanent of game.battlefield)
    extraDamage +=
      rulesOf(permanent.card)?.extraDamageToAnOpponent?.(game, permanent) ?? 0;
  return extraDamage;
}

/** The power (or toughness) our permanents give this creature. */
export function bonusFromPermanents(
  game: GameCore,
  creature: Permanent,
  which: 'power' | 'toughness',
): number {
  let total = 0;
  for (const permanent of game.battlefield) {
    // a copy has the copied card's rules (Aurora Shifter as a Psychosis Crawler)
    const bonus = rulesOf(
      game.effectiveCard(permanent),
    )?.powerAndToughnessBonus?.(game, permanent, creature);
    if (bonus === undefined) continue;
    total += typeof bonus === 'number' ? bonus : bonus[which];
  }
  return total;
}

/** Does one of our permanents give this creature the keyword (Ardyn's Demons)? */
export function isKeywordGivenByOurPermanents(
  game: GameCore,
  creature: Permanent,
  keyword: string,
): boolean {
  for (const permanent of game.battlefield)
    if (
      rulesOf(permanent.card)
        ?.keywordsItGivesTo?.(game, permanent, creature)
        .includes(keyword)
    )
      return true;
  return false;
}

/** Do our creatures have this keyword from a permanent of ours (Lavaleaper) or a card in our graveyard (Wonder)? */
export function ourCreaturesHaveKeywordFromCards(
  game: GameCore,
  keyword: string,
): boolean {
  for (const permanent of game.battlefield)
    if (
      rulesOf(permanent.card)
        ?.givesOurCreaturesKeywords?.(game, permanent)
        .includes(keyword)
    )
      return true;
  return game.graveyard.some(
    (card) =>
      rulesOf(card)
        ?.givesOurCreaturesKeywordsFromGraveyard?.(game)
        .includes(keyword) ?? false,
  );
}

/** What our permanents replace the first draw of the turn with. The engine's draw runs it. */
/** The permanent whose "draw two instead" applies to this draw and hasn't replaced it yet, or null. */
export function drawReplacementFor(
  game: GameCore,
  appliedReplacements: Permanent[],
): Permanent | null {
  for (const permanent of game.battlefield) {
    const drawsTwoInstead = rulesOf(
      game.effectiveCard(permanent),
    )?.drawsTwoInstead;
    if (
      drawsTwoInstead &&
      !appliedReplacements.includes(permanent) &&
      drawsTwoInstead(game, permanent)
    )
      return permanent;
  }
  return null;
}

/** The "whenever you draw a card" triggers of our permanents, in the controller's order; each that triggers more than
 *  once (Krang, Roaming Throne) runs again after the others' first time. */
export function triggersOnCardDrawn(game: GameCore): void {
  const triggered = game.battlefield.filter(
    (permanent) => rulesOf(game.effectiveCard(permanent))?.onWeDrawCard,
  );
  if (!triggered.length) return;
  const ordered =
    triggered.length > 1
      ? game.orderSimultaneousTriggers(triggered)
      : triggered;
  const timesOf = ordered.map((permanent) => drawTriggerCount(game, permanent));
  const mostTimes = Math.max(...timesOf);
  for (let time = 0; time < mostTimes; time++)
    ordered.forEach((permanent, index) => {
      if (time >= timesOf[index] || !game.battlefield.includes(permanent))
        return;
      rulesOf(game.effectiveCard(permanent))!.onWeDrawCard!(game, permanent);
    });
}

export function replacementsOfFirstDraw(game: GameCore): void {
  for (const permanent of game.battlefield.slice())
    rulesOf(permanent.card)?.beforeFirstDrawEachTurn?.(game, permanent);
}

/** The triggers of our permanents for another player's creature dying (a pod). The engine's onOtherPlayersCreatureDies
 *  runs them. */
export function triggersOnOtherPlayersCreatureDeath(
  game: GameCore,
  dead: Permanent,
  ownerSlot: number,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOtherPlayersCreatureDies)
      runTrigger(game, permanent, () =>
        rules.onOtherPlayersCreatureDies!(game, permanent, dead, ownerSlot),
      );
  }
}

/** The triggers of our permanents for another player's sacrifice (a pod). GameCore.onOtherPlayerSacrifices runs
 *  them. */
export function triggersOnOtherPlayersSacrifice(
  game: GameCore,
  sacrificed: Permanent,
  ownerSlot: number,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOtherPlayerSacrifices)
      runTrigger(game, permanent, () =>
        rules.onOtherPlayerSacrifices!(game, permanent, sacrificed, ownerSlot),
      );
  }
}

/** How much less (generic mana) our permanents make this spell cost. */
export function costReductionFromPermanents(
  game: GameCore,
  spell: CardDef,
): number {
  let reduction = 0;
  for (const permanent of game.battlefield)
    reduction +=
      rulesOf(permanent.card)?.costReduction?.(game, permanent, spell) ?? 0;
  return reduction;
}

/** The cheapest alternative cost our permanents give this spell now (alternativeCost), or null for none. */
export function cheapestAlternativeCostFromPermanents(
  game: GameCore,
  spell: CardDef,
): Cost | null {
  let cheapest: Cost | null = null;
  for (const permanent of game.battlefield) {
    const cost = rulesOf(permanent.card)?.alternativeCost?.(
      game,
      permanent,
      spell,
    );
    if (cost && (!cheapest || cost.manaValue < cheapest.manaValue))
      cheapest = cost;
  }
  return cheapest;
}

/** The triggers of our permanents for a land of ours tapped for mana (Crypt Ghast). GameCore.tap runs them. */
export function landTappedForManaTriggers(
  game: GameCore,
  land: Permanent,
  produced: Record<string, number>,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onLandTappedForMana)
      runTrigger(game, permanent, () =>
        rules.onLandTappedForMana!(game, permanent, land, produced),
      );
  }
}

/** The triggers of our permanents for an opponent losing life. GameCore.damageOpponent runs them. */
export function opponentLifeLossTriggers(game: GameCore, lost: number): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOpponentLosesLife)
      runTrigger(game, permanent, () =>
        rules.onOpponentLosesLife!(game, permanent, lost),
      );
  }
}

/** The triggers of our permanents for us losing life. GameCore.loseLife runs them. */
export function ourLifeLossTriggers(game: GameCore, amount: number): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeLoseLife)
      runTrigger(game, permanent, () =>
        rules.onWeLoseLife!(game, permanent, amount),
      );
  }
}

/** The triggers for a permanent spell we cast: our permanents' (Helga), then its own "when you cast this spell"
 *  (Kozilek). GameCore.castPermanent runs them (after the spell), and so do the free casts (cascade). */
export function permanentSpellCastTriggers(
  game: GameCore,
  spell: CardDef,
  manaSpent: number,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeCast)
      runTrigger(game, permanent, () =>
        rules.onWeCast!(game, permanent, spell, manaSpent),
      );
  }
  rulesOf(spell)?.whenCast?.(game, spell);
}

/** Our permanents' "whenever a spell or ability you control counters a spell" triggers (Baral). */
export function weCounterSpellTriggers(
  game: GameCore,
  countered: CardDef,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeCounterSpell)
      runTrigger(game, permanent, () =>
        rules.onWeCounterSpell!(game, permanent, countered),
      );
  }
}

/** Our permanents' "whenever you cast a spell" triggers (Pensive Professor). GameCore.weCastSpell runs them. */
export function spellCastTriggers(game: GameCore, spell: CardDef): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeCastSpell)
      runTrigger(game, permanent, () =>
        rules.onWeCastSpell!(game, permanent, spell),
      );
    if (rules?.eminenceOnWeCastSpell)
      rules.eminenceOnWeCastSpell(game, permanent.card, spell);
  }
  // eminence works from the command zone too
  for (const commander of game.command.slice())
    rulesOf(commander)?.eminenceOnWeCastSpell?.(game, commander, spell);
}

/** Our permanents' "whenever you cast an instant or sorcery spell from your hand" triggers (Gale). */
export function instantOrSorceryFromHandCastTriggers(
  game: GameCore,
  spell: CardDef,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeCastInstantOrSorceryFromHand)
      runTrigger(game, permanent, () =>
        rules.onWeCastInstantOrSorceryFromHand!(game, permanent, spell),
      );
  }
}

/** Does a permanent of ours make every land a creature (Nature's Revolt)? */
export function makesAllLandsCreatures(game: GameCore): boolean {
  return game.battlefield.some(
    (permanent) => rulesOf(permanent.card)?.makesAllLandsCreatures,
  );
}

/** Our permanents' "at the beginning of your second main phase" triggers. Entering our second main phase runs them
 *  (turn.ts moveToStep). */
export function firstMainPhaseTriggers(game: GameCore): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOurFirstMainPhase)
      runTrigger(game, permanent, () =>
        rules.onOurFirstMainPhase!(game, permanent),
      );
  }
}

export function secondMainPhaseTriggers(game: GameCore): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOurSecondMainPhase)
      runTrigger(game, permanent, () =>
        rules.onOurSecondMainPhase!(game, permanent),
      );
  }
}

/** The end step triggers of our permanents. GameCore.endStep runs them. */
export function endStepTriggers(
  game: GameCore,
  runsElsewhere: (permanent: Permanent) => boolean = () => false,
): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  ))
    if (!runsElsewhere(permanent)) endStepTriggerOf(game, permanent);
}

/** The delayed triggers waiting for the beginning of this end step, ours or another player's (rule 603.7a): in the
 *  order they were made. One made while they run waits for the next end step. */
export function delayedTriggersAtEndStep(game: GameCore): void {
  const due = game.delayedTriggersAtNextEndStep;
  if (!due.length) return;
  game.delayedTriggersAtNextEndStep = [];
  for (const { source, card } of due)
    rulesOf(source)?.atNextEndStep?.(game, card);
}

/** One permanent's end step trigger (a deck that runs its own end step cards between them calls it). */
export function endStepTriggerOf(game: GameCore, permanent: Permanent): void {
  const rules = rulesOf(permanent.card);
  if (rules?.onEndStep)
    runTrigger(game, permanent, () => rules.onEndStep!(game, permanent));
}

/** The triggers of our permanents at the beginning of another player's end step. GameCore.otherPlayersEndStep runs
 *  them. */
export function otherPlayersEndStepTriggers(game: GameCore): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOtherPlayersEndStep)
      runTrigger(game, permanent, () =>
        rules.onOtherPlayersEndStep!(game, permanent),
      );
  }
}

/** The triggers of our permanents for an opponent searching its library (a pod). GameCore.onOpponentSearchesLibrary
 *  runs them. */
export function opponentSearchTriggers(
  game: GameCore,
  searcherSlot: number,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOpponentSearchesLibrary)
      runTrigger(game, permanent, () =>
        rules.onOpponentSearchesLibrary!(game, permanent, searcherSlot),
      );
  }
}

/** The triggers of our permanents for an opponent drawing a card. GameCore.onOpponentDrawsCard runs them. */
export function opponentDrawTriggers(
  game: GameCore,
  drawerSlot: number,
  drawNumber: number,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOpponentDrawsCard)
      runTrigger(game, permanent, () =>
        rules.onOpponentDrawsCard!(game, permanent, drawerSlot, drawNumber),
      );
  }
}

/** The triggers of our permanents for our creatures fighting or becoming blocked. GameCore runs them. */
export function fightOrBecomeBlockedTriggers(
  game: GameCore,
  creatures: Permanent[],
  isFight: boolean,
): void {
  if (!creatures.length) return;
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOurCreaturesFightOrBecomeBlocked)
      runTrigger(game, permanent, () =>
        rules.onOurCreaturesFightOrBecomeBlocked!(
          game,
          permanent,
          creatures,
          isFight,
        ),
      );
  }
}

/** An attacker's own "whenever it attacks" part aimed at the defending player (a pod: Game.strike). */
export function attackDefenderTrigger(
  game: GameCore,
  attacker: Permanent,
  slot: number,
): void {
  const rules = rulesOf(attacker.card);
  if (rules?.onAttacksDefender)
    runTrigger(game, attacker, () =>
      rules.onAttacksDefender!(game, attacker, slot),
    );
}

/** Is this spell of ours uncounterable: cast with Cavern of Souls' mana, or a permanent of ours says so for any
 *  spell (Hexing Squelcher) or a creature spell (Rhythm of the Wild)? */
export function isOurSpellUncounterable(
  game: GameCore,
  spell: CardDef,
): boolean {
  if (game.spellCastWithCavernOfSouls === spell) return true;
  return game.battlefield.some((permanent) => {
    const rules = rulesOf(permanent.card);
    return (
      rules?.makesOurSpellsUncounterable === true ||
      (spell.isCreature &&
        rules?.makesOurCreatureSpellsUncounterable === true) ||
      (coloursOf(spell).includes('G') &&
        rules?.makesOurGreenSpellsUncounterable === true)
    );
  });
}

/** Does this spell of ours have split second (its own keyword, or Samut, Tyrant of Naktamun out for an instant or
 *  sorcery)? While it is on the stack no player casts a spell or activates an ability that isn't a mana ability: it
 *  can't be countered, and nothing is done in response to it (by the others or by us). */
export function hasSplitSecond(game: GameCore, spell: CardDef): boolean {
  if (spell.keywords.has('split second')) return true;
  return (
    spell.isInstantOrSorcery &&
    game.battlefield.some(
      (permanent) =>
        rulesOf(permanent.card)?.givesOurInstantsAndSorceriesSplitSecond ===
        true,
    )
  );
}

/** A token we create, and whether a permanent of ours added it to the event (Peregrin Took's Food). */
export interface TokenToCreate {
  card: CardDef;
  isAdded: boolean;
}

/** The tokens we create when we would create these at once: our permanents add theirs (Peregrin Took), then the
 *  replacements change each one (Academy Manufactor). GameCore.createTokenGroup asks it. */
export function tokensWeCreate(
  game: GameCore,
  tokens: CardDef[],
): TokenToCreate[] {
  let group = tokens.map((card) => ({ card, isAdded: false }));
  for (const permanent of game.battlefield) {
    const extra = rulesOf(permanent.card)?.extraTokensWhenWeCreate;
    if (extra)
      group.push(
        ...extra(game, permanent).map((card) => ({ card, isAdded: true })),
      );
  }
  for (const permanent of game.battlefield) {
    const replace = rulesOf(permanent.card)?.replacesTokenWeCreate;
    if (replace)
      group = group.flatMap((token) =>
        (replace(game, permanent, token.card) ?? [token.card]).map((card) => ({
          card,
          isAdded: token.isAdded,
        })),
      );
  }
  return group;
}

/** The "whenever you create a token" triggers of our permanents, for one token that entered. */
export function tokenCreatedTriggers(game: GameCore, token: Permanent): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeCreateToken)
      runTrigger(game, permanent, () =>
        rules.onWeCreateToken!(game, permanent, token),
      );
  }
}

/** The "whenever you gain life" triggers of our permanents. GameCore.gainLife runs them. */
export function lifeGainTriggers(game: GameCore, amount: number): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeGainLife)
      runTrigger(game, permanent, () =>
        rules.onWeGainLife!(game, permanent, amount),
      );
  }
}

/** The "whenever you sacrifice" triggers of our permanents, then for a Food the "whenever you sacrifice a Food"
 *  ones. GameCore.sacrifice runs them. */
export function sacrificeTriggers(game: GameCore, sacrificed: Permanent): void {
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeSacrifice)
      runTrigger(game, permanent, () =>
        rules.onWeSacrifice!(game, permanent, sacrificed),
      );
  }
  if (sacrificed.card !== FOOD) return;
  for (const permanent of game.orderSimultaneousTriggers(
    game.battlefield.slice(),
  )) {
    const rules = rulesOf(permanent.card);
    if (rules?.onWeSacrificeFood)
      runTrigger(game, permanent, () =>
        rules.onWeSacrificeFood!(game, permanent),
      );
  }
}

/** One permanent's "whenever another permanent of ours dies" trigger (a deck with death cards of its own runs them
 *  in the same loop, so the order stays the battlefield's). */
export function ourPermanentDiesTriggerOf(
  game: GameCore,
  permanent: Permanent,
  dead: Permanent,
): void {
  const rules = rulesOf(permanent.card);
  if (rules?.onOurPermanentDies)
    runTrigger(game, permanent, () =>
      rules.onOurPermanentDies!(game, permanent, dead),
    );
}

/** What another creature of ours enters with (Rhythm of the Wild's riot), before any trigger. */
export function replacementsAsAnotherOfOursEnters(
  game: GameCore,
  entering: Permanent,
): void {
  for (const permanent of game.battlefield.slice())
    if (permanent !== entering)
      rulesOf(permanent.card)?.asAnotherOfOursEnters?.(
        game,
        permanent,
        entering,
      );
}

/** The triggers for one creature of ours dealing combat damage to a player: its own (Glissa Sunslayer), then our
 *  permanents' "a creature you control deals combat damage" ones (Ohran Frostfang). */
export function combatDamageTriggerOf(
  game: GameCore,
  creature: Permanent,
): void {
  const rules = rulesOf(creature.card);
  if (rules?.onCombatDamageToPlayer)
    runTrigger(game, creature, () =>
      rules.onCombatDamageToPlayer!(game, creature),
    );
  ringBearerDealtCombatDamage(game, creature);
  for (const permanent of game.battlefield.slice()) {
    const permanentRules = rulesOf(permanent.card);
    if (permanentRules?.onOurCreatureDealsCombatDamage)
      runTrigger(game, permanent, () =>
        permanentRules.onOurCreatureDealsCombatDamage!(
          game,
          permanent,
          creature,
        ),
      );
  }
}

/** The triggers of our permanents for one or more of our creatures dealing combat damage to a player (Midnight
 *  Pathlighter): once per combat, after each creature's own. */
export function creaturesDealtCombatDamageTriggers(
  game: GameCore,
  connected: Permanent[],
): void {
  if (!connected.length) return;
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOurCreaturesDealCombatDamage)
      runTrigger(game, permanent, () =>
        rules.onOurCreaturesDealCombatDamage!(game, permanent, connected),
      );
  }
}

/** An attacker's annihilator N (0 without one). */
export function annihilatorOf(game: GameCore, attacker: Permanent): number {
  return rulesOf(attacker.card)?.annihilator?.(game, attacker) ?? 0;
}

/** The triggers of our permanents for a goldfish opponent's two spells of a turn (the busy_opponents setting). */
export function goldfishOpponentSpellTriggers(game: GameCore): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onGoldfishOpponentCastsTwoSpells)
      runTrigger(game, permanent, () =>
        rules.onGoldfishOpponentCastsTwoSpells!(game, permanent),
      );
  }
}

/** The triggers of our permanents for a spell an opponent cast. GameCore.onOpponentCast runs them. */
export function opponentCastTriggers(
  game: GameCore,
  spell: CardDef,
  caster: GameCore,
  casterSlot: number,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onOpponentCasts)
      runTrigger(game, permanent, () =>
        rules.onOpponentCasts!(game, permanent, spell, caster, casterSlot),
      );
  }
}

/** The triggers of our permanents for creatures attacking us (a pod). GameCore.onAttackedBy runs them. */
export function attackedByTriggers(
  game: GameCore,
  attackerCount: number,
): void {
  for (const permanent of game.battlefield.slice()) {
    const rules = rulesOf(permanent.card);
    if (rules?.onCreaturesAttackUs)
      runTrigger(game, permanent, () =>
        rules.onCreaturesAttackUs!(game, permanent, attackerCount),
      );
  }
}
