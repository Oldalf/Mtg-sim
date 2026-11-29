/**
 * Checks of activated and loyalty abilities (U1b step 5a, rules 602 and 606; engine/game/activated-abilities.ts):
 * a planeswalker enters with its loyalty, uses one loyalty ability a turn, can't pay more loyalty than it has, and
 * goes to the graveyard at 0.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';

const DELLIAN_FEL = 'Professor Dellian Fel';

function newGame(allDecks: Record<string, Deck>) {
  const deck = allDecks.goldfish;
  const game = new deck.Game(
    [],
    new Array(40).fill('Island'),
    new Rng(1),
    { ...deck.config },
    false,
  );
  game.mayHaveStaticEffects = true;
  return game;
}

function putPlaneswalkerOnBattlefield(
  game: ReturnType<typeof newGame>,
): Permanent {
  const permanent = new Permanent(C.get(DELLIAN_FEL));
  game.putOntoBattlefield(permanent);
  return permanent;
}

export function runPlaneswalkerTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    const dellianFel = putPlaneswalkerOnBattlefield(game);
    check('a planeswalker enters with its loyalty', dellianFel.loyalty, 5);
    const lifeBefore = game.myLife;
    check(
      'a loyalty ability is activated',
      game.activateAbility(dellianFel, '+2'),
      true,
    );
    check(
      'it adds its loyalty and resolves',
      [dellianFel.loyalty, game.myLife - lifeBefore],
      [7, 3],
    );
    check(
      'one loyalty ability a turn',
      game.activateAbility(dellianFel, '0'),
      false,
    );
    game.beginNewTurn();
    check(
      'the next turn it may use one again',
      game.activateAbility(dellianFel, '0'),
      true,
    );
  }
  {
    const game = newGame(allDecks);
    const dellianFel = putPlaneswalkerOnBattlefield(game);
    dellianFel.loyalty = 2;
    check(
      "it can't pay more loyalty than it has",
      game.activateAbility(dellianFel, '-3'),
      false,
    );
    dellianFel.loyalty = 3;
    game.activateAbility(dellianFel, '-3');
    check(
      'at 0 loyalty it goes to the graveyard',
      [
        game.isOnBattlefield(DELLIAN_FEL),
        game.graveyard.map((card) => card.name),
      ],
      [false, [DELLIAN_FEL]],
    );
  }

  const wrong = checks
    .map(([label, actual, expected]): [string, string, string] => [
      label,
      JSON.stringify(actual),
      JSON.stringify(expected),
    ])
    .filter(([, actual, expected]) => actual !== expected)
    .map(
      ([label, actual, expected]) =>
        `${label}: ${actual}, expected ${expected}`,
    );
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} planeswalkers: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
