/**
 * Checks of Codie's cards made engine rules in U3: Splendid Reclamation, Bala Ged Recovery's spell side and Field of
 * the Dead. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { newGame, putOnBattlefield } from './merged-cards.test';

export function runCodieCardTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    game.graveyard = [C.get('Forest'), C.get('Opt'), C.get('Polluted Delta')];
    game.resolve(C.get('Splendid Reclamation'));
    check(
      'Splendid Reclamation: every land card in the graveyard returns tapped',
      [
        game.battlefield.map((land) => [land.card.name, land.tapped]),
        game.graveyard.map((card) => card.name),
      ],
      [
        [
          ['Forest', true],
          ['Polluted Delta', true],
        ],
        ['Opt'],
      ],
    );
  }

  {
    const game = newGame(allDecks);
    game.graveyard = [C.get('Forest'), C.get('Demonic Tutor')];
    const recovery = C.get('Bala Ged Recovery');
    game.resolve(recovery);
    check(
      'Bala Ged Recovery (cast as a spell): a card from the graveyard to hand',
      [recovery.name, game.hand.length, game.graveyard.length],
      ['Bala Ged Recovery', 1, 1],
    );
  }

  {
    const game = newGame(allDecks);
    const zombies = () =>
      game.battlefield.filter((permanent) => permanent.card.name === 'Zombie')
        .length;
    const enter = (landName: string) =>
      game.onLandEnter(putOnBattlefield(game, landName), false);
    enter('Field of the Dead');
    for (const landName of [
      'Island',
      'Swamp',
      'Forest',
      'Plains',
      'Command Tower',
      'Island',
    ])
      enter(landName);
    const withSixNames = zombies();
    enter('Mountain');
    enter('Mountain');
    check(
      'Field of the Dead: no Zombie with six land names; one for each land entering with seven',
      [withSixNames, zombies()],
      [0, 2],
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
    `${isGood ? 'OK ' : 'BAD'} Codie's cards (U3): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
