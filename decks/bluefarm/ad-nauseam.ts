/**
 * Ad Nauseam: when we cast it. In our main phase only with mana to spare, else at the end of the opponents' turns,
 * where its own cost is enough as we untap right after (the primer's turbo line). There instant rituals help to pay.
 */
import type { BlueFarmGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';
import { oracleComboCandidates } from '../../engine/game/oracle-combo-deck';

export const AD_NAUSEAM = 'Ad Nauseam';
/** Ad Nauseam with this much mana spare after its own cost (the primer: on 5 mana alone it rarely wins). */
const MANA_SPARE_FOR_AD_NAUSEAM = 2;
const AD_NAUSEAM_IN_END_STEP_SCORE = 90;
/** The rituals we may cast on an opponent's turn; the one that sacrifices a creature last. */
const INSTANT_RITUALS = ['Dark Ritual', 'Cabal Ritual', 'Culling the Weak'];

export function isAdNauseamWorthCastingNow(
  game: BlueFarmGame,
  adNauseam: CardDef,
): boolean {
  return game.canPay(
    game.effectiveCost(adNauseam).plus(new Cost(MANA_SPARE_FOR_AD_NAUSEAM)),
  );
}

/** What we cast at the end of the opponents' turns (engine/game/instant-speed.ts): Ad Nauseam, after the rituals it
 *  needs. */
export function buildOpponentsEndStepCandidates(
  game: BlueFarmGame,
): Candidate[] {
  const rituals = ritualsToPayForAdNauseam(game);
  if (rituals === null) return [];
  return [
    {
      score: AD_NAUSEAM_IN_END_STEP_SCORE,
      cost: new Cost(),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => castAdNauseam(game, rituals),
    },
  ];
}

/** The mana kept untapped on our turn for Ad Nauseam at the end of the opponents' turns: all we have open, when that
 *  pays for it there but not now with mana to spare, and no win line can be paid for this turn. */
export function manaHeldForAdNauseam(game: BlueFarmGame): number {
  if (game.config.opponents_end_step !== true) return 0;
  const adNauseam = findAdNauseam(game);
  if (!adNauseam || isAdNauseamWorthCastingNow(game, adNauseam)) return 0;
  const rituals = ritualsToPayForAdNauseam(game);
  if (rituals === null) return 0;
  const canWinNow = oracleComboCandidates(game).some((combo) =>
    game.canPay(combo.cost, combo.isInstantOrSorcery),
  );
  if (canWinNow) return 0;
  const manaValue = game.effectiveCost(adNauseam).manaValue;
  return Math.min(manaValue, game.openMana());
}

function findAdNauseam(game: BlueFarmGame): CardDef | undefined {
  return game.hand.find((card) => card.name === AD_NAUSEAM);
}

/** The fewest rituals that pay for Ad Nauseam with the mana we have open (none, when that is enough), tried on a
 *  copy; null when we don't hold it or can't pay. */
function ritualsToPayForAdNauseam(game: BlueFarmGame): string[] | null {
  const adNauseam = findAdNauseam(game);
  if (!adNauseam) return null;
  const cost = game.effectiveCost(adNauseam);
  if (game.canPay(cost, true)) return [];
  const ritualsInHand = INSTANT_RITUALS.filter((name) =>
    game.hand.some((card) => card.name === name),
  );
  if (!ritualsInHand.length) return null;
  const copy = game.copyForSearch();
  const ritualsCast: string[] = [];
  for (const name of ritualsInHand) {
    if (!castFromHand(copy, name)) continue;
    ritualsCast.push(name);
    if (copy.canPay(cost, true)) return ritualsCast;
  }
  return null;
}

function castAdNauseam(game: BlueFarmGame, rituals: string[]): boolean {
  for (const name of rituals) castFromHand(game, name);
  return castFromHand(game, AD_NAUSEAM);
}

function castFromHand(game: BlueFarmGame, name: string): boolean {
  const card = game.hand.find((other) => other.name === name);
  return (
    !!card &&
    game.canPay(game.effectiveCost(card), true) &&
    game.castInstantOrSorcery(card)
  );
}
