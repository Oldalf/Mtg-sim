/**
 * Intuition at the end of the opponents' turns: three mana then, and the win with the lands we untap (the primer's
 * 3 + 3). Only when a line wins next turn with each card the opponent may give us, whatever we draw.
 */
import { INTUITION } from './cards';
import type { BlueFarmGame } from './game';
import {
  PlannedIntuition,
  castIntuitionFor,
  intuitionPiles,
} from './intuition-piles';
import { describePosition, findWinLine } from '../../engine/game/win-line';
import { Cost } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';

/** Above Ad Nauseam there: this one wins. */
const INTUITION_IN_END_STEP_SCORE = 95;

/** The Intuition found for a position, or null when none wins next turn. */
export interface RememberedIntuition {
  position: string;
  planned: PlannedIntuition | null;
}

export function intuitionBeforeOurTurnCandidates(
  game: BlueFarmGame,
): Candidate[] {
  const planned = intuitionThatWinsNextTurn(game);
  if (planned === null) return [];
  return [
    {
      score: INTUITION_IN_END_STEP_SCORE,
      cost: new Cost(),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => castIntuitionFor(game, planned),
    },
  ];
}

/** The mana kept untapped on our turn for Intuition at the end of the opponents' turns. */
export function manaHeldForIntuition(game: BlueFarmGame): number {
  if (game.config.opponents_end_step !== true) return 0;
  const intuition = game.hand.find((card) => card.name === INTUITION);
  if (!intuition || intuitionThatWinsNextTurn(game) === null) return 0;
  return game.effectiveCost(intuition).manaValue;
}

function intuitionThatWinsNextTurn(
  game: BlueFarmGame,
): PlannedIntuition | null {
  const intuition = game.hand.find((card) => card.name === INTUITION);
  if (!intuition || !game.canPay(game.effectiveCost(intuition), true))
    return null;
  const position = describePosition(game);
  if (game.rememberedIntuition?.position !== position) {
    // (the planner's copies look one play ahead: a search in each would be far too slow)
    if (game.inRollout) return null;
    game.rememberedIntuition = { position, planned: findIntuition(game) };
  }
  return game.rememberedIntuition.planned;
}

function findIntuition(game: BlueFarmGame): PlannedIntuition | null {
  for (const pile of intuitionPiles(game)) {
    const movesToWin = pile.map((gift) =>
      countMovesToWinNextTurn(game, { pile, gift }),
    );
    if (movesToWin.includes(null)) continue;
    const mostMoves = Math.max(...movesToWin.map((moves) => moves ?? 0));
    // (the opponent gives us the card with the longest way to the win)
    return { pile, gift: pile[movesToWin.indexOf(mostMoves)] };
  }
  return null;
}

function countMovesToWinNextTurn(
  game: BlueFarmGame,
  planned: PlannedIntuition,
): number | null {
  const copy = game.copyForSearch();
  if (!castIntuitionFor(copy, planned)) return null;
  const nextTurn = copy.copyAtNextTurn();
  nextTurn.isInOpponentsTurn = false;
  nextTurn.playLand();
  return findWinLine(nextTurn)?.length ?? null;
}
