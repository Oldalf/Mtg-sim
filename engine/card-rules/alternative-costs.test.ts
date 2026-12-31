/**
 * Checks of the alternative costs (task 4 of step 13, Etali): World War Hulk's free red or green creature spell and
 * Hunting Velociraptor's prowl for Dinosaur spells.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { collectChecks } from '../testing/checks';
import { newGame, putOnBattlefield } from '../testing/test-games';

const ETALI = 'Etali, Primal Conqueror';

export function runAlternativeCostTests(
  allDecks: Record<string, Deck>,
): boolean {
  const { check, report } = collectChecks();
  const etali = C.get(ETALI);

  {
    const game = newGame(allDecks);
    game.enter(C.get('World War Hulk'));
    game.commandCasts.push(ETALI);
    const freeEtali = game.effectiveCost(etali).manaValue;
    const withTax = game.commanderCost(etali, game.effectiveCost(etali));
    const blueCreature = game.effectiveCost(C.get("Thassa's Oracle"));
    game.weCastSpellSpending(C.get('Ragavan, Nimble Pilferer'), 0);
    check(
      'World War Hulk: the next red or green creature spell is free (the commander tax still paid); a blue one is not; casting one ends it',
      [
        freeEtali,
        withTax.manaValue,
        blueCreature.manaValue,
        game.effectiveCost(etali).manaValue,
      ],
      [0, 2, 2, 7],
    );
  }

  {
    const game = newGame(allDecks);
    const velociraptor = putOnBattlefield(game, 'Hunting Velociraptor');
    const before = game.effectiveCost(etali).manaValue;
    game.onCombatDamage([velociraptor], 3);
    const prowl = game.effectiveCost(etali);
    check(
      'Hunting Velociraptor: after a Dinosaur connects, a Dinosaur spell costs {2}{R} (prowl); not a creature of another type',
      [
        before,
        prowl.manaValue,
        prowl.red,
        game.effectiveCost(C.get('Ragavan, Nimble Pilferer')).manaValue,
      ],
      [7, 3, 1, 1],
    );
  }

  return report('alternative costs');
}
