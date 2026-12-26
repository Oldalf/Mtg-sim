/**
 * Activated abilities (rule 602) and planeswalkers' loyalty abilities (rule 606). A card rule lists its abilities
 * (CardRules.activatedAbilities): what each costs and does. The deck decides when to activate one
 * (GameCore.activateAbility) and which loyalty ability to use (GameCore.chooseLoyaltyAbility). The turn uses each
 * planeswalker's loyalty ability in our main phases (useOurLoyaltyAbilities).
 */
import { Cost } from '../cards/cards';
import { rulesOf, rulesOfPermanent } from '../card-rules/card-rules';
import type { ActivatedAbility, ZoneAbility } from '../card-rules/card-rules';
import type { CardDef } from '../cards/cards';
import type { GameCore } from './game-core';
import type { Permanent } from './game-types';

/** The permanent's ability of this name, or undefined. */
export function abilityNamed(
  permanent: Permanent,
  abilityName: string,
): ActivatedAbility | undefined {
  return rulesOfPermanent(permanent)?.activatedAbilities?.find(
    (ability) => ability.name === abilityName,
  );
}

/** The activated abilities this permanent was given: those until end of turn (Banishing Knack), and for a creature with
 *  a +1/+1 counter those of the creature cards exiled with Agatha's Soul Cauldron (loyalty abilities aside). */
function grantedAbilities(
  game: GameCore,
  permanent: Permanent,
): ActivatedAbility[] {
  const abilities = permanent.untilEndOfTurn?.abilities?.slice() ?? [];
  if (!permanent.isCreature || permanent.counters <= 0) return abilities;
  for (const source of game.battlefield) {
    if (!rulesOf(source.card)?.givesAbilitiesOfExiledCreatureCards) continue;
    for (const card of source.cardsExiledWithIt ?? [])
      if (card.isCreature)
        for (const ability of rulesOf(card)?.activatedAbilities ?? [])
          if (ability.loyalty === undefined) abilities.push(ability);
  }
  return abilities;
}

/** Every activated ability the permanent has now: its own, those our permanents give it (the Cauldron's), and for
 *  Marvin those of our other creatures with another name (loyalty abilities aside). */
export function activatedAbilitiesOf(
  game: GameCore,
  permanent: Permanent,
): ActivatedAbility[] {
  const ownAndGranted = (owner: Permanent) => [
    ...(rulesOfPermanent(owner)?.activatedAbilities ?? []),
    ...grantedAbilities(game, owner),
  ];
  const abilities = ownAndGranted(permanent);
  if (rulesOfPermanent(permanent)?.hasActivatedAbilitiesOfOurOtherCreatures)
    for (const creature of game.creatures()) {
      if (creature.card.name === permanent.card.name) continue;
      for (const ability of ownAndGranted(creature))
        if (ability.loyalty === undefined) abilities.push(ability);
    }
  return abilities;
}

/** The permanent's ability of this name (see activatedAbilitiesOf), or undefined. */
export function abilityOfPermanent(
  game: GameCore,
  permanent: Permanent,
  abilityName: string,
): ActivatedAbility | undefined {
  return activatedAbilitiesOf(game, permanent).find(
    (ability) => ability.name === abilityName,
  );
}

/** Can this ability of the permanent be activated now: it is on the battlefield, its costs can be paid and the card
 *  allows it? (The mana is checked without paying.) */
export function canActivateAbility(
  game: GameCore,
  permanent: Permanent,
  ability: ActivatedAbility,
  chosen: Permanent[] = [],
): boolean {
  if (!game.battlefield.includes(permanent)) return false;
  if (ability.tapsIt && (permanent.tapped || isSummoningSick(game, permanent)))
    return false;
  if (ability.isExhaust && permanent.hasUsedExhaustAbility) return false;
  if (ability.loyalty !== undefined) {
    if (hasUsedLoyaltyAbilityThisTurn(game, permanent)) return false;
    if ((permanent.loyalty ?? 0) + ability.loyalty < 0) return false;
  }
  if (ability.manaCost && !canPayWithoutTappingIt(game, permanent, ability))
    return false;
  return ability.canActivate?.(game, permanent, chosen) ?? true;
}

