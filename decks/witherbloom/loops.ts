/**
 * Witherbloom's wins (see PLAN.md "Simulation rules"): three infinite lines, declared when their pieces are out. All
 * need Warren Soultrader (a sacrifice makes a Treasure) and a drain, and drain the table for ever:
 *
 *   squirrels  Chatterfang + Soultrader: pay 1 life, sacrifice a Squirrel, make a Treasure; Chatterfang makes a new
 *              Squirrel each time.
 *   dance      Witherbloom, Corpse Dance in hand, a creature card in the graveyard: Corpse Dance with buyback costs one
 *              mana (affinity), the Treasure from sacrificing the creature it returns pays for the next one.
 *   swarm      Witherbloom and Sprout Swarm in hand: the same, with a Saproling a round.
 *
 * The drain: Sephiroth (the sacrifice drains one opponent and gains 1 life: neutral), or Marionette Apprentice (an
 * opponent loses 1 for the creature and 1 for the Treasure spent, so two for each life paid: our life must be at least
 * half of the biggest opponent's).
 */
import {
  CHATTERFANG,
  CORPSE_DANCE,
  MARIONETTE_APPRENTICE,
  RAZAKETH,
  SEPHIROTH,
  SPROUT_SWARM,
  WARREN_SOULTRADER,
  WITHERBLOOM,
} from './cards';
import type { WitherbloomGame } from './game';
import { Cost } from '../../engine/cards/cards';
import { buybackCostOf } from '../../engine/game/casting';

export type LoopLine = 'squirrels' | 'dance' | 'swarm';

/** A Treasure pays for one mana, so a round of the dance or swarm may cost that much. */
const MANA_A_TREASURE_PAYS = 1;

/** Marionette Apprentice's drain for each life paid (the creature, then the Treasure). */
const MARIONETTE_DRAINS_PER_LIFE = 2;

function isOut(game: WitherbloomGame, name: string): boolean {
  return game.isOnBattlefield(name);
}

function isInHand(game: WitherbloomGame, name: string): boolean {
  return game.hand.some((card) => card.name === name);
}

/** In hand, or exiled for us to play (Hoarding Broodlord's find). */
function isFound(game: WitherbloomGame, name: string): boolean {
  return (
    isInHand(game, name) ||
    game.playableExile.some((entry) => entry.card.name === name)
  );
}

/** The creatures the loops need: never sacrificed as fodder. */
export const LOOP_CREATURES = new Set([
  WARREN_SOULTRADER,
  SEPHIROTH,
  MARIONETTE_APPRENTICE,
  CHATTERFANG,
  WITHERBLOOM,
  RAZAKETH,
]);

function biggestOpponentLife(game: WitherbloomGame): number {
  let biggest = 0;
  for (let i = 0; i < game.life.length; i++)
    if (game.isOpponentAlive(i)) biggest = Math.max(biggest, game.life[i]);
  return biggest;
}

/** The drain that is out and works now, or null. */
export function drainOnBattlefield(game: WitherbloomGame): string | null {
  if (isOut(game, SEPHIROTH)) return SEPHIROTH;
  if (
    isOut(game, MARIONETTE_APPRENTICE) &&
    game.myLife * MARIONETTE_DRAINS_PER_LIFE >= biggestOpponentLife(game)
  )
    return MARIONETTE_APPRENTICE;
  return null;
}

/** What a round of the spell costs now (buyback included, affinity and convoke taken off). */
function roundCost(game: WitherbloomGame, spellName: string): Cost {
  const card = game.hand.find((candidate) => candidate.name === spellName)!;
  return game.effectiveCost(card, card.cost.plus(buybackCostOf(card)!));
}

/** Does a round of this spell cost at most a Treasure, and can we pay its first one now? */
function isRoundSelfPaying(game: WitherbloomGame, spellName: string): boolean {
  const cost = roundCost(game, spellName);
  return cost.manaValue <= MANA_A_TREASURE_PAYS && game.canPay(cost, true);
}

/** The line that wins now, or null. */
export function winningLine(game: WitherbloomGame): LoopLine | null {
  if (!isOut(game, WARREN_SOULTRADER) || drainOnBattlefield(game) === null)
    return null;
  if (isOut(game, CHATTERFANG)) return 'squirrels';
  if (!isOut(game, WITHERBLOOM)) return null;
  if (
    isInHand(game, CORPSE_DANCE) &&
    game.graveyard.some((card) => card.isCreature) &&
    isRoundSelfPaying(game, CORPSE_DANCE)
  )
    return 'dance';
  if (isInHand(game, SPROUT_SWARM) && isRoundSelfPaying(game, SPROUT_SWARM))
    return 'swarm';
  return null;
}

/** The cards the best line still needs (by name, most useful first): what a search should find. */
export function missingLoopPieces(game: WitherbloomGame): string[] {
  const missing = (names: string[]) =>
    names.filter((name) => !isOut(game, name) && !isFound(game, name));
  const drainMissing = drainOnBattlefield(game) ? [] : [SEPHIROTH];
  const lines: string[][] = [
    [WARREN_SOULTRADER, ...drainMissing, CHATTERFANG],
    [WARREN_SOULTRADER, ...drainMissing, WITHERBLOOM, SPROUT_SWARM],
    [WARREN_SOULTRADER, ...drainMissing, WITHERBLOOM, CORPSE_DANCE],
  ];
  // the line with the fewest cards still to find (a card in hand is not out yet, but is found)
  let best = lines[0];
  for (const line of lines)
    if (missing(line).length < missing(best).length) best = line;
  return missing(best);
}

/** Plays the win: the opponents lose all their life. False when there is no win now. */
export function goForTheWin(game: WitherbloomGame): boolean {
  // the planner's look-ahead games skip it: the real game tries it first (the top score)
  const line = game.inRollout ? null : winningLine(game);
  if (line === null) return false;
  game.wonWithLoop = true;
  game.loopLine = line;
  game.loopWinPieceNames = [
    WARREN_SOULTRADER,
    drainOnBattlefield(game)!,
    ...(line === 'squirrels' ? [CHATTERFANG] : [WITHERBLOOM]),
  ];
  game.podPre = [
    game.life.slice(),
    game.opponentLibrarySizes.slice(),
    game.poison.slice(),
  ];
  game.sayHighlight(
    `the ${line} loop: ${WARREN_SOULTRADER} makes a Treasure for each sacrifice, ${drainOnBattlefield(game)} drains the table`,
  );
  game.withCardDealingDamage(WARREN_SOULTRADER, () => {
    for (let i = 0; i < game.life.length; i++)
      if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
  });
  return game.hasWon();
}
