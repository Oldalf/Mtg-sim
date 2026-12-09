/**
 * Checks of the untaps, haste and Mount Doom added for Sisay (cEDH, step 13 C2d): engine/card-rules/untappers.ts.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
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
  const fiveColourGameChoice = () => {
    const game = fiveColourGame();
    const tyvar = putOnBattlefield(game, 'Tyvar, Jubilant Brawler');
    tyvar.loyalty = 3;
    return game.chooseLoyaltyAbility(tyvar);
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
    const pike = putOnBattlefield(game, 'Fleet Captain Christopher Pike');
    const birds = tapped(game, 'Birds of Paradise');
    const kinnan = tapped(game, KINNAN);
    const solRing = tapped(game, 'Sol Ring');
    const plains = putOnBattlefield(game, 'Plains');
    const isActivated = game.activateAbility(pike, 'untap two creatures', [
      solRing,
      birds,
      kinnan,
    ]);
    check(
      'Fleet Captain Christopher Pike: {1}, {T}: untap two other creatures (any creatures, not Sol Ring)',
      [
        isActivated,
        birds.tapped,
        kinnan.tapped,
        solRing.tapped,
        plains.tapped,
        pike.tapped,
      ],
      [true, false, false, true, true, true],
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

  {
    // Avacyn's Pilgrim (mana value 1) in our graveyard: Tyvar uses -2, mills three and brings it back
    const game = fiveColourGame();
    const tyvar = putOnBattlefield(game, 'Tyvar, Jubilant Brawler');
    tyvar.loyalty = 3;
    game.graveyard.push(C.get("Avacyn's Pilgrim"));
    const choice = game.chooseLoyaltyAbility(tyvar);
    game.library.unshift(C.get('Island'), C.get('Island'));
    game.activateAbility(tyvar, '-2');
    check(
      "Tyvar -2 with a small creature card in our graveyard: mill three, Avacyn's Pilgrim back",
      [choice, game.isOnBattlefield("Avacyn's Pilgrim"), tyvar.loyalty],
      ['-2', true, 1],
    );
    check(
      'Tyvar: +1 when the graveyard has no small creature card',
      fiveColourGameChoice(),
      '+1',
    );
  }

  {
    // Selvala's mana ability costs {G}: with no {G} she makes nothing; a Forest's {G} lets her tap (X = 6)
    const game = fiveColourGame();
    putOnBattlefield(game, SELVALA);
    putOnBattlefield(game, 'Colossal Skyturtle');
    putOnBattlefield(game, 'Plains');
    const withoutGreen = game.pay(C.Cost.parse('{U}{U}'), false, false);
    putOnBattlefield(game, 'Forest');
    const withGreen = game.pay(
      C.Cost.parse('{U}{U}{U}{U}{U}{U}'),
      false,
      false,
    );
    const tooMuch = game.pay(
      C.Cost.parse('{U}{U}{U}{U}{U}{U}{U}'),
      false,
      false,
    );
    check(
      "Selvala's {G}: no mana without a {G}; the Forest's {G} pays it and she makes six (Colossal Skyturtle's power), not seven",
      [withoutGreen, withGreen, tooMuch],
      [false, true, false],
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
    `${isGood ? 'OK ' : 'BAD'} untaps, haste and Mount Doom (Sisay, C2d): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
