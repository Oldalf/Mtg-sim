/**
 * Kinnan's win: Deadeye Navigator and Great Oak Guardian (see PLAN.md "Simulation rules"; the loop's check is the
 * engine's, engine/card-rules/deadeye-and-great-oak.ts). With Kinnan two creature mana sources make more than the blink
 * costs, and each round adds +2/+2 to every creature. When the mana is endless the win is declared: with endless mana Kinnan flips the whole library (or Ulvenwald Oddity is cast from hand), Oddity
 * becomes Behemoth ({5}{G}{G}: trample and haste for the team), and the +2/+2 a round is as big as it needs to be.
 *
 * Not the primer's Pili-Pala combo: Pili-Pala is untapped for mana, not tapped, so Kinnan adds nothing to it and
 * Pili-Pala with Biomancer's Familiar nets no mana (card text and Scryfall rulings).
 */
import {
  DEADEYE_NAVIGATOR,
  GREAT_OAK_GUARDIAN,
  KINNAN,
  ULVENWALD_ODDITY,
} from './cards';
import {
  BIOMANCERS_FAMILIAR,
  BLINK_LOOP_PIECES,
  areBlinkLoopPiecesOut,
  blinkCost,
  blinkLoopMakesEndlessMana,
} from '../../engine/card-rules/deadeye-and-great-oak';
import type { KinnanGame } from './game';

/** Can the team get haste and trample after the loop: Ulvenwald Oddity on the battlefield or in hand, or in the
 *  library with Kinnan out to flip for it? */
export function canGetHasteAndTrample(game: KinnanGame): boolean {
  if (
    game.isOnBattlefield(ULVENWALD_ODDITY) ||
    game.hand.some((card) => card.name === ULVENWALD_ODDITY)
  )
    return true;
  return (
    game.isOnBattlefield(KINNAN) &&
    game.library.some((card) => card.name === ULVENWALD_ODDITY)
  );
}

/** Is the win on the board (the loop pieces out, endless mana, a way to attack)? */
export function hasWinningLoop(game: KinnanGame): boolean {
  return (
    areBlinkLoopPiecesOut(game) &&
    canGetHasteAndTrample(game) &&
    blinkLoopMakesEndlessMana(game)
  );
}

/** Plays the win: the opponents lose all their life. False when there is no win now. */
export function goForTheWin(game: KinnanGame): boolean {
  // the planner's look-ahead games skip it: the real game tries it first (the top score)
  if (game.inRollout || !hasWinningLoop(game)) return false;
  game.wonWithLoop = true;
  // what removal hits, most important first: the two loop creatures; Kinnan only when Oddity is still to be flipped for
  const needsKinnanToFlip =
    !game.isOnBattlefield(ULVENWALD_ODDITY) &&
    !game.hand.some((card) => card.name === ULVENWALD_ODDITY);
  game.declareWin({
    spells: [],
    perms: [...BLINK_LOOP_PIECES, ...(needsKinnanToFlip ? [KINNAN] : [])],
    abilities: [DEADEYE_NAVIGATOR, GREAT_OAK_GUARDIAN],
  });
  game.sayHighlight(
    `endless mana: blink ${GREAT_OAK_GUARDIAN} with ${DEADEYE_NAVIGATOR} (${describeBlinkCost(game)} a round, the creatures untap each time), ${ULVENWALD_ODDITY} gives haste and trample`,
  );
  game.withCardDealingDamage(GREAT_OAK_GUARDIAN, () => {
    for (let i = 0; i < game.life.length; i++)
      if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
  });
  return game.hasWon();
}

function describeBlinkCost(game: KinnanGame): string {
  return game.isOnBattlefield(BIOMANCERS_FAMILIAR) ? '{U}' : '{1}{U}';
}
