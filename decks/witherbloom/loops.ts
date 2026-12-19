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
import * as C from '../../engine/cards/cards';
import { Cost } from '../../engine/cards/cards';
import { buybackCostOf } from '../../engine/game/casting';

export type LoopLine = 'squirrels' | 'dance' | 'swarm' | 'razaketh';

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

/** A win we can play now: the line, the drain, what is cast or searched for during it and the life it costs. */
export interface WinPlan {
  line: LoopLine;
  drain: string;
  /** The cards cast during the win (a drain or Soultrader from hand or found): a counterspell meets them. */
  castDuringWin: string[];
  lifeCost: number;
}

/** Soultrader asks 1 life for each Treasure; Razaketh 2 life for each search. */
const LIFE_A_TREASURE_COSTS = 1;
const LIFE_A_RAZAKETH_SEARCH_COSTS = 2;

function isInLibrary(game: WitherbloomGame, name: string): boolean {
  return game.library.some((card) => card.name === name);
}

/** With Soultrader out, a loop that makes a Treasure for each life and needs no mana itself: Chatterfang's Squirrels,
 *  or Witherbloom's Sprout Swarm (once four creatures make a round cost {G}, the new Saproling convokes it). */
function treasureEngine(game: WitherbloomGame): 'squirrels' | 'swarm' | null {
  if (isOut(game, CHATTERFANG)) return 'squirrels';
  if (
    isOut(game, WITHERBLOOM) &&
    isInHand(game, SPROUT_SWARM) &&
    isRoundSelfPaying(game, SPROUT_SWARM)
  )
    return 'swarm';
  return null;
}

/** A drain not on the battlefield yet, cast with the engine's Treasures: from hand, or found by Razaketh (its fodder
 *  is the engine's tokens). Sephiroth first; Marionette Apprentice needs our life at half the biggest opponent's. */
function drainToCast(
  game: WitherbloomGame,
  lifeSpentBefore: number,
  mayUseRazaketh: boolean,
): { drain: string; lifeCost: number; usesRazaketh: boolean } | null {
  for (const drain of [SEPHIROTH, MARIONETTE_APPRENTICE]) {
    const castCost = C.get(drain).manaValue * LIFE_A_TREASURE_COSTS;
    let lifeCost = lifeSpentBefore + castCost;
    const usesRazaketh = !isInHand(game, drain);
    if (usesRazaketh) {
      if (!mayUseRazaketh || !isInLibrary(game, drain)) continue;
      lifeCost += LIFE_A_RAZAKETH_SEARCH_COSTS;
    }
    const lifeLeft = game.myLife - lifeCost;
    if (lifeLeft < 1) continue;
    if (
      drain === MARIONETTE_APPRENTICE &&
      lifeLeft * MARIONETTE_DRAINS_PER_LIFE < biggestOpponentLife(game)
    )
      continue;
    return { drain, lifeCost, usesRazaketh };
  }
  return null;
}

/** The line with every piece out: Soultrader, a drain that works, and Chatterfang, or Witherbloom with a round of
 *  Corpse Dance or Sprout Swarm that pays for itself. */
function lineWithPiecesOut(game: WitherbloomGame): LoopLine | null {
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

/** Razaketh with Witherbloom's endless Saprolings and no Soultrader: find Soultrader (or cast it from hand) with the
 *  mana we have, then the drain with its Treasures. */
function razakethFindsSoultrader(game: WitherbloomGame): WinPlan | null {
  if (
    !isOut(game, RAZAKETH) ||
    !isOut(game, WITHERBLOOM) ||
    !isInHand(game, SPROUT_SWARM) ||
    !isRoundSelfPaying(game, SPROUT_SWARM)
  )
    return null;
  const soultraderInHand = isInHand(game, WARREN_SOULTRADER);
  if (!soultraderInHand && !isInLibrary(game, WARREN_SOULTRADER)) return null;
  if (!game.canPay(C.get(WARREN_SOULTRADER).cost, true)) return null;
  const soultraderLife = soultraderInHand ? 0 : LIFE_A_RAZAKETH_SEARCH_COSTS;
  const found = drainToCast(game, soultraderLife, true);
  if (!found) return null;
  return {
    line: 'razaketh',
    drain: found.drain,
    castDuringWin: [WARREN_SOULTRADER, found.drain],
    lifeCost: found.lifeCost,
  };
}

/** The win we can play now, or null. */
export function winPlan(game: WitherbloomGame): WinPlan | null {
  if (!isOut(game, WARREN_SOULTRADER)) return razakethFindsSoultrader(game);
  const drainOut = drainOnBattlefield(game);
  if (drainOut) {
    const line = lineWithPiecesOut(game);
    return line
      ? { line, drain: drainOut, castDuringWin: [], lifeCost: 0 }
      : null;
  }
  const engine = treasureEngine(game);
  if (!engine) return null;
  const found = drainToCast(game, 0, isOut(game, RAZAKETH));
  if (!found) return null;
  return {
    line: found.usesRazaketh ? 'razaketh' : engine,
    drain: found.drain,
    castDuringWin: [found.drain],
    lifeCost: found.lifeCost,
  };
}

/** The line that wins now, or null. */
export function winningLine(game: WitherbloomGame): LoopLine | null {
  return winPlan(game)?.line ?? null;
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
  // the line with the fewest cards still to find (a card in hand is not out yet, but is found); a line with every card
  // found that does not win now (no creature in the graveyard, a round too dear) needs another line's piece
  let best: string[] = [];
  for (const line of lines) {
    const stillMissing = missing(line);
    if (
      stillMissing.length &&
      (!best.length || stillMissing.length < best.length)
    )
      best = stillMissing;
  }
  return best;
}

/** Plays the win: the opponents lose all their life. False when there is no win now. */
export function goForTheWin(game: WitherbloomGame): boolean {
  // the planner's look-ahead games skip it: the real game tries it first (the top score)
  const plan = game.inRollout ? null : winPlan(game);
  if (plan === null) return false;
  game.wonWithLoop = true;
  game.loopLine = plan.line;
  game.loopWinPieceNames = [
    WARREN_SOULTRADER,
    plan.drain,
    ...(isOut(game, CHATTERFANG) ? [CHATTERFANG] : [WITHERBLOOM]),
    ...(plan.line === 'razaketh' ? [RAZAKETH] : []),
  ];
  game.loopSpellsCastDuringWin = plan.castDuringWin;
  game.podPre = [
    game.life.slice(),
    game.opponentLibrarySizes.slice(),
    game.poison.slice(),
  ];
  game.sayHighlight(
    `the ${plan.line} loop: ${WARREN_SOULTRADER} makes a Treasure for each sacrifice, ${plan.drain} drains the table` +
      (plan.castDuringWin.length
        ? ` (cast during it: ${plan.castDuringWin.join(', ')})`
        : ''),
  );
  game.loseLife(plan.lifeCost);
  game.withCardDealingDamage(WARREN_SOULTRADER, () => {
    for (let i = 0; i < game.life.length; i++)
      if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
  });
  return game.hasWon();
}
