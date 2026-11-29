/**
 * Speed (rule 702.179): a "Start your engines!" permanent gives us speed 1 when it enters, if we have none. It rises
 * once on each of our turns when an opponent loses life, up to max speed, 4. The cards' "Max speed" abilities read
 * GameCore.hasMaxSpeed.
 */
import type { CardDef } from '../cards/cards';
import type { GameCore } from './game-core';

export const MAX_SPEED = 4;

/** Does the card's text say "Start your engines!"? */
export function startsYourEngines(card: CardDef): boolean {
  return card.oracle.startsWith('Start your engines!');
}

/** A "Start your engines!" permanent entered: speed starts at 1 if we have none. */
export function startYourEngines(game: GameCore): void {
  if (game.speed === 0) game.speed = 1;
}

/** An opponent lost life: our speed rises, once in each of our turns. */
export function raiseSpeedAsOpponentLosesLife(game: GameCore): void {
  if (game.speed === 0 || game.speed >= MAX_SPEED) return;
  if (game.hasSpeedRisenThisTurn || !game.isOurTurn()) return;
  game.hasSpeedRisenThisTurn = true;
  game.speed += 1;
}