/** Activates the ability: pays its costs, then it resolves. `chosen`: the permanents the deck picked for its cost (a
 *  sacrifice), or empty for the rule's default. A planeswalker with no loyalty left goes to the graveyard (rule
 *  704.5i). Returns false when it can't be activated now. */
export function activateAbility(
  game: GameCore,
  permanent: Permanent,
  abilityName: string,
  chosen: Permanent[] = [],
): boolean {
  const ability = abilityOfPermanent(game, permanent, abilityName);
  if (!ability || !canActivateAbility(game, permanent, ability, chosen))
    return false;
  // {T} first: a permanent that makes mana can't also tap for its own ability's mana (Dungeon Map)
  if (ability.tapsIt) permanent.tapped = true;
  if (
    ability.manaCost &&
    !whilePayingFor(game, permanent, () =>
      game.pay(manaCostNow(game, permanent, ability.manaCost!)),
    )
  ) {
    if (ability.tapsIt) permanent.tapped = false;
    return false;
  }
  if (ability.isExhaust) permanent.hasUsedExhaustAbility = true;
  game.runBecameTappedTriggers();
  if (ability.tapsIt) game.becameTapped(permanent);
  if (ability.loyalty !== undefined) {
    permanent.loyaltyAbilityTurn = game.turn;
    permanent.loyalty = (permanent.loyalty ?? 0) + ability.loyalty;
  }
  // a loyalty ability is logged here; another ability's rule logs what it does
  if (ability.loyalty !== undefined) game.say(permanent.card, ability.name);
  ability.resolve(game, permanent, chosen);
  if (
    ability.loyalty !== undefined &&
    permanent.loyalty! <= 0 &&
    game.battlefield.includes(permanent)
  ) {
    game.say(permanent.card, 'has no loyalty left');
    game.dies(permanent);
  }
  return true;
}

/** Activates an ability of a card in our graveyard (Cauldron Familiar's return). Returns false when it can't be
 *  activated now. */
export function activateFromGraveyard(
  game: GameCore,
  card: CardDef,
  abilityName: string,
  chosen: Permanent[] = [],
): boolean {
  if (!game.graveyard.includes(card)) return false;
  const ability = rulesOf(card)?.graveyardAbilities?.find(
    (graveyardAbility) => graveyardAbility.name === abilityName,
  );
  return activateZoneAbility(game, card, ability, chosen);
}

/** Activates an ability of a card in our hand (a Spirit Guide's mana). Returns false when it can't be activated
 *  now. */
export function activateFromHand(
  game: GameCore,
  card: CardDef,
  abilityName: string,
  chosen: Permanent[] = [],
): boolean {
  if (!game.hand.includes(card)) return false;
  const ability = rulesOf(card)?.handAbilities?.find(
    (handAbility) => handAbility.name === abilityName,
  );
  return activateZoneAbility(game, card, ability, chosen);
}

/** Could this ability of a card in our hand be activated now (a deck asks before it offers it)? */
export function canActivateFromHand(
  game: GameCore,
  card: CardDef,
  abilityName: string,
): boolean {
  const ability = rulesOf(card)?.handAbilities?.find(
    (handAbility) => handAbility.name === abilityName,
  );
  return (
    game.hand.includes(card) &&
    ability !== undefined &&
    (ability.canActivate?.(game, card, []) ?? true)
  );
}

function activateZoneAbility(
  game: GameCore,
  card: CardDef,
  ability: ZoneAbility | undefined,
  chosen: Permanent[],
): boolean {
  if (!ability) return false;
  if (!(ability.canActivate?.(game, card, chosen) ?? true)) return false;
  ability.resolve(game, card, chosen);
  return true;
}

