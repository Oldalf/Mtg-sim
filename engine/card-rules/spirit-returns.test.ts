/**
 * Checks of Haru-Onna's and Kiri-Onna's "whenever you cast a Spirit or Arcane spell, you may return this creature to
 * its owner's hand" (U3, Aesi). The goldfish deck says no; these checks say yes by hand. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { newGame, putOnBattlefield } from './merged-cards.test';

const names = (cards: { name: string }[]) => cards.map((card) => card.name);
const battlefieldNames = (game: ReturnType<typeof newGame>) =>
  game.battlefield.map((permanent) => permanent.card.name);

export function runSpiritReturnTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  /** A game with these permanents out that answers "return it" with wantsToReturn. */
  function gameWith(permanentNames: string[], wantsToReturn: boolean) {
    const game = newGame(allDecks);
    for (const name of permanentNames) putOnBattlefield(game, name);
    game.wantsToReturnToHand = () => wantsToReturn;
    return game;
  }

  {
    const game = gameWith(['Haru-Onna'], true);
    game.weCastSpell(C.get('Kodama of the East Tree'));
    check(
      'a Spirit cast, the deck says yes: Haru-Onna goes to hand',
      [battlefieldNames(game), names(game.hand)],
      [[], ['Haru-Onna']],
    );
  }

  {
    const game = gameWith(['Haru-Onna'], true);
    game.weCastSpell(C.get('Llanowar Elves'));
    check(
      'a spell that is no Spirit: Haru-Onna stays',
      battlefieldNames(game),
      ['Haru-Onna'],
    );
  }

  {
    const game = gameWith(['Haru-Onna'], false);
    game.weCastSpell(C.get('Kodama of the East Tree'));
    check(
      'a Spirit cast, the deck says no: Haru-Onna stays',
      battlefieldNames(game),
      ['Haru-Onna'],
    );
  }

  {
    const game = gameWith(['Haru-Onna', 'Kiri-Onna'], true);
    game.weCastSpell(C.get('Kodama of the East Tree'));
    check(
      'Haru-Onna and Kiri-Onna out, a Spirit cast: both return',
      [battlefieldNames(game), names(game.hand)],
      [[], ['Haru-Onna', 'Kiri-Onna']],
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
    `${isGood ? 'OK ' : 'BAD'} Haru-Onna and Kiri-Onna return to hand: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
