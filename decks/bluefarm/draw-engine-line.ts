/**
 * When Necropotence and Necrodominance ({B}{B}{B}) are cast, and the rituals and Simian Spirit Guide that pay for them (the
 * planner tries only one ritual at a time, and never the Guide). First choice: with mana left for the win after a big
 * draw (end-step-win.ts), when the hand holds no slower win: the draw costs our life and our draw step.
 */
import {
  INTUITION,
  NECRODOMINANCE,
  NECROPOTENCE,
  TUTORS,
  VALUE,
} from './cards';
import { canPayForBorne, subsetsSmallestFirst } from './end-step-win';
import type { BlueFarmGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { RITUALS } from '../../engine/cards/card-facts';
import { Candidate } from '../../engine/game/game-types';
import { castForMana } from '../../engine/game/win-line';

/** In the order we use them: the Guide's {R} helps pay for Cabal Ritual; the one that sacrifices a creature last. */
const ONE_SHOT_MANA = [
  'Simian Spirit Guide',
  'Dark Ritual',
  'Cabal Ritual',
  'Rite of Flame',
  'Culling the Weak',
];

/** A big draw this turn (end-step-win.ts) goes before the commanders. */
const BIG_DRAW_SCORE = 97;
/** Without mana left for a win after the draw, only a hand this empty (lands and rituals not counted) is refilled. */
const MOST_SPELLS_FOR_A_REFILL = 1;

export function drawEngineCandidates(game: BlueFarmGame): Candidate[] {
  return [NECROPOTENCE, NECRODOMINANCE].flatMap((name) => {
    const drawEngine = game.hand.find((card) => card.name === name);
    if (!drawEngine || (name === NECRODOMINANCE && game.hasBreach())) return [];
    const manaForABigDraw = isWinInHand(game)
      ? null
      : manaCardsThatPayFor(game, drawEngine, canPayForBorne);
    const manaCards =
      manaForABigDraw ??
      (isRefillWorthCasting(game, drawEngine)
        ? manaCardsThatPayFor(game, drawEngine)
        : null);
    if (!manaCards) return [];
    return [
      {
        score: manaForABigDraw ? BIG_DRAW_SCORE : VALUE[name],
        cost: new Cost(),
        isInstantOrSorcery: false,
        isPaidInItsAction: true,
        action: () => castWith(game, drawEngine, manaCards),
      },
    ];
  });
}

/** A draw engine without a big draw: no draw step from now on, so only when our hand is nearly empty. Necrodominance not
 *  with Breach: it exiles what would go to our graveyard, and the loop has nothing to escape. */
export function isRefillWorthCasting(
  game: BlueFarmGame,
  drawEngine: CardDef,
): boolean {
  if (drawEngine.name === NECRODOMINANCE && game.hasBreach()) return false;
  const otherSpells = game.hand.filter(
    (card) =>
      card.land === null && card !== drawEngine && !RITUALS.has(card.name),
  );
  return otherSpells.length <= MOST_SPELLS_FOR_A_REFILL;
}

function manaCardsThatPayFor(
  game: BlueFarmGame,
  drawEngine: CardDef,
  isEnoughLeft: (gameAfter: BlueFarmGame) => boolean = () => true,
): string[] | null {
  const inHand = ONE_SHOT_MANA.filter((name) =>
    game.hand.some((card) => card.name === name),
  );
  return (
    subsetsSmallestFirst(inHand).find((names) => {
      const copy = game.copyForSearch();
      return castWith(copy, drawEngine, names) && isEnoughLeft(copy);
    }) ?? null
  );
}

function castWith(
  game: BlueFarmGame,
  drawEngine: CardDef,
  manaCards: string[],
): boolean {
  for (const name of manaCards) {
    const card = game.hand.find((other) => other.name === name);
    if (!card || !castForMana(game, card)) return false;
  }
  return (
    game.canPay(game.effectiveCost(drawEngine)) &&
    game.castPermanent(drawEngine)
  );
}

/** Can the cards we hold already become a win: Intuition, or a tutor for each piece missing? */
function isWinInHand(game: BlueFarmGame): boolean {
  const tutorsInHand = game.hand.filter((card) =>
    TUTORS.includes(card.name),
  ).length;
  const piecesMissing = Math.min(
    game.countOraclePiecesMissing(),
    game.breachLoopPiecesMissing().length,
  );
  return (
    game.hand.some((card) => card.name === INTUITION) ||
    piecesMissing <= tutorsInHand
  );
}