/** Each of our planeswalkers uses the loyalty ability we choose for it, if it hasn't used one this turn. */
export function useOurLoyaltyAbilities(game: GameCore): void {
  for (const permanent of game.battlefield.slice()) {
    if (hasUsedLoyaltyAbilityThisTurn(game, permanent)) continue;
    if (!rulesOf(permanent.card)?.activatedAbilities) continue;
    const abilityName = game.chooseLoyaltyAbility(permanent);
    if (abilityName !== null) activateAbility(game, permanent, abilityName);
  }
}

/** Runs a payment for an ability of this permanent: if it is a creature, mana only creature abilities may spend
 *  counts (Shang-Chi: GameCore.isPayingForCreatureAbility). */
export function whilePayingFor<T>(
  game: GameCore,
  permanent: Permanent,
  pay: () => T,
): T {
  const wasPaying = game.isPayingForCreatureAbility;
  game.isPayingForCreatureAbility = permanent.isCreature;
  try {
    return pay();
  } finally {
    game.isPayingForCreatureAbility = wasPaying;
  }
}

/** Can we pay the ability's mana (checked without paying), not counting the permanent's own mana when {T} is part
 *  of the cost? */
function canPayWithoutTappingIt(
  game: GameCore,
  permanent: Permanent,
  ability: ActivatedAbility,
): boolean {
  const wasTapped = permanent.tapped;
  if (ability.tapsIt) permanent.tapped = true;
  const canPay = whilePayingFor(game, permanent, () =>
    game.pay(manaCostNow(game, permanent, ability.manaCost!), false, false),
  );
  permanent.tapped = wasTapped;
  return canPay;
}

/** The mana cost of the permanent's ability of this name now (after manaCostNow), or null if it has no such ability
 *  with a mana cost. */
export function abilityManaCostNow(
  game: GameCore,
  permanent: Permanent,
  abilityName: string,
): Cost | null {
  const manaCost = abilityOfPermanent(game, permanent, abilityName)?.manaCost;
  return manaCost ? manaCostNow(game, permanent, manaCost) : null;
}

/** The ability's mana cost, less what our permanents take off it (Sam: a Food's abilities cost {1} less; Biomancer's
 *  Familiar {2} less, but never below one mana). */
function manaCostNow(
  game: GameCore,
  permanent: Permanent,
  manaCost: string,
): Cost {
  let cost = Cost.parse(manaCost);
  // Agatha's Soul Cauldron: a creature's ability may be paid with mana of any colour, so its colours count as generic
  if (
    permanent.isCreature &&
    game.battlefield.some(
      (source) => rulesOf(source.card)?.letsCreatureAbilitiesSpendAnyColour,
    )
  )
    cost = new Cost(cost.manaValue);
  if (!game.mayHaveStaticEffects) return cost;
  let reduction = 0;
  let isAtLeastOneMana = false;
  for (const source of game.battlefield) {
    const rules = rulesOf(source.card);
    const sourceReduction =
      rules?.reducesAbilityCostOf?.(game, source, permanent) ?? 0;
    reduction += sourceReduction;
    if (sourceReduction > 0 && rules?.leavesAbilityCostAtLeastOneMana)
      isAtLeastOneMana = true;
  }
  if (!reduction) return cost;
  const colouredMana = cost.manaValue - cost.generic;
  const leastGeneric = isAtLeastOneMana && colouredMana === 0 ? 1 : 0;
  return cost.withGeneric(Math.max(leastGeneric, cost.generic - reduction));
}

function hasUsedLoyaltyAbilityThisTurn(
  game: GameCore,
  permanent: Permanent,
): boolean {
  return permanent.loyaltyAbilityTurn === game.turn;
}

/** A creature can't pay {T} the turn it came under our control, unless it has haste or we may activate its abilities
 *  as though it had (Tyvar). */
function isSummoningSick(game: GameCore, permanent: Permanent): boolean {
  return (
    permanent.card.isCreature &&
    permanent.sick &&
    !game.hasOwnKeyword(permanent, 'haste') &&
    !game.ourCreaturesHave('haste') &&
    !game.mayActivateAsThoughHaste()
  );
}
