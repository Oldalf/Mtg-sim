/**
 * When Valley Floodcaller is cast. It must be ours as our turn begins before it can tap for the loop, and it has flash:
 * so we keep its mana on our turn and cast it in the end step before our next one, when the rest of the loop is near.
 */
import { CardDef } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { VALLEY_FLOODCALLER } from './cards';
import { cardInHand } from '../shared/mill-loops/gale-casts';
import type { GaleFloodcallerMillGame } from './game';
import { floodcallerPlan } from './win-plans';

/** The loop may miss this many of its other cards when the Floodcaller comes down. */
const MOST_CARDS_MISSING = 2;
/** After the tutors (85), before Gale (60). */
const KEEP_MANA_FOR_FLOODCALLER_SCORE = 75;
/** In the end step: before a tutor, whose card we draw next turn all the same. */
const FLOODCALLER_IN_THE_END_STEP_SCORE = 90;

function floodcallerWorthCasting(
  game: GaleFloodcallerMillGame,
): CardDef | null {
  const isWanted =
    !game.isOnBattlefield(VALLEY_FLOODCALLER) &&
    floodcallerPlan(game).missingCount <= MOST_CARDS_MISSING;
  return isWanted ? (cardInHand(game, VALLEY_FLOODCALLER) ?? null) : null;
}

/** Our turn: its mana is kept, on top of what a tutor for the end step keeps already. */
export function keepManaForFloodcallerCandidates(
  game: GaleFloodcallerMillGame,
): Candidate[] {
  const floodcaller = floodcallerWorthCasting(game);
  if (!floodcaller || game.isKeepingManaForFloodcaller()) return [];
  const cost = game.effectiveCost(floodcaller);
  const manaKept = game.manaHeldForEndStep() + cost.manaValue;
  if (game.openMana() < manaKept) return [];
  return [
    {
      score: KEEP_MANA_FOR_FLOODCALLER_SCORE,
      cost,
      isInstantOrSorcery: false,
      action: () => game.keepManaForFloodcaller(manaKept),
    },
  ];
}

export function endStepFloodcallerCandidates(
  game: GaleFloodcallerMillGame,
): Candidate[] {
  const floodcaller = floodcallerWorthCasting(game);
  if (!floodcaller) return [];
  return [
    {
      score: FLOODCALLER_IN_THE_END_STEP_SCORE,
      cost: game.effectiveCost(floodcaller),
      isInstantOrSorcery: false,
      action: () => game.castPermanent(floodcaller),
    },
  ];
}
