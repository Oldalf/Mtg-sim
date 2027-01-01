/**
 * What a card does, one object per card: the engine owns the rules, the deck owns the choices. A rule calls the game's
 * choice methods (cardValue, returnToHandValue, chooseLandToFetch, tutorTarget...) wherever the card asks its
 * controller to choose, so the deck decides without knowing how the card works.
 *
 * The other files in this folder list the cards by topic; this file collects them (RULES_BY_NAME) and runs the hook a
 * moment in the game asks for. The hooks themselves are described in card-rule-types.ts. A card with no rules here may
 * still be handled by an engine topic file (blink, reanimation, land search...) or by its deck.
 */
import { CARD_RULES, coloursOf } from '../cards/cards';
import { FOOD } from '../cards/tokens';
import type { CardDef, Cost } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import type { Permanent, Zone } from '../game/game-types';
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
import type { HowCast, CardRules } from './card-rule-types';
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
export type {
  ActivatedAbility,
  ZoneAbility,
  AdditionalCost,
  HowCast,
  CardRules,
} from './card-rule-types';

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
