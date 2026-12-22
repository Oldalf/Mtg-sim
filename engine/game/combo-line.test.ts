/**
 * Checks of the shared combo line (combo-line.ts, ROADMAP step 14.3): the next piece a tutor should find, and how far
 * the board is set up. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { newGame, putOnBattlefield } from '../card-rules/merged-cards.test';
import {
  ComboLine,
  canStillAssembleLine,
  lineSetupValue,
  nextPieceToFind,
} from './combo-line';

const SOULTRADER = 'Warren Soultrader';
const CHATTERFANG = 'Chatterfang, Squirrel General';
const LILIANA = 'Liliana the Faultless';

const LINE: ComboLine = {
  name: 'test',
  pieces: [
    { name: SOULTRADER, valueOut: 80 },
    {
      name: 'a creature to sacrifice',
      isPiece: (card) => card.isCreature && card.name !== SOULTRADER,
      valueOut: 70,
    },
    { name: CHATTERFANG, valueOut: 5 },
    { name: LILIANA, valueOut: 0 },
  ],
};

export function runComboLineTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const library = [SOULTRADER, CHATTERFANG, LILIANA, 'Llanowar Elves'];

  {
    const game = newGame(allDecks, library);
    check(
      'Nothing out: Soultrader is the next piece, the setup is worth 0',
      [nextPieceToFind(game, LINE)?.name, lineSetupValue(game, LINE)],
      [SOULTRADER, 0],
    );
  }
  {
    const game = newGame(allDecks, library);
    game.hand.push(C.get(SOULTRADER));
    game.library = game.library.filter((card) => card.name !== SOULTRADER);
    check(
      'Soultrader in hand: the next piece is a creature to sacrifice',
      nextPieceToFind(game, LINE)?.name,
      'a creature to sacrifice',
    );
  }
  {
    const game = newGame(allDecks, library);
    game.library = game.library.filter((card) => card.name !== SOULTRADER);
    putOnBattlefield(game, SOULTRADER);
    check(
      'Soultrader out alone: 80 (the pieces after him count only once a creature to spare is out)',
      lineSetupValue(game, LINE),
      80,
    );
    putOnBattlefield(game, CHATTERFANG);
    check(
      'Chatterfang out too: he is also a creature to spare, 80 + 70 + 5',
      lineSetupValue(game, LINE),
      155,
    );
  }
  {
    const game = newGame(allDecks, library);
    game.library = game.library.filter((card) => card.name !== LILIANA);
    putOnBattlefield(game, SOULTRADER);
    check(
      'Liliana gone: the line can no longer happen, no piece to find, worth 0',
      [
        canStillAssembleLine(game, LINE),
        nextPieceToFind(game, LINE),
        lineSetupValue(game, LINE),
      ],
      [false, null, 0],
    );
  }

  const wrong = checks
    .map(([label, actual, expected]) => [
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
    `${isGood ? 'OK ' : 'BAD'} combo lines (step 14.3): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
