/**
 * Checks of the alternative costs (task 4 of step 13, Etali): World War Hulk's free red or green creature spell and
 * Hunting Velociraptor's prowl for Dinosaur spells.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';

const ETALI = 'Etali, Primal Conqueror';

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

function putOnBattlefield(
  game: ReturnType<typeof newGame>,
  cardName: string,
): Permanent {
  const permanent = new Permanent(C.get(cardName));
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

export function runAlternativeCostTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const etali = C.get(ETALI);

  {
    const game = newGame(allDecks);
    game.enter(C.get('World War Hulk'));
    game.commandCasts.push(ETALI);
    const freeEtali = game.effectiveCost(etali).manaValue;
    const withTax = game.commanderCost(etali, game.effectiveCost(etali));
    const blueCreature = game.effectiveCost(C.get("Thassa's Oracle"));
    game.weCastSpellSpending(C.get('Ragavan, Nimble Pilferer'), 0);
    check(
      'World War Hulk: the next red or green creature spell is free (the commander tax still paid); a blue one is not; casting one ends it',
      [
        freeEtali,
        withTax.manaValue,
        blueCreature.manaValue,
        game.effectiveCost(etali).manaValue,
      ],
      [0, 2, 2, 7],
    );
  }

  {
    const game = newGame(allDecks);
    const velociraptor = putOnBattlefield(game, 'Hunting Velociraptor');
    const before = game.effectiveCost(etali).manaValue;
    game.onCombatDamage([velociraptor], 3);
    const prowl = game.effectiveCost(etali);
    check(
      'Hunting Velociraptor: after a Dinosaur connects, a Dinosaur spell costs {2}{R} (prowl); not a creature of another type',
      [
        before,
        prowl.manaValue,
        prowl.red,
        game.effectiveCost(C.get('Ragavan, Nimble Pilferer')).manaValue,
      ],
      [7, 3, 1, 1],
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
    `${isGood ? 'OK ' : 'BAD'} alternative costs: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
