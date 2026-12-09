/**
 * Kinnan's win: Deadeye Navigator and Great Oak Guardian (see PLAN.md "Simulation rules"). Deadeye pairs with Great Oak
 * Guardian, and each has "{1}{U}: exile this creature, then return it". Blinking Great Oak untaps every creature we
 * control (its enter trigger) and gives them +2/+2, so the creature mana sources pay for the next blink: with Kinnan
 * two of them make more than the blink costs, and each round adds +2/+2 to every creature. Biomancer's Familiar takes
 * {2} off the blink ({U} left).
 *
 * The check does not play the rounds: it asks the engine's payment code (on a copy of the game) whether the creature
 * mana sources alone, untapped, pay for one blink and one mana more. If so the mana and the pump are endless, and the
 * win is declared: with endless mana Kinnan flips the whole library (or Ulvenwald Oddity is cast from hand), Oddity
 * becomes Behemoth ({5}{G}{G}: trample and haste for the team), and the +2/+2 a round is as big as it needs to be.
 *
 * Not the primer's Pili-Pala combo: Pili-Pala is untapped for mana, not tapped, so Kinnan adds nothing to it and
 * Pili-Pala with Biomancer's Familiar nets no mana (card text and Scryfall rulings).
 */
import {
  BIOMANCERS_FAMILIAR,
  DEADEYE_NAVIGATOR,
  GREAT_OAK_GUARDIAN,
  KINNAN,
  ULVENWALD_ODDITY,
} from './cards';
import type { KinnanGame } from './game';
import { Cost } from '../../engine/cards/cards';
import { emptyPool } from '../../engine/game/game-types';

/** The loop's pieces: the creatures whose abilities and enter trigger it uses. */
export const LOOP_PIECES = [DEADEYE_NAVIGATOR, GREAT_OAK_GUARDIAN];

/** What one blink costs now: {1}{U}, with Biomancer's Familiar {U}. */
export function blinkCost(game: KinnanGame): Cost {
  const cost = Cost.parse('{1}{U}');
  return game.isOnBattlefield(BIOMANCERS_FAMILIAR) ? cost.withGeneric(0) : cost;
}

/** Are both loop creatures out (Deadeye pairs with Great Oak Guardian as the second one enters)? */
export function areLoopPiecesOut(game: KinnanGame): boolean {
  return LOOP_PIECES.every((name) => game.isOnBattlefield(name));
}

/** Do the creature mana sources, all untapped by a blink, pay for the next blink with a mana to spare (and can we pay
 *  the first blink now)? Asked of a copy where every permanent but the creatures is tapped. */
export function makesEndlessMana(game: KinnanGame): boolean {
  const cost = blinkCost(game);
  if (!game.canPay(cost, true)) return false;
  const afterBlink = game.clone();
  afterBlink.pool = emptyPool();
  for (const permanent of afterBlink.battlefield)
    permanent.tapped = !permanent.isCreature;
  // Great Oak comes back as a new object each blink: summoning sick, so it cannot tap for mana (unless Shang-Chi)
  afterBlink.findPermanent(GREAT_OAK_GUARDIAN)!.sick = true;
  return (
    afterBlink.canPay(cost, true) &&
    afterBlink.canPay(cost.withGeneric(cost.generic + 1), true)
  );
}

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
    areLoopPiecesOut(game) &&
    canGetHasteAndTrample(game) &&
    makesEndlessMana(game)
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
  game.loopWinPieceNames = [
    ...LOOP_PIECES,
    ...(needsKinnanToFlip ? [KINNAN] : []),
  ];
  game.podPre = [
    game.life.slice(),
    game.opponentLibrarySizes.slice(),
    game.poison.slice(),
  ];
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
