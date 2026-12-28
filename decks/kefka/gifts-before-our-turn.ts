/**
 * Gifts Ungiven at the end of the opponents' turns: four mana then, and the win with the lands we untap. Only when a
 * line wins next turn however the opponent splits the pile, whatever we draw.
 */
import { GIFTS_UNGIVEN } from './cards';
import type { KefkaGame } from './game';
import {
  PlannedGifts,
  castGiftsFor,
  giftsPilesForAWin,
  waysToSplit,
} from './gifts-piles';
import { Cost } from '../../engine/cards/cards';
import { Candidate } from '../../engine/game/game-types';
import { describePosition, findWinLine } from '../../engine/game/win-line';

const GIFTS_IN_END_STEP_SCORE = 95;

/** The Gifts Ungiven found for a position, or null when none wins next turn. */
export interface RememberedGifts {
  position: string;
  planned: PlannedGifts | null;
}

export function giftsBeforeOurTurnCandidates(game: KefkaGame): Candidate[] {
  const planned = giftsThatWinNextTurn(game);
  if (planned === null) return [];
  return [
    {
      score: GIFTS_IN_END_STEP_SCORE,
      cost: new Cost(),
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => castGiftsFor(game, planned),
    },
  ];
}

/** The mana kept untapped on our turn for Gifts Ungiven at the end of the opponents' turns. */
export function manaHeldForGifts(game: KefkaGame): number {
  const gifts = game.hand.find((card) => card.name === GIFTS_UNGIVEN);
  if (!gifts || giftsThatWinNextTurn(game) === null) return 0;
  return game.effectiveCost(gifts).manaValue;
}

/** The pile that wins next turn, when we hold Gifts Ungiven and its mana is open. */
function giftsThatWinNextTurn(game: KefkaGame): PlannedGifts | null {
  if (game.config.opponents_end_step !== true) return null;
  const gifts = game.hand.find((card) => card.name === GIFTS_UNGIVEN);
  if (!gifts || !game.canPay(game.effectiveCost(gifts), true)) return null;
  const position = describePosition(game);
  if (game.rememberedGifts?.position !== position) {
    // (the planner's copies look one play ahead: a search in each would be far too slow)
    if (game.inRollout) return null;
    game.rememberedGifts = { position, planned: findGifts(game) };
  }
  return game.rememberedGifts.planned;
}

function findGifts(game: KefkaGame): PlannedGifts | null {
  for (const pile of giftsPilesForAWin(game)) {
    const planned = longestWayToWinNextTurn(game, pile);
    if (planned) return planned;
  }
  return null;
}

/** The split with the longest way to the win (the opponent chooses it), or null when one of them doesn't win. */
function longestWayToWinNextTurn(
  game: KefkaGame,
  pile: string[],
): PlannedGifts | null {
  let longest: PlannedGifts | null = null;
  let mostMoves = 0;
  for (const keptCards of waysToSplit(pile)) {
    const planned = { pile, keptCards };
    const moveCount = countMovesToWinNextTurn(game, planned);
    if (moveCount === null) return null;
    if (moveCount > mostMoves) {
      longest = planned;
      mostMoves = moveCount;
    }
  }
  return longest;
}

function countMovesToWinNextTurn(
  game: KefkaGame,
  planned: PlannedGifts,
): number | null {
  const copy = game.copyForSearch();
  if (!castGiftsFor(copy, planned)) return null;
  const nextTurn = copy.copyAtNextTurn();
  nextTurn.isInOpponentsTurn = false;
  nextTurn.playLand();
  return findWinLine(nextTurn)?.length ?? null;
}
