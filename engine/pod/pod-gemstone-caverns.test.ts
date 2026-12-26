/** Checks of Gemstone Caverns' opening-hand ability. Run: npm run pod -- --test */
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { putOpeningHandGemstoneCavernsOntoBattlefield } from '../game/land-play';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';

export function runGemstoneCavernsTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  const spec = podSpec(allDecks, ['dnd', 'gale', 'meren', 'aesi'], 17, {});
  const table = seatPlayers(allDecks, spec, 1, false);
  check(
    'only the first player in turn order starts the game',
    table.games.flatMap((game, player) =>
      game.isStartingPlayer ? [player] : [],
    ),
    [table.turnOrder[0]],
  );

  const gale = table.games[1];
  const openWith = (game: Game<unknown>, hand: string[], starts: boolean) => {
    game.battlefield = [];
    game.exile = [];
    game.hand = hand.map((name) => C.get(name));
    game.isStartingPlayer = starts;
    putOpeningHandGemstoneCavernsOntoBattlefield(game);
    return [
      game.battlefield.map((permanent) => game.manaSourceKind(permanent)),
      game.hand.length,
      game.exile.length,
    ];
  };
  const hand = ['Gemstone Caverns', 'Island', 'Ponder'];
  check(
    'not the starting player: on the battlefield for any colour, a card exiled',
    openWith(gale, hand, false),
    [['A'], 1, 1],
  );
  check('the starting player keeps it in hand', openWith(gale, hand, true), [
    [],
    3,
    0,
  ]);

  let areAllGood = true;
  for (const [label, actual, expected] of checks) {
    const isGood = JSON.stringify(actual) === JSON.stringify(expected);
    if (!isGood) areAllGood = false;
    console.log(
      `${isGood ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
    );
  }
  return areAllGood;
}
