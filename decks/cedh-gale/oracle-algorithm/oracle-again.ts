/** After a stopped win Thassa's Oracle stands on the battlefield with its trigger spent. Snap returns it to hand, so it
 *  is a piece again, and untaps the two lands that paid for it. */
import { Candidate } from '../../../engine/game/game-types';
import { THASSAS_ORACLE } from '../../../engine/game/oracle-combo-deck';
import { LABORATORY_MANIAC } from '../shared/cards';
import type { GaleOracleAlgorithmGame } from './game';

export const SNAP = 'Snap';
/** Before the other plays of the turn: the lands untap again. */
const RETURN_ORACLE_SCORE = 92;

/** Snap on our spent Oracle, when no other Oracle is ready. */
export function returnSpentOracleCandidates(
  game: GaleOracleAlgorithmGame,
): Candidate[] {
  const snap = game.hand.find((card) => card.name === SNAP);
  const spentOracle = game.battlefield.find(
    (permanent) => permanent.card.name === THASSAS_ORACLE,
  );
  if (!snap || !spentOracle || game.hasOracle()) return [];
  return [
    {
      score: RETURN_ORACLE_SCORE,
      cost: game.effectiveCost(snap),
      isInstantOrSorcery: true,
      action: () => game.castInstantOrSorceryChoosing(snap, spentOracle),
    },
  ];
}

/** What stands in for the spent Oracle and is not at hand: Snap to use it again, else Laboratory Maniac. */
export function missingStandInForSpentOracle(
  game: GaleOracleAlgorithmGame,
): string | null {
  const isAtHand = (name: string) =>
    game.isOnBattlefield(name) || game.hand.some((card) => card.name === name);
  if (game.hasOracle() || isAtHand(SNAP) || isAtHand(LABORATORY_MANIAC))
    return null;
  return game.library.some((card) => card.name === SNAP)
    ? SNAP
    : LABORATORY_MANIAC;
}
