/**
 * Checks of Codie's cards made engine rules in U3: Splendid Reclamation, Bala Ged Recovery's spell side and Field of
 * the Dead. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { collectChecks } from '../testing/checks';
import { newGame, putOnBattlefield } from '../testing/test-games';

export function runCodieCardTests(allDecks: Record<string, Deck>): boolean {
  const { check, report } = collectChecks();

  {
    const game = newGame(allDecks);
    game.graveyard = [C.get('Forest'), C.get('Opt'), C.get('Polluted Delta')];
    game.resolve(C.get('Splendid Reclamation'));
    check(
      'Splendid Reclamation: every land card in the graveyard returns tapped',
      [
        game.battlefield.map((land) => [land.card.name, land.tapped]),
        game.graveyard.map((card) => card.name),
      ],
      [
        [
          ['Forest', true],
          ['Polluted Delta', true],
        ],
        ['Opt'],
      ],
    );
  }

  {
    const game = newGame(allDecks);
    game.graveyard = [C.get('Forest'), C.get('Demonic Tutor')];
    const recovery = C.get('Bala Ged Recovery');
    game.resolve(recovery);
    check(
      'Bala Ged Recovery (cast as a spell): a card from the graveyard to hand',
      [recovery.name, game.hand.length, game.graveyard.length],
      ['Bala Ged Recovery', 1, 1],
    );
  }

  {
    const game = newGame(allDecks);
    const zombies = () =>
      game.battlefield.filter((permanent) => permanent.card.name === 'Zombie')
        .length;
    const enter = (landName: string) =>
      game.onLandEnter(putOnBattlefield(game, landName), false);
    enter('Field of the Dead');
    for (const landName of [
      'Island',
      'Swamp',
      'Forest',
      'Plains',
      'Command Tower',
      'Island',
    ])
      enter(landName);
    const withSixNames = zombies();
    enter('Mountain');
    enter('Mountain');
    check(
      'Field of the Dead: no Zombie with six land names; one for each land entering with seven',
      [withSixNames, zombies()],
      [0, 2],
    );
  }

  return report("Codie's cards (U3)");
}
