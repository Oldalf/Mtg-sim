/**
 * Checks of the black mana cards (U3, Edgar): Urborg, Cabal Coffers and Master of Dark Rites; Black Market (U3,
 * Thantis).
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Cost } from '../cards/cards';
import { Deck } from '../run/runner';
import { Candidate, Permanent } from '../game/game-types';
import {
  castWithSpellOnlyMana,
  spellOnlyManaFor,
} from '../game/spell-only-mana';
import { newGame, putOnBattlefield } from './merged-cards.test';

type TestGame = ReturnType<typeof newGame>;

const putLands = (game: TestGame, cardName: string, count: number) =>
  Array.from({ length: count }, () => putOnBattlefield(game, cardName));

/** A play the planner may want to pay for (it does nothing). */
const playCosting = (generic: number, score: number): Candidate => ({
  score,
  cost: new Cost(generic),
  isInstantOrSorcery: false,
  action: () => true,
});

export function runBlackManaTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGame(allDecks);
    game.colors = ['W', 'B', 'R'];
    const [mountain] = putLands(game, 'Mountain', 1);
    const before = [game.manaSourceKind(mountain), game.swampTyped(mountain)];
    const urborg = putOnBattlefield(game, 'Urborg, Tomb of Yawgmoth');
    check(
      'Urborg: it taps for {B}, and a Mountain becomes a Swamp that taps for {R} or {B}',
      [
        before,
        game.manaSourceKind(urborg),
        game.manaSourceKind(mountain),
        game.swampTyped(mountain),
      ],
      [['R', false], 'B', 'R/B', true],
    );
  }

  {
    const game = newGame(allDecks);
    const swamps = putLands(game, 'Swamp', 3);
    const coffers = putOnBattlefield(game, 'Cabal Coffers');
    const kind = game.manaSourceKind(coffers);
    const activated = game.activateAbility(coffers, 'mana');
    check(
      'Cabal Coffers: no plain tap for mana; {2}, {T}: {B} for each of three Swamps',
      [
        kind,
        activated,
        game.pool.B,
        coffers.tapped,
        swamps.filter((swamp) => swamp.tapped).length,
      ],
      [null, true, 3, true, 2],
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 3);
    putOnBattlefield(game, 'Urborg, Tomb of Yawgmoth');
    const coffers = putOnBattlefield(game, 'Cabal Coffers');
    game.activateAbility(coffers, 'mana');
    check(
      'Cabal Coffers with Urborg: every land is a Swamp (three Swamps, Urborg, Coffers: five {B})',
      game.pool.B,
      5,
    );
  }

  {
    const game = newGame(allDecks);
    putLands(game, 'Swamp', 4);
    putOnBattlefield(game, 'Cabal Coffers');
    // four Swamps make 4 mana; with Coffers 2 of them become four {B}: 6 in all
    const forSixDrop = game.ritualCandidates([playCosting(6, 70)]);
    const forFourDrop = game.ritualCandidates([playCosting(4, 70)]);
    check(
      'the planner uses Cabal Coffers for a play it can only pay for with it, not for one it can pay for anyway',
      [forSixDrop.length, forFourDrop.length],
      [1, 0],
    );
  }

  {
    const game = newGame(allDecks);
    const master = putOnBattlefield(game, 'Master of Dark Rites');
    const nighthawk = C.get('Vampire Nighthawk');
    const elves = C.get('Llanowar Elves');
    game.hand.push(nighthawk, elves);
    const withoutFodder = spellOnlyManaFor(game, nighthawk);
    putOnBattlefield(game, 'Llanowar Elves');
    const forElves = spellOnlyManaFor(game, elves);
    const forNighthawk = spellOnlyManaFor(game, nighthawk);
    const cast = castWithSpellOnlyMana(game, nighthawk);
    check(
      'Master of Dark Rites: {B}{B}{B} for a Vampire spell only, by sacrificing another creature',
      [
        withoutFodder,
        forElves,
        forNighthawk,
        cast,
        master.tapped,
        game.battlefield.map((permanent) => permanent.card.name),
        game.graveyard.map((card) => card.name),
      ],
      [
        0,
        0,
        3,
        true,
        true,
        ['Master of Dark Rites', 'Vampire Nighthawk'],
        ['Llanowar Elves'],
      ],
    );
  }

  {
    const game = newGame(allDecks);
    const market = putOnBattlefield(game, 'Black Market');
    game.sacrifice(putOnBattlefield(game, 'Llanowar Elves'));
    game.sacrifice(putOnBattlefield(game, 'Mind Stone')); // not a creature
    game.onOtherPlayersCreatureDies(
      new Permanent(C.get('Grizzly Bears'), null, false),
      0,
    );
    const chargeCounters = market.otherCounters;
    game.enterStep('main1');
    check(
      "Black Market: a charge counter for our creature and another player's dying (not an artifact); {B} for each in our first main phase",
      [chargeCounters, game.pool.B],
      [2, 2],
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
    `${isGood ? 'OK ' : 'BAD'} black mana card rules: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
