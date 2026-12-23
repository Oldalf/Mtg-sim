/**
 * Checks of the cEDH lands and mana of PLAN.md task 8: the lands that enter untapped with two or more opponents,
 * Copperline Gorge, the horizon lands (1 life for their mana, cracked for a card), Dryad Arbor's summoning sickness,
 * Shifting Woodland, Talon Gates of Madara's {C}, Talisman of Impulse and Elves of Deep Shadow (1 damage each).
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Cost } from '../cards/cards';
import { Deck } from '../run/runner';
import { playLandCard } from '../game/land-play';
import { playOpponentsEndStep } from '../game/instant-speed';
import { newGame, putOnBattlefield, TestGame } from './merged-cards.test';

const FIVE_COLOURS = ['W', 'U', 'B', 'R', 'G'];

export function runLandAndManaTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const fiveColourGame = (): TestGame => {
    const game = newGame(allDecks);
    game.colors = FIVE_COLOURS.slice();
    return game;
  };
  const pays = (game: TestGame, cost: string) =>
    game.pay(Cost.parse(cost), false, true);

  {
    const game = fiveColourGame();
    const sewers = C.get('Undercity Sewers');
    const delta = C.get('Polluted Delta');
    game.library = [sewers];
    game.hand = [delta];
    playLandCard(game, delta, 'hand');
    check(
      'A fetched Undercity Sewers enters tapped',
      game.battlefield
        .filter((permanent) => permanent.card === sewers)
        .map((permanent) => permanent.tapped),
      [true],
    );
    check(
      "Pact of Negation is blue, Summoner's Pact green",
      [C.get('Pact of Negation').isBlue, C.coloursOf(C.get("Summoner's Pact"))],
      [true, ['G']],
    );
  }
  {
    const game = fiveColourGame();
    check(
      'The lands that enter tapped unless we have two or more opponents enter untapped',
      [
        'Bountiful Promenade',
        'Spire Garden',
        'Luxury Suite',
        'Training Center',
      ].map((name) => game.entersTapped(C.get(name))),
      [false, false, false, false],
    );
  }
  {
    const game = fiveColourGame();
    const verge = putOnBattlefield(game, 'Gloomlake Verge');
    const kindAlone = game.manaSourceKind(verge);
    const swamp = putOnBattlefield(game, 'Swamp');
    const kindWithSwamp = game.manaSourceKind(verge);
    game.battlefield = game.battlefield.filter((other) => other !== swamp);
    putOnBattlefield(game, 'Island');
    check(
      'Gloomlake Verge makes {U} alone, {U} or {B} with a Swamp or an Island',
      [kindAlone, kindWithSwamp, game.manaSourceKind(verge)],
      ['U', 'U/B', 'U/B'],
    );
  }
  {
    const game = fiveColourGame();
    const gorge = C.get('Copperline Gorge');
    for (let i = 0; i < 2; i++) putOnBattlefield(game, 'Forest');
    const withTwoLands = game.entersTapped(gorge);
    putOnBattlefield(game, 'Forest');
    check(
      'Copperline Gorge: untapped with two other lands, tapped with three',
      [withTwoLands, game.entersTapped(gorge)],
      [false, true],
    );
  }
  {
    const game = fiveColourGame();
    const woodland = C.get('Shifting Woodland');
    const withoutForest = game.entersTapped(woodland);
    putOnBattlefield(game, 'Forest');
    check(
      'Shifting Woodland: tapped without a Forest, untapped with one',
      [withoutForest, game.entersTapped(woodland)],
      [true, false],
    );
  }
  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Horizon Canopy');
    const lifeBefore = game.myLife;
    check(
      'Horizon Canopy: {G} costs 1 life',
      [pays(game, '{G}'), lifeBefore - game.myLife],
      [true, 1],
    );
  }
  {
    const game = fiveColourGame();
    const arbor = putOnBattlefield(game, 'Dryad Arbor');
    arbor.sick = true;
    const paysWhileSick = game.canPay(Cost.parse('{G}'));
    arbor.sick = false;
    check(
      "Dryad Arbor can't tap for {G} the turn it arrives",
      [paysWhileSick, game.canPay(Cost.parse('{G}'))],
      [false, true],
    );
  }
  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Talon Gates of Madara');
    check(
      'Talon Gates of Madara taps for {C}, not a colour',
      [game.canPay(Cost.parse('{G}')), game.canPay(Cost.parse('{1}'))],
      [false, true],
    );
  }
  {
    const game = fiveColourGame();
    putOnBattlefield(game, 'Talisman of Impulse');
    const lifeBefore = game.myLife;
    check(
      'Talisman of Impulse: {R} or {G} (not {U}) and 1 damage',
      [
        game.canPay(Cost.parse('{U}')),
        pays(game, '{R}'),
        lifeBefore - game.myLife,
      ],
      [false, true, 1],
    );
  }
  {
    const game = fiveColourGame();
    const elves = putOnBattlefield(game, 'Elves of Deep Shadow');
    elves.sick = true;
    const paysWhileSick = game.canPay(Cost.parse('{B}'));
    elves.sick = false;
    const lifeBefore = game.myLife;
    check(
      'Elves of Deep Shadow: {B} and 1 damage, not the turn it arrives',
      [paysWhileSick, pays(game, '{B}'), lifeBefore - game.myLife],
      [false, true, 1],
    );
  }
  {
    // seven lands: a horizon land is cracked in the opponents' end step; with six it stays
    const crackedWith = (otherLands: number) => {
      const game = fiveColourGame();
      game.turn = 5;
      for (let i = 0; i < otherLands; i++) putOnBattlefield(game, 'Forest');
      putOnBattlefield(game, 'Nurturing Peatland');
      const handBefore = game.hand.length;
      playOpponentsEndStep(game);
      return [
        game.hand.length - handBefore,
        game.isOnBattlefield('Nurturing Peatland'),
      ];
    };
    check(
      "Nurturing Peatland: cracked for a card in the opponents' end step with six other lands, kept with five",
      [crackedWith(6), crackedWith(5)],
      [
        [1, false],
        [0, true],
      ],
    );
  }

  const wrong = checks
    .map(([label, actual, expected]) => [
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
    `${isGood ? 'OK ' : 'BAD'} lands and mana (task 8): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
