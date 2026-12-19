/**
 * Checks of the cards that copy Etali (task 4 of step 13): Chandra, Flameshaper's +1 and +2, and Cursed Mirror.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Rng } from '../util/rng';
import { Deck } from '../run/runner';
import { Permanent } from '../game/game-types';

const ETALI = 'Etali, Primal Conqueror';
/** Put on top of the library: the nonland card Etali's enter trigger exiles and casts for free. */
const FREE_SPELL = 'Llanowar Elves';

function newGame(allDecks: Record<string, Deck>) {
  const deck = allDecks.goldfish;
  const game = new deck.Game(
    [],
    new Array(40).fill('Island'),
    new Rng(1),
    { ...deck.config },
    false,
  );
  game.library.unshift(C.get(FREE_SPELL));
  game.enterStep('main1');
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

const countOnBattlefield = (
  game: ReturnType<typeof newGame>,
  cardName: string,
) => game.battlefield.filter((permanent) => permanent.name === cardName).length;

export function runCopiesOfEtaliTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    putOnBattlefield(game, ETALI);
    const chandra = putOnBattlefield(game, 'Chandra, Flameshaper');
    chandra.loyalty = 6;
    game.useLoyaltyAbilities();
    check(
      'Chandra, Flameshaper +1 on Etali: the copy enters (the free spell is cast) and the legend rule puts it away',
      [
        chandra.loyalty,
        game.isOnBattlefield(FREE_SPELL),
        countOnBattlefield(game, ETALI),
      ],
      [7, true, 1],
    );
  }
  {
    const game = newGame(allDecks);
    const chandra = putOnBattlefield(game, 'Chandra, Flameshaper');
    chandra.loyalty = 6;
    game.useLoyaltyAbilities();
    check(
      'Chandra, Flameshaper +2 with no creature: {R}{R}{R}, three cards exiled, one of them playable this turn',
      [
        chandra.loyalty,
        game.pool.R,
        game.exile.length,
        game.playableExile.length,
      ],
      [8, 3, 3, 1],
    );
  }
  {
    const game = newGame(allDecks);
    putOnBattlefield(game, ETALI);
    game.enter(C.get('Cursed Mirror'));
    check(
      'Cursed Mirror on Etali: the copy enters (the free spell is cast), then goes to the graveyard',
      [
        game.isOnBattlefield(FREE_SPELL),
        countOnBattlefield(game, ETALI),
        game.isOnBattlefield('Cursed Mirror'),
        game.graveyard.some((card) => card.name === 'Cursed Mirror'),
      ],
      [true, 1, false, true],
    );
  }
  {
    const game = newGame(allDecks);
    const mirror = putOnBattlefield(game, 'Cursed Mirror');
    check(
      'Cursed Mirror with no creature: a rock for {R}',
      game.manaSourceKind(mirror),
      'R',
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
    `${isGood ? 'OK ' : 'BAD'} copies of Etali: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
