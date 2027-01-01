/**
 * Checks of Isochron Scepter (imprint, the copy cast for free, storm) and Dramatic Reversal.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { rulesOf } from './card-rules';
import {
  COPY_EXILED_CARD,
  DRAMATIC_REVERSAL,
  ISOCHRON_SCEPTER,
} from './isochron-scepter';
import { collectChecks } from '../testing/checks';
import { newGame, putOnBattlefield } from '../testing/test-games';

export function runIsochronScepterTests(
  allDecks: Record<string, Deck>,
): boolean {
  const { check, report } = collectChecks();

  {
    const game = newGame(allDecks);
    game.startTurn();
    const island = putOnBattlefield(game, 'Island');
    const ring = putOnBattlefield(game, 'Sol Ring');
    game.hand = [C.get(DRAMATIC_REVERSAL), C.get('Counterspell')];
    game.cardToExileWithIsochronScepter = (options) =>
      options.find((card) => card.name === DRAMATIC_REVERSAL) ?? null;
    const scepter = game.enter(C.get(ISOCHRON_SCEPTER), 'hand')!;
    check(
      'Isochron Scepter exiles the instant the deck picks',
      [
        scepter.cardsExiledWithIt?.map((card) => card.name),
        game.hand.map((card) => card.name),
        game.exile.map((card) => card.name),
      ],
      [[DRAMATIC_REVERSAL], ['Counterspell'], [DRAMATIC_REVERSAL]],
    );
    island.tapped = true;
    const spellsBefore = game.spellsCast;
    let activations = 0;
    while (activations < 5 && game.activateAbility(scepter, COPY_EXILED_CARD))
      activations += 1;
    check(
      'Sol Ring pays for the Scepter again and again: Dramatic Reversal untaps both, each copy is a spell cast, the land stays tapped',
      [
        activations,
        game.spellsCast - spellsBefore,
        ring.tapped,
        scepter.tapped,
        island.tapped,
      ],
      [5, 5, false, false, true],
    );
  }
  {
    const game = newGame(allDecks);
    game.startTurn();
    putOnBattlefield(game, 'Sol Ring');
    const scepter = game.enter(C.get(ISOCHRON_SCEPTER), 'hand')!;
    check(
      'Isochron Scepter with nothing exiled has nothing to copy',
      game.activateAbility(scepter, COPY_EXILED_CARD),
      false,
    );
  }
  {
    const game = newGame(allDecks);
    game.startTurn();
    const rocks = ['Mana Vault', 'Sol Ring', 'Llanowar Elves'].map((name) =>
      putOnBattlefield(game, name),
    );
    const land = putOnBattlefield(game, 'Island');
    for (const permanent of [...rocks, land]) permanent.tapped = true;
    const reversal = C.get(DRAMATIC_REVERSAL);
    rulesOf(reversal)!.resolve!(game, reversal, {
      fromGraveyard: false,
      mode: null,
    });
    check(
      'Dramatic Reversal untaps every nonland permanent (Mana Vault too)',
      [rocks.map((rock) => rock.tapped), land.tapped],
      [[false, false, false], true],
    );
  }

  return report('Isochron Scepter and Dramatic Reversal');
}
