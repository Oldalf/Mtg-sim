/**
 * Checks of Haru-Onna's and Kiri-Onna's "whenever you cast a Spirit or Arcane spell, you may return this creature to
 * its owner's hand" (U3, Aesi). The goldfish deck says no; these checks say yes by hand. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { collectChecks } from '../testing/checks';
import { newGame, putOnBattlefield } from '../testing/test-games';

const names = (cards: { name: string }[]) => cards.map((card) => card.name);
const battlefieldNames = (game: ReturnType<typeof newGame>) =>
  game.battlefield.map((permanent) => permanent.card.name);

export function runSpiritReturnTests(allDecks: Record<string, Deck>): boolean {
  const { check, report } = collectChecks();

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

  return report('Haru-Onna and Kiri-Onna return to hand');
}
