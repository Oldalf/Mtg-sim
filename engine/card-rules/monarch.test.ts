/**
 * Checks of the monarch (U1b step 5a, rule 724): Grave Venerations and Regal Behemoth make us the monarch, the
 * monarch draws as its end step begins, and in a pod combat damage to the monarch takes it and a monarch who leaves
 * passes it to the active player.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';
import { podSpec, seatPlayers } from '../pod/pod';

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
type TestGame = ReturnType<typeof newGame>;

function putOnBattlefield(game: TestGame, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

export function runMonarchTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    game.hand = [];
    game.graveyard = [C.get('Llanowar Elves')];
    game.enter(C.get('Grave Venerations'));
    check('Grave Venerations: we become the monarch', game.isMonarch, true);
    game.enterStep('end');
    game.endStep();
    check(
      'the monarch draws as the end step begins, and Grave Venerations returns a creature card',
      [game.hand.length, game.graveyard.length],
      [2, 0],
    );
    const lifeBefore = [game.myLife, ...game.life];
    game.dies(putOnBattlefield(game, 'Llanowar Elves'));
    check(
      'Grave Venerations: a creature of ours dies, each opponent loses 1 and we gain 1',
      [game.myLife, ...game.life],
      [lifeBefore[0] + 1, ...lifeBefore.slice(1).map((life) => life - 1)],
    );
  }
  {
    const game = newGame(allDecks);
    const forest = putOnBattlefield(game, 'Forest');
    game.tap(forest, 'G');
    const poolWithoutMonarch = game.pool.G;
    game.enter(C.get('Regal Behemoth'));
    const secondForest = putOnBattlefield(game, 'Forest');
    game.tap(secondForest, 'G');
    check(
      'Regal Behemoth: a land tapped for mana while we are the monarch adds one more',
      [poolWithoutMonarch, game.pool.G],
      [1, 3],
    );
  }
  {
    // a pod: Meren deals combat damage to Mike, the monarch, and becomes the monarch
    const MIKE = 0;
    const MEREN = 1;
    const spec = podSpec(allDecks, ['mike', 'meren', 'gale', 'aesi'], 17, {
      pod_answers: false,
    });
    const table = seatPlayers(allDecks, spec, 1, false);
    table.becomeMonarch(MIKE);
    table.startTurnLog(MEREN);
    table.refreshView(MEREN);
    const meren = table.games[MEREN];
    const witness = new Permanent(C.get('Eternal Witness'));
    witness.sick = false;
    meren.putOntoBattlefield(witness);
    meren.arenaCombat([witness]);
    check(
      'combat damage to the monarch takes it',
      table.games.map((game) => game.isMonarch),
      table.games.map((_, player) => player === MEREN),
    );
    // the monarch leaves the game on Mike's turn: Mike becomes the monarch (rule 724.4)
    table.startTurnLog(MIKE);
    table.eliminate(MEREN, 'test');
    check(
      'the monarch leaves: the active player becomes the monarch',
      table.games.map((game) => game.isMonarch),
      table.games.map((_, player) => player === MIKE),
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
    `${isGood ? 'OK ' : 'BAD'} the monarch: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
