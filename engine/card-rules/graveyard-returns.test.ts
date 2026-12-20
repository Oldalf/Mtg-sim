/**
 * Checks of Sevinne's Reclamation (engine/card-rules/graveyard-returns.ts), and of Faerie Mastermind's and Gleaming
 * Splendor's draw abilities (symmetric-draws.ts).
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { rulesOf } from './card-rules';
import { newGame, putOnBattlefield } from './merged-cards.test';

const RECLAMATION = "Sevinne's Reclamation";

export function runGraveyardReturnTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const resolveReclamation = (
    game: ReturnType<typeof newGame>,
    fromGraveyard: boolean,
  ) =>
    rulesOf(C.get(RECLAMATION))!.resolve!(game, C.get(RECLAMATION), {
      fromGraveyard,
      mode: null,
    });

  {
    const game = newGame(allDecks);
    for (const name of [
      'Sol Ring',
      'Llanowar Elves',
      'Gray Merchant of Asphodel',
      'Brainstorm',
    ])
      game.putCard(C.get(name), 'graveyard');
    resolveReclamation(game, false);
    check(
      "Sevinne's Reclamation: returns one permanent card worth 3 or less (not a 6-drop, not a spell)",
      [
        game.isOnBattlefield('Sol Ring') ||
          game.isOnBattlefield('Llanowar Elves'),
        game.isOnBattlefield('Gray Merchant of Asphodel'),
        game.isOnBattlefield('Brainstorm'),
        game.graveyard.length,
      ],
      [true, false, false, 3],
    );
    resolveReclamation(game, true);
    check(
      "Sevinne's Reclamation: cast from the graveyard it is copied, so a second card returns",
      [
        game.isOnBattlefield('Sol Ring') &&
          game.isOnBattlefield('Llanowar Elves'),
        game.graveyard.length,
      ],
      [true, 2],
    );
  }
  {
    const game = newGame(allDecks);
    const mastermind = putOnBattlefield(game, 'Faerie Mastermind');
    game.pool.U = 4;
    const handBefore = game.hand.length;
    const isActivated = game.activateAbility(mastermind, 'each player draws');
    check(
      'Faerie Mastermind: {3}{U} draws us a card',
      [isActivated, game.hand.length - handBefore],
      [true, 1],
    );
  }
  {
    const game = newGame(allDecks);
    const splendor = putOnBattlefield(game, 'Gleaming Splendor');
    game.pool.W = 3;
    const handBefore = game.hand.length;
    const isActivated = game.activateAbility(splendor, 'two players draw');
    check(
      'Gleaming Splendor: {2}{W} draws us a card',
      [isActivated, game.hand.length - handBefore],
      [true, 1],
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
    `${isGood ? 'OK ' : 'BAD'} Sevinne's Reclamation, Faerie Mastermind, Gleaming Splendor: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
