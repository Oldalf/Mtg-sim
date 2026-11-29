/**
 * Activated abilities (rule 602) and planeswalkers' loyalty abilities (rule 606). A card rule lists its abilities
 * (CardRules.activatedAbilities): what each costs and does. The deck decides when to activate one
 * (GameCore.activateAbility) and which loyalty ability to use (GameCore.chooseLoyaltyAbility). The turn uses each
 * planeswalker's loyalty ability in our main phases (useOurLoyaltyAbilities).
 */
import { Cost } from '../cards/cards';
import { rulesOf } from '../card-rules/card-rules';
import type { ActivatedAbility } from '../card-rules/card-rules';
import type { GameCore } from './game-core';
import type { Permanent } from './game-types';

/** The permanent's ability of this name, or undefined. */
export function abilityNamed(
  permanent: Permanent,
  abilityName: string,
): ActivatedAbility | undefined {
  return rulesOf(permanent.card)?.activatedAbilities?.find(
    (ability) => ability.name === abilityName,
  );
}

/** Can this ability of the permanent be activated now: it is on the battlefield, its costs can be paid and the card
 *  allows it? (The mana is checked without paying.) */
export function canActivateAbility(
  game: GameCore,
  permanent: Permanent,
  ability: ActivatedAbility,
): boolean {
  if (!game.battlefield.includes(permanent)) return false;
  if (ability.tapsIt && (permanent.tapped || isSummoningSick(game, permanent)))
    return false;
  if (ability.loyalty !== undefined) {
    if (hasUsedLoyaltyAbilityThisTurn(game, permanent)) return false;
    if ((permanent.loyalty ?? 0) + ability.loyalty < 0) return false;
  }
  if (ability.manaCost && !game.pay(Cost.parse(ability.manaCost), false, false))
    return false;
  return ability.canActivate?.(game, permanent) ?? true;
}

/** Activates the ability: pays its costs, then it resolves. A planeswalker with no loyalty left goes to the
 *  graveyard (rule 704.5i). Returns false when it can't be activated now. */
export function activateAbility(
  game: GameCore,
  permanent: Permanent,
  abilityName: string,
): boolean {
  const ability = abilityNamed(permanent, abilityName);
  if (!ability || !canActivateAbility(game, permanent, ability)) return false;
  if (ability.manaCost && !game.pay(Cost.parse(ability.manaCost))) return false;
  if (ability.tapsIt) permanent.tapped = true;
  if (ability.loyalty !== undefined) {
    permanent.loyaltyAbilityTurn = game.turn;
    permanent.loyalty = (permanent.loyalty ?? 0) + ability.loyalty;
  }
  game.say(permanent.card, `activates ${ability.name}`);
  ability.resolve(game, permanent);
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

/** Each of our planeswalkers uses the loyalty ability we choose for it, if it hasn't used one this turn. */
export function useOurLoyaltyAbilities(game: GameCore): void {
  for (const permanent of game.battlefield.slice()) {
    if (hasUsedLoyaltyAbilityThisTurn(game, permanent)) continue;
    if (!rulesOf(permanent.card)?.activatedAbilities) continue;
    const abilityName = game.chooseLoyaltyAbility(permanent);
    if (abilityName !== null) activateAbility(game, permanent, abilityName);
  }
}

function hasUsedLoyaltyAbilityThisTurn(
  game: GameCore,
  permanent: Permanent,
): boolean {
  return permanent.loyaltyAbilityTurn === game.turn;
}

/** A creature can't pay {T} the turn it came under our control, unless it has haste. */
function isSummoningSick(game: GameCore, permanent: Permanent): boolean {
  return (
    permanent.card.isCreature &&
    permanent.sick &&
    !game.hasOwnKeyword(permanent, 'haste') &&
    !game.ourCreaturesHave('haste')
  );
}
