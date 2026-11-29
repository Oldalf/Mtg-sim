/** What gaining n more life this turn is worth (0 = nothing on the battlefield cares). */
import { FOOD, GOLLUM } from './cards';
import type { SamFrodoGame } from './game';
import { Permanent } from '../../engine/game/game-types';

export function valueOfGainingLife(game: SamFrodoGame, amount: number): number {
  let value = 0;
  const after = game.lifeGainedThisTurn + amount;
  for (const permanent of game.battlefield) {
    const name = permanent.card.name;
    if (name === 'Sanguine Bond') value += 10 * amount;
    else if (name === GOLLUM)
      value +=
        10 *
        amount *
        game.gollumHit.filter((hit, i) => hit && game.isOpponentAlive(i))
          .length;
    else if (
      (name === 'The Gaffer' || name === 'Gwaihir, Greatest of the Eagles') &&
      game.lifeGainedThisTurn < 3 &&
      after >= 3
    )
      value += 25;
    else if (
      name === 'Tippy-Toe, Terrific Partner' &&
      game.lifeGainedThisTurn === 0
    )
      value += 20;
    else if (name === 'Cat Collector' && game.lifeGainedThisTurn === 0)
      value += 12;
    else if (name === 'Dawn of Hope' || name === 'Well of Lost Dreams')
      value += 10;
  }
  return value;
}

/** An artifact to sacrifice for value: a Clue, a spare Food or Treasure. */
export function artifactToSacrifice(game: SamFrodoGame): Permanent | null {
  return (
    game
      .spareSacrifices()
      .find((permanent) => permanent.card.types.has('artifact')) ?? null
  );
}

/** The first `count` Foods we can spare (fewer when there aren't that many). */
export function spareFoods(game: SamFrodoGame, count: number): Permanent[] {
  return game
    .spareSacrifices()
    .filter((permanent) => permanent.card === FOOD)
    .slice(0, count);
}
