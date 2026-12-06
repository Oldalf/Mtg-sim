/**
 * Checks of the untaps, haste and Mount Doom added for Sisay (cEDH, step 13 C2d): engine/card-rules/untappers.ts.
 * Run: npm run pod -- --test
 */
import { Deck } from '../run/runner';
import { newGame, putOnBattlefield, TestGame } from './merged-cards.test';

const KINNAN = 'Kinnan, Bonder Prodigy';
const SELVALA = 'Selvala, Heart of the Wilds';
const IORETH = 'Ioreth of the Healing House';

export function runUntapperTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const fiveColourGame = (): TestGame => {
    const game = newGame(allDecks);
    game.colors = ['W', 'U', 'B', 'R', 'G'];
    return game;
  };
  const tapped = (game: TestGame, name: string) => {
    const permanent = putOnBattlefield(game, name);
    permanent.tapped = true;
    return permanent;
  };

  {
    const game = fiveColourGame();
    const ioreth = putOnBattlefield(game, IORETH);
    const solRing = tapped(game, 'Sol Ring');
    const isActivated = game.activateAbility(ioreth, 'untap one', [solRing]);
    check(
      'Ioreth: {T}: untap another permanent',
      [isActivated, solRing.tapped, ioreth.tapped],
      [true, false, true],
    );
  }

  {
    const game = fiveColourGame();
    const ioreth = putOnBattlefield(game, IORETH);
    const kinnan = tapped(game, KINNAN);
    const birds = tapped(game, 'Birds of Paradise');
    game.activateAbility(ioreth, 'untap two legends', [kinnan, birds]);
    check(
      'Ioreth: {T}: untap two other legendary creatures (Kinnan, not Birds of Paradise)',
      [kinnan.tapped, birds.tapped],
      [false, true],
    );
  }

  {
    const game = fiveColourGame();
    const ioreth = putOnBattlefield(game, IORETH);
    ioreth.sick = true;
    const birds = putOnBattlefield(game, 'Birds of Paradise');
    birds.sick = true;
    const solRing = tapped(game, 'Sol Ring');
    const whileSick = [
      game.activateAbility(ioreth, 'untap one', [solRing]),
      game.manaSourceKind(birds) !== null,
    ];
    putOnBattlefield(game, 'Tyvar, Jubilant Brawler');
    check(
      'Tyvar: our creatures activate abilities (mana too) as though they had haste, without having haste',
      [
        whileSick,
        game.activateAbility(ioreth, 'untap one', [solRing]),
        game.manaSourceKind(birds) !== null,
        game.ourCreaturesHave('haste'),
      ],
      [[false, false], true, true, false],
    );
  }

  {
    const game = fiveColourGame();
    const birds = putOnBattlefield(game, 'Birds of Paradise');
    birds.sick = true;
    putOnBattlefield(game, "Samut, Hazoret's Champion");
    check(
      'Samut: our creatures have haste (a summoning-sick Birds of Paradise taps for mana)',
      [game.ourCreaturesHave('haste'), game.manaSourceKind(birds) !== null],
      [true, true],
    );
  }

  {
    const game = fiveColourGame();
    const marvin = putOnBattlefield(game, 'Marvin, Murderous Mimic');
    const solRing = tapped(game, 'Sol Ring');
    const alone = game.activateAbility(marvin, 'untap one', [solRing]);
    putOnBattlefield(game, IORETH);
    check(
      "Marvin: has Ioreth's untap while Ioreth is out",
      [
        alone,
        game.activateAbility(marvin, 'untap one', [solRing]),
        solRing.tapped,
      ],
      [false, true, false],
    );
  }

  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Forest');
    const speaker = putOnBattlefield(game, 'Formidable Speaker');
    const solRing = tapped(game, 'Sol Ring');
    check(
      'Formidable Speaker: {1}, {T}: untap another permanent',
      [
        game.activateAbility(speaker, 'untap one for {1}', [solRing]),
        solRing.tapped,
      ],
      [true, false],
    );
  }

  {
    const game = fiveColourGame();
    for (const land of ['Plains', 'Plains', 'Plains'])
      putOnBattlefield(game, land);
    const emiel = putOnBattlefield(game, 'Emiel the Blessed');
    const derevi = putOnBattlefield(game, 'Derevi, Empyrial Tactician');
    tapped(game, 'Sol Ring');
    const isActivated = game.activateAbility(emiel, 'blink', [derevi]);
    check(
      'Emiel: {3} (three Plains): blink Derevi, who untaps one of the four tapped permanents as she enters',
      [
        isActivated,
        game.isOnBattlefield('Derevi, Empyrial Tactician'),
        game.battlefield.filter((permanent) => permanent.tapped).length,
      ],
      [true, true, 3],
    );
  }

  {
    const game = fiveColourGame();
    for (const land of ['Swamp', 'Mountain', 'Forest'])
      putOnBattlefield(game, land);
    const doom = putOnBattlefield(game, 'Mount Doom');
    const isActivated = game.activateAbility(doom, 'damage');
    check(
      'Mount Doom: {1}{B}{R}, {T}: 1 damage to each opponent',
      [isActivated, game.life, doom.tapped],
      [true, [39, 39, 39], true],
    );
  }

  {
    const game = fiveColourGame();
    const teferi = putOnBattlefield(game, 'Teferi, Who Slows the Sunset');
    teferi.loyalty = 4;
    const solRing = tapped(game, 'Sol Ring');
    const birds = tapped(game, 'Birds of Paradise');
    const forest = tapped(game, 'Forest');
    game.activateAbility(teferi, '+1');
    check(
      'Teferi, Who Slows the Sunset +1: untaps an artifact, a creature and a land of ours, 2 life',
      [solRing.tapped, birds.tapped, forest.tapped, game.myLife],
      [false, false, false, 42],
    );
  }

  {
    const game = fiveColourGame();
    const tyvar = putOnBattlefield(game, 'Tyvar, Jubilant Brawler');
    tyvar.loyalty = 3;
    const selvala = tapped(game, SELVALA);
    game.activateAbility(tyvar, '+1');
    check('Tyvar +1: untaps a creature', selvala.tapped, false);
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
    `${isGood ? 'OK ' : 'BAD'} untaps, haste and Mount Doom (Sisay, C2d): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
