/**
 * Checks of Sevinne's Reclamation (engine/card-rules/graveyard-returns.ts), and of Faerie Mastermind's and Gleaming
 * Splendor's draw abilities (symmetric-draws.ts).
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { rulesOf } from './card-rules';
import { collectChecks } from '../testing/checks';
import { newGame, putOnBattlefield } from '../testing/test-games';

const RECLAMATION = "Sevinne's Reclamation";

export function runGraveyardReturnTests(
  allDecks: Record<string, Deck>,
): boolean {
  const { check, report } = collectChecks();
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

  return report("Sevinne's Reclamation, Faerie Mastermind, Gleaming Splendor");
}
