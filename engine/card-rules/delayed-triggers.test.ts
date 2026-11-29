/**
 * Checks of the delayed triggers (U1b step 5a, rule 603.7): Avacyn, Angel of Horror returns our nontoken creature
 * cards at the beginning of the next end step, ours or a goldfish opponent's; one that dies during the end step waits
 * for the next one.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';
import { playGoldfishOpponentsTurns } from '../game/turn';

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

const AVACYN = 'Avacyn, Angel of Horror';
const ELVES = 'Llanowar Elves';

export function runDelayedTriggerTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const graveyardNames = (game: TestGame) =>
    game.graveyard.map((card) => card.name);

  {
    const game = newGame(allDecks);
    putOnBattlefield(game, AVACYN);
    game.dies(putOnBattlefield(game, ELVES));
    check(
      'Avacyn: the creature card stays in the graveyard until the end step',
      graveyardNames(game),
      [ELVES],
    );
    game.enterStep('end');
    check(
      'Avacyn: it returns as our end step begins',
      [game.isOnBattlefield(ELVES), game.graveyard.length],
      [true, 0],
    );
    game.dies(game.findPermanent(ELVES)!);
    game.endStep();
    check(
      'Avacyn: a creature that dies during the end step waits for the next one',
      graveyardNames(game),
      [ELVES],
    );
    playGoldfishOpponentsTurns(game);
    check(
      "Avacyn: it returns at the next end step, an opponent's",
      game.isOnBattlefield(ELVES),
      true,
    );
  }
  {
    const game = newGame(allDecks);
    game.dies(putOnBattlefield(game, AVACYN));
    game.enterStep('end');
    check('Avacyn returns herself', game.isOnBattlefield(AVACYN), true);
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, AVACYN);
    const token = putOnBattlefield(game, ELVES);
    token.token = true;
    game.dies(token);
    game.enterStep('end');
    check(
      'Avacyn: a token does not return',
      game.isOnBattlefield(ELVES),
      false,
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
    `${isGood ? 'OK ' : 'BAD'} delayed triggers: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
