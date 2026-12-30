/** Where Witherbloom's loop pieces are, and the shape of a win (loops.ts, spell-lines.ts). */
import type { WitherbloomGame } from './game';

/** The lines: see loops.ts and spell-lines.ts. */
export type LoopLine =
  | 'squirrels'
  | 'dance'
  | 'swarm'
  | 'saprolings'
  | 'razaketh'
  | 'broodlord'
  | 'entomb'
  | 'dirge'
  | 'tutor';

/** A win we can play now: the line, the drain, what is cast or searched for during it and the life it costs. */
export interface WinPlan {
  line: LoopLine;
  drain: string;
  /** The cards cast during the win (a drain or Soultrader from hand or found): a counterspell meets them. */
  castDuringWin: string[];
  lifeCost: number;
}

export function isOut(game: WitherbloomGame, name: string): boolean {
  return game.isOnBattlefield(name);
}

export function isInHand(game: WitherbloomGame, name: string): boolean {
  return game.hand.some((card) => card.name === name);
}

/** In hand, or exiled for us to play (Hoarding Broodlord's find). */
export function isFound(game: WitherbloomGame, name: string): boolean {
  return (
    isInHand(game, name) ||
    game.playableExile.some((entry) => entry.card.name === name)
  );
}

export function isInLibrary(game: WitherbloomGame, name: string): boolean {
  return game.library.some((card) => card.name === name);
}

/** Out, in hand, exiled for us to play, or still in the library (a search during the loop may find it). */
export function isStillReachable(game: WitherbloomGame, name: string): boolean {
  return isOut(game, name) || isFound(game, name) || isInLibrary(game, name);
}

/** Marionette Apprentice's drain for each life paid (the creature, then the Treasure). */
const MARIONETTE_DRAINS_PER_LIFE = 2;

/** Does Marionette Apprentice drain the biggest opponent before we pay our last life (at 0 we lose first)? */
export function doesMarionetteWin(
  game: WitherbloomGame,
  life: number,
): boolean {
  return (life - 1) * MARIONETTE_DRAINS_PER_LIFE >= biggestOpponentLife(game);
}

export function biggestOpponentLife(game: WitherbloomGame): number {
  let biggest = 0;
  for (let i = 0; i < game.life.length; i++)
    if (game.isOpponentAlive(i)) biggest = Math.max(biggest, game.life[i]);
  return biggest;
}
