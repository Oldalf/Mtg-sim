/**
 * Deadeye Navigator and Great Oak Guardian (Kinnan's win, ROADMAP step 14): Deadeye pairs with Great Oak Guardian,
 * and each has "{1}{U}: exile this creature, then return it". Blinking Great Oak untaps every creature we control (its
 * enter trigger, untappers.ts) and gives them +2/+2, so the creature mana sources pay for the next blink. Biomancer's
 * Familiar takes {2} off the blink ({U} left).
 *
 * The check does not play the rounds: it asks the payment code (on a copy of the game) whether the creature mana
 * sources alone, untapped, pay for one blink and one mana more. If so the mana and the pump are endless.
 */
import { Cost } from '../cards/cards';
import type { GameCore } from '../game/game-core';
import { emptyPool } from '../game/game-types';

export const DEADEYE_NAVIGATOR = 'Deadeye Navigator';
export const GREAT_OAK_GUARDIAN = 'Great Oak Guardian';
export const BIOMANCERS_FAMILIAR = "Biomancer's Familiar";

/** The loop's pieces: the creatures whose abilities and enter trigger it uses. */
export const BLINK_LOOP_PIECES = [DEADEYE_NAVIGATOR, GREAT_OAK_GUARDIAN];

/** What one blink costs now: {1}{U}, with Biomancer's Familiar {U}. */
export function blinkCost(game: GameCore): Cost {
  const cost = Cost.parse('{1}{U}');
  return game.isOnBattlefield(BIOMANCERS_FAMILIAR) ? cost.withGeneric(0) : cost;
}

/** Are both loop creatures out (Deadeye pairs with Great Oak Guardian as the second one enters)? */
export function areBlinkLoopPiecesOut(game: GameCore): boolean {
  return BLINK_LOOP_PIECES.every((name) => game.isOnBattlefield(name));
}

/** Do the creature mana sources, all untapped by a blink, pay for the next blink with a mana to spare (and can we pay
 *  the first blink now)? Asked of a copy where every permanent but the creatures is tapped. */
export function blinkLoopMakesEndlessMana(game: GameCore): boolean {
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
