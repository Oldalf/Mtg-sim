/**
 * Beseech the Mirror, bargained (an artifact, enchantment or token of ours sacrificed): the card it finds is cast for
 * free when its mana value is 4 or less. Without a bargain it is a plain tutor (candidates.ts). Bargained for:
 *   - Thassa's Oracle with a library exiler in hand: the win without the Oracle's two blue mana;
 *   - Underworld Breach with the rest of its loop at hand: the loop starts with Breach already out;
 *   - Intuition, in a line that wins this turn (win-line.ts);
 *   - Necropotence while both win lines still miss two pieces.
 */
import { BESEECH_THE_MIRROR, INTUITION, NECROPOTENCE } from './cards';
import type { BlueFarmGame } from './game';
import { CardDef, Cost, get as getCard } from '../../engine/cards/cards';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';
import { Candidate, Permanent } from '../../engine/game/game-types';
import {
  COMBO_SCORE,
  THASSAS_ORACLE,
} from '../../engine/game/oracle-combo-deck';
import { firstMin } from '../../engine/util/lists';

const BESEECH_FOR_BREACH_SCORE = 98;
const BESEECH_FOR_NECROPOTENCE_SCORE = 86;
/** Added to the value of an untapped permanent: a tapped mana rock is the cheapest bargain. */
const UNTAPPED_FODDER_VALUE = 1000;

export function bargainedBeseechCandidates(game: BlueFarmGame): Candidate[] {
  const beseech = game.hand.find((card) => card.name === BESEECH_THE_MIRROR);
  if (!beseech || !bargainFodder(game)) return [];
  const isInLibrary = (name: string) =>
    game.library.some((card) => card.name === name);
  const cost = game.effectiveCost(beseech);
  const exiler = game.libraryExilerInHand();
  if (exiler && isInLibrary(THASSAS_ORACLE))
    return [
      {
        score: COMBO_SCORE,
        cost: cost.plus(game.effectiveCost(exiler)),
        isInstantOrSorcery: true,
        isPaidInItsAction: true,
        winsTheGame: true,
        action: () => winWithBeseech(game, beseech, exiler),
      },
    ];
  const missingLoopPieces = game.breachLoopPiecesMissing();
  const isOnlyBreachMissing =
    missingLoopPieces.length === 1 &&
    missingLoopPieces[0] === UNDERWORLD_BREACH &&
    isInLibrary(UNDERWORLD_BREACH);
  if (isOnlyBreachMissing)
    return [
      bargainFor(game, beseech, UNDERWORLD_BREACH, BESEECH_FOR_BREACH_SCORE),
    ];
  const isFarFromWinning =
    missingLoopPieces.length >= 2 && !game.hasOracle() && !exiler;
  if (
    isFarFromWinning &&
    isInLibrary(NECROPOTENCE) &&
    !game.isOnBattlefield(NECROPOTENCE)
  )
    return [
      bargainFor(game, beseech, NECROPOTENCE, BESEECH_FOR_NECROPOTENCE_SCORE),
    ];
  return [];
}

function bargainFor(
  game: BlueFarmGame,
  beseech: CardDef,
  cardToFind: string,
  score: number,
): Candidate {
  return {
    score,
    cost: game.effectiveCost(beseech),
    isInstantOrSorcery: true,
    isPaidInItsAction: true,
    action: () =>
      isFreeCastAllowed(game, cardToFind) &&
      game.pay(game.effectiveCost(beseech), true) &&
      castPaidBeseech(game, beseech, cardToFind),
  };
}

/** Without Underworld Breach: with it, Intuition's pieces are found one by one. */
export function canBeseechForIntuition(game: BlueFarmGame): boolean {
  return (
    !game.hasBreach() &&
    game.hand.some((card) => card.name === BESEECH_THE_MIRROR) &&
    game.library.some((card) => card.name === INTUITION) &&
    bargainFodder(game) !== null
  );
}

export function castBeseechForIntuition(game: BlueFarmGame): boolean {
  if (!canBeseechForIntuition(game)) return false;
  const beseech = game.hand.find((card) => card.name === BESEECH_THE_MIRROR)!;
  return (
    isFreeCastAllowed(game, INTUITION) &&
    game.pay(game.effectiveCost(beseech), true) &&
    castPaidBeseech(game, beseech, INTUITION)
  );
}

function winWithBeseech(
  game: BlueFarmGame,
  beseech: CardDef,
  exiler: CardDef,
): boolean {
  if (!isFreeCastAllowed(game, THASSAS_ORACLE)) return false;
  // (both are paid at once, so paying for one can't take the colour the other needs)
  const cost = game.effectiveCost(beseech).plus(game.effectiveCost(exiler));
  if (!game.pay(cost, true)) return false;
  game.oracleCameBy = 'cast';
  game.exilerForOracleTrigger = exiler;
  try {
    return castPaidBeseech(game, beseech, THASSAS_ORACLE);
  } finally {
    game.exilerForOracleTrigger = null;
  }
}

/** Casts Beseech the Mirror with its mana already paid. The fodder is chosen now: a rock tapped for the mana first. */
function castPaidBeseech(
  game: BlueFarmGame,
  beseech: CardDef,
  cardToFind: string,
): boolean {
  const fodder = bargainFodder(game);
  if (!fodder) return false;
  const beseechCost = game.effectiveCost(beseech);
  game.pool.B += beseechCost.black;
  game.pool.C += beseechCost.generic;
  game.cardToTutorFor = cardToFind;
  try {
    return game.castInstantOrSorceryChoosing(beseech, fodder);
  } finally {
    game.cardToTutorFor = null;
  }
}

/** Cast with no mana spent: a Vexing Bauble would counter it. */
function isFreeCastAllowed(game: BlueFarmGame, cardName: string): boolean {
  return game.isSpellAllowedByStax(getCard(cardName), new Cost(), true);
}

function bargainFodder(game: BlueFarmGame): Permanent | null {
  const fodder = game.battlefield.filter(
    (permanent) =>
      permanent.land === null &&
      permanent.card.name !== NECROPOTENCE &&
      (permanent.token ||
        permanent.card.types.has('artifact') ||
        permanent.card.types.has('enchantment')),
  );
  return fodder.length
    ? firstMin(
        fodder,
        (permanent) =>
          game.battlefieldValue(permanent.card) +
          (permanent.tapped ? 0 : UNTAPPED_FODDER_VALUE),
      )
    : null;
}
