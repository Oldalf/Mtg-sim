/**
 * The backup win without the library: Prologue to Phyresis (a poison counter each, cast early as a cantrip), then one
 * Expansion Algorithm with X big enough to proliferate every opponent to 10 poison. The card text and rules are the
 * engine's (card-rules/draw-spells.ts); this is only when to cast it and with which X.
 */
import { CardDef, Cost } from '../../../engine/cards/cards';
import { Candidate } from '../../../engine/game/game-types';
import { COMBO_SCORE } from '../../../engine/game/oracle-combo-deck';
import type { GaleOracleAlgorithmGame } from './game';
import { EXPANSION_ALGORITHM } from './cards';

const POISON_TO_WIN = 10;

/** The X that takes every living opponent to 10 poison, or null when an opponent has no poison counter yet (the
 *  proliferate would skip them) or none is left to beat. */
export function xToPoisonEveryOpponent(
  game: GaleOracleAlgorithmGame,
): number | null {
  const poisonOfLivingOpponents = game.poison.filter(
    (_poison, slot) => game.life[slot] > 0,
  );
  if (
    !poisonOfLivingOpponents.length ||
    poisonOfLivingOpponents.some((poison) => poison === 0)
  )
    return null;
  return POISON_TO_WIN - Math.min(...poisonOfLivingOpponents);
}

/** Expansion Algorithm with exactly the lethal X, when we can pay it. In a pod it is held, like the Oracle line, until
 *  a counterspell can cover it or from go_unprotected_turn on. */
export function poisonCandidates(game: GaleOracleAlgorithmGame): Candidate[] {
  const algorithm = game.hand.find((card) => card.name === EXPANSION_ALGORITHM);
  const x = xToPoisonEveryOpponent(game);
  if (!algorithm || x === null) return [];
  const isHeldForProtection =
    game.isPodGame() &&
    !game.areOpponentsLockedOutOfSpells() &&
    game.counterspellsWeCanCast().length === 0 &&
    game.turn < (game.config.go_unprotected_turn as number);
  if (isHeldForProtection) return [];
  const base = Cost.parse('{U}{U}').withGeneric(x);
  const cost = game.effectiveCost(algorithm, base);
  return [
    {
      score: COMBO_SCORE,
      cost,
      isInstantOrSorcery: true,
      isPaidInItsAction: false,
      action: () => castAlgorithmAsTheWin(game, algorithm, base, x),
    },
  ];
}

function castAlgorithmAsTheWin(
  game: GaleOracleAlgorithmGame,
  algorithm: CardDef,
  base: Cost,
  x: number,
): boolean {
  // a pod: the others may counter it as the win (the engine's answers, winAttempt below)
  game.declareWin({ spells: [EXPANSION_ALGORITHM], perms: [] });
  const wasCast = game.castAsTheStartOfOurWin(() =>
    game.castInstantOrSorcery(algorithm, false, base, `x=${x}`),
  );
  if (!game.areOpponentsBeaten()) game.declaredWin = null;
  return wasCast;
}
