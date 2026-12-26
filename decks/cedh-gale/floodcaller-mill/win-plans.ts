/**
 * Which win the tutors look for: a mill loop (Valley Floodcaller, or Hullbreaker Horror brought back) or Thassa's
 * Oracle. A loop goes first while it misses at most `loop_head_start` cards more than the Oracle line.
 */
import { CardDef } from '../../../engine/cards/cards';
import {
  BRAIN_FREEZE,
  REANIMATE,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import {
  ENTOMB,
  HULLBREAKER_HORROR,
  RETURN_SPELLS,
  VALLEY_FLOODCALLER,
} from './cards';
import { cardInHand, isInstantAtHand } from '../shared/mill-loops/gale-casts';
import type { GaleFloodcallerMillGame } from './game';
import {
  canAffordTheLifeForHullbreaker,
  isHullbreakerInGraveyard,
} from '../shared/mill-loops/hullbreaker-reanimation';
import { tutorForBrainFreeze } from '../shared/mill-loops/mill-loop';
import {
  floodcallerWithKnack,
  loopRocksAtHand,
} from '../shared/mill-loops/rock-rounds';

/** The artifacts a tutor takes for a loop, the best first. */
const ROCKS_TO_FIND = ['Sol Ring', 'Mana Vault', 'Lotus Petal', 'Chrome Mox'];

export interface WinPlan {
  /** The cards the plan misses (one of several names may do). */
  names: string[];
  /** How many cards it misses; Infinity when it can't be done any more. */
  missingCount: number;
}
const IMPOSSIBLE: WinPlan = { names: [], missingCount: Infinity };

const isInLibrary = (game: GaleFloodcallerMillGame, name: string) =>
  game.library.some((card) => card.name === name);

/** The plan of a loop that misses these cards (each group: one of its names will do) and works with this many
 *  artifacts. */
function loopPlan(
  game: GaleFloodcallerMillGame,
  missingGroups: string[][],
  rocksNeeded: number,
): WinPlan {
  const groups = missingGroups.slice();
  // (a tutor in hand finds Brain Freeze during the loop, once the other cards are there)
  const isTutorEnough = !groups.length && !!tutorForBrainFreeze(game);
  if (!isInstantAtHand(game, BRAIN_FREEZE) && !isTutorEnough)
    groups.push([BRAIN_FREEZE]);
  const isLost = (group: string[]) =>
    !group.some((name) => isInLibrary(game, name));
  if (groups.some(isLost)) return IMPOSSIBLE;
  const rocksMissing = Math.max(0, rocksNeeded - loopRocksAtHand(game).length);
  const rocks = rocksMissing
    ? ROCKS_TO_FIND.filter((name) => isInLibrary(game, name))
    : [];
  return {
    names: [...groups.flat(), ...rocks],
    missingCount: groups.length + rocksMissing,
  };
}

/** Valley Floodcaller, Banishing Knack, one artifact, Brain Freeze. */
export function floodcallerPlan(game: GaleFloodcallerMillGame): WinPlan {
  const missing: string[][] = [];
  if (
    !game.isOnBattlefield(VALLEY_FLOODCALLER) &&
    !cardInHand(game, VALLEY_FLOODCALLER)
  )
    missing.push([VALLEY_FLOODCALLER]);
  if (
    !floodcallerWithKnack(game) &&
    !RETURN_SPELLS.some((name) => isInstantAtHand(game, name))
  )
    missing.push(RETURN_SPELLS);
  return loopPlan(game, missing, 1);
}

/** Hullbreaker Horror (out, or Entomb and Reanimate), two artifacts, Brain Freeze. */
export function hullbreakerPlan(game: GaleFloodcallerMillGame): WinPlan {
  if (game.isOnBattlefield(HULLBREAKER_HORROR)) return loopPlan(game, [], 2);
  if (!canAffordTheLifeForHullbreaker(game)) return IMPOSSIBLE;
  const missing: string[][] = [];
  if (!isHullbreakerInGraveyard(game)) {
    if (!isInLibrary(game, HULLBREAKER_HORROR)) return IMPOSSIBLE;
    if (!cardInHand(game, ENTOMB)) missing.push([ENTOMB]);
  }
  if (!cardInHand(game, REANIMATE)) missing.push([REANIMATE]);
  return loopPlan(game, missing, 2);
}

/** The loop that misses fewer cards. */
export function closerLoopPlan(game: GaleFloodcallerMillGame): WinPlan {
  const floodcaller = floodcallerPlan(game);
  const hullbreaker = hullbreakerPlan(game);
  return hullbreaker.missingCount < floodcaller.missingCount
    ? hullbreaker
    : floodcaller;
}

/** `names`: the pieces the Oracle deck would look for (GaleOracleAlgorithmGame.winPiecesMissing). */
export function oraclePlan(
  game: GaleFloodcallerMillGame,
  names: string[],
): WinPlan {
  if (!game.hasOracle() && !isInLibrary(game, THASSAS_ORACLE))
    return IMPOSSIBLE;
  const isExilerMissing = !game.libraryExilerInHand();
  if (isExilerMissing && !names.some((name) => isInLibrary(game, name)))
    return IMPOSSIBLE;
  return {
    names,
    missingCount: (game.hasOracle() ? 0 : 1) + (isExilerMissing ? 1 : 0),
  };
}

/** The two plans, the one to go for first. */
export function plansInOrder(
  game: GaleFloodcallerMillGame,
  loop: WinPlan,
  oracle: WinPlan,
): WinPlan[] {
  const headStart = game.config.loop_head_start as number;
  if (loop.missingCount === Infinity) return [oracle, loop];
  return loop.missingCount <= oracle.missingCount + headStart
    ? [loop, oracle]
    : [oracle, loop];
}

/** What each tutor may search for; the tutors not named here find any card. */
const TUTOR_FINDS: Record<string, (card: CardDef) => boolean> = {
  Spellseeker: (card) => card.isInstantOrSorcery && card.manaValue <= 2,
  'Mystical Tutor': (card) => card.isInstantOrSorcery,
  'Solve the Equation': (card) => card.isInstantOrSorcery,
  'Personal Tutor': (card) => card.isSorcery,
  'Muddle the Mixture': (card) => card.manaValue === 2,
};

/** Can this tutor find one of these cards in our library? */
export function canFindOneOf(
  game: GaleFloodcallerMillGame,
  tutor: CardDef,
  names: string[],
): boolean {
  const mayFind = TUTOR_FINDS[tutor.name] ?? (() => true);
  return game.library.some(
    (card) => names.includes(card.name) && mayFind(card),
  );
}
