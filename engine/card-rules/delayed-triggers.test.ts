/**
 * Checks of the delayed triggers (U1b step 5a, rule 603.7): Avacyn, Angel of Horror returns our nontoken creature
 * cards at the beginning of the next end step, ours or a goldfish opponent's; one that dies during the end step waits
 * for the next one.
 * Run: npm run pod -- --test
 */
import { Deck } from '../run/runner';
import { playGoldfishOpponentsTurns } from '../game/turn';
import { collectChecks } from '../testing/checks';
import { TestGame, newGame, putOnBattlefield } from '../testing/test-games';

const AVACYN = 'Avacyn, Angel of Horror';
const ELVES = 'Llanowar Elves';

export function runDelayedTriggerTests(
  allDecks: Record<string, Deck>,
): boolean {
  const { check, report } = collectChecks();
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

  return report('delayed triggers');
}
