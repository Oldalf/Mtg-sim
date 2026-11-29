/** What gaining n more life this turn is worth (0 = nothing on the battlefield cares). */
import { FOOD, GOLLUM } from './cards';
import type { SamFrodoGame } from './game';
import { CardDef, Cost } from '../../engine/cards/cards';
import { Permanent } from '../../engine/game/game-types';
import { fetchLand } from '../../engine/game/land-search';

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

export function payAndActivate(
  game: SamFrodoGame,
  cost: Cost,
  effect: () => void,
): boolean {
  if (!game.pay(cost)) return false;
  effect();
  return true;
}

export function payTapAndActivate(
  game: SamFrodoGame,
  permanent: Permanent,
  cost: Cost,
  effect: () => void,
): boolean {
  if (!game.pay(cost)) return false;
  permanent.tapped = true;
  effect();
  return true;
}

/** An artifact to sacrifice for value: a Clue, a spare Food or Treasure. */
export function artifactToSacrifice(game: SamFrodoGame): Permanent | null {
  return (
    game
      .spareSacrifices()
      .find((permanent) => permanent.card.types.has('artifact')) ?? null
  );
}

export function castFarmerCotton(
  game: SamFrodoGame,
  card: CardDef,
  xValue: number,
): boolean {
  if (!game.pay(card.cost.withGeneric(xValue))) return false;
  game.takeCardIfThere(card, 'hand');
  game.spellsCast += 1;
  game.weCastSpell(card);
  game.say(`cast Farmer Cotton (X=${xValue})`);
  game.farmerCottonX = xValue;
  game.enter(card);
  game.farmerCottonX = 0;
  return true;
}

/** The first `count` Foods we can spare (fewer when there aren't that many). */
export function spareFoods(game: SamFrodoGame, count: number): Permanent[] {
  return game
    .spareSacrifices()
    .filter((permanent) => permanent.card === FOOD)
    .slice(0, count);
}

/** Peregrin Took: sacrifice three spare Foods to draw a card. */
export function sacrificeFoodsToDraw(
  game: SamFrodoGame,
  count: number,
): boolean {
  const permanents = spareFoods(game, count);
  if (permanents.length < count) return false;
  for (const food of permanents) game.sacrifice(food);
  game.draw(1);
  return true;
}

export function activateShireTerrace(
  game: SamFrodoGame,
  permanent: Permanent,
): boolean {
  if (!game.pay(new Cost(1))) return false;
  game.sacrifice(permanent);
  return fetchLand(game, 'basic', true) !== null;
}
