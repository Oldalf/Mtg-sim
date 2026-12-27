/**
 * What the flash enablers do here:
 *   - our own end step, after Necropotence's cards came: Borne Upon a Wind or Emergence Zone, then the Oracle win;
 *   - the end step before our turn: Griselbrand (griselbrand.ts), or with the mana left over Valley Floodcaller, or Borne Upon a Wind for its card.
 *   - an opponent's end step, or in response to its win attempt: the same Oracle win (instant-speed.ts, wins_on_opponents_turns).
 */
import { CardDef } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import {
  BORNE_UPON_A_WIND,
  costOfFlashForEverySpell,
  gainFlashForEverySpell,
} from '../../../engine/game/instant-speed';
import {
  COMBO_SCORE,
  oracleComboCandidates,
} from '../../../engine/game/oracle-combo-deck';
import { VALLEY_FLOODCALLER } from '../shared/mill-loops/cards';
import { cardInHand } from '../shared/mill-loops/gale-casts';
import { griselbrandCandidates } from './griselbrand';
import type { GaleHauntedUndyingGame } from './game';

const FLOODCALLER_SCORE = 60;
const BORNE_FOR_A_CARD_SCORE = 50;

/** Oracle in hand needs a card that gives creatures flash too. Oracle in the graveyard comes back with Reanimate, so
 *  Valley Floodcaller is enough. */
export function instantSpeedWinCandidates(
  game: GaleHauntedUndyingGame,
): Candidate[] {
  const winLines = oracleComboCandidates(game);
  const isFlashThere =
    game.sorceriesHaveFlashThisTurn ||
    (game.isOnBattlefield(VALLEY_FLOODCALLER) && !game.oracleInHand());
  if (isFlashThere) return winLines;
  const flashCost = costOfFlashForEverySpell(game);
  if (!flashCost) return [];
  const line = winLines.find(({ cost }) =>
    game.canPay(cost.plus(flashCost), true),
  );
  if (!line) return [];
  return [
    {
      score: COMBO_SCORE,
      cost: flashCost,
      isInstantOrSorcery: true,
      isPaidInItsAction: true,
      action: () => gainFlashForEverySpell(game, line.cost),
    },
  ];
}

export function opponentsEndStepCandidates(
  game: GaleHauntedUndyingGame,
): Candidate[] {
  const cast = (
    card: CardDef,
    score: number,
    action: () => boolean,
  ): Candidate => ({
    score,
    cost: game.effectiveCost(card),
    isInstantOrSorcery: card.isInstantOrSorcery,
    action,
  });
  const candidates: Candidate[] = griselbrandCandidates(game);
  const floodcaller = cardInHand(game, VALLEY_FLOODCALLER);
  if (floodcaller)
    candidates.push(
      cast(floodcaller, FLOODCALLER_SCORE, () =>
        game.castPermanent(floodcaller),
      ),
    );
  const borne = cardInHand(game, BORNE_UPON_A_WIND);
  // (with both pieces in hand it is worth more as the answer to a stopped win)
  if (borne && game.winPiecesMissing().length)
    candidates.push(
      cast(borne, BORNE_FOR_A_CARD_SCORE, () =>
        game.castInstantOrSorcery(borne),
      ),
    );
  return candidates;
}
