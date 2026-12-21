/**
 * Checks of the draw and value cards in value-spells.ts: Stinging Study, Last March of the Ents, Culling Ritual and
 * Wandering Archaic. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from '../pod/pod';
import type { PodTable } from '../pod/pod-table';
import { newGame, putOnBattlefield } from './merged-cards.test';

const MEREN = 1;
const GALE = 2;

function newTable(allDecks: Record<string, Deck>): PodTable {
  const spec = podSpec(allDecks, ['mike', 'meren', 'gale', 'aesi'], 17, {
    pod_answers: false,
  });
  const table = seatPlayers(allDecks, spec, 1, false);
  table.startTurnLog(MEREN);
  table.refreshView(MEREN);
  return table;
}

export function runValueSpellTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const fillLibrary = (game: Game<unknown>) =>
    (game.library = new Array(20).fill(C.get('Island')));

  {
    const game = newGame(allDecks);
    fillLibrary(game);
    game.command = [C.get('Meren of Clan Nel Toth')];
    const lifeBefore = game.myLife;
    const handBefore = game.hand.length;
    game.resolve(C.get('Stinging Study'), false, null);

    check(
      'Stinging Study: draws and loses life equal to the commander in the command zone (Meren, mana value 4)',
      [game.hand.length - handBefore, lifeBefore - game.myLife],
      [4, 4],
    );
  }

  {
    const game = newGame(allDecks);
    fillLibrary(game);
    const biggest = putOnBattlefield(game, 'Colossal Skyturtle');
    putOnBattlefield(game, 'Llanowar Elves');
    game.hand = [C.get('Eternal Witness'), C.get('Sol Ring')];
    game.resolve(C.get('Last March of the Ents'), false, null);
    check(
      'Last March of the Ents: draws the greatest toughness, then puts the creature cards in hand onto the battlefield (not Sol Ring)',
      [
        game.hand.length,
        game.isOnBattlefield('Eternal Witness'),
        game.isOnBattlefield('Sol Ring'),
      ],
      [1 + game.toughness(biggest), true, false],
    );
  }

  {
    const game = newGame(allDecks);
    putOnBattlefield(game, 'Sol Ring');
    putOnBattlefield(game, 'Llanowar Elves');
    putOnBattlefield(game, 'Forest');
    putOnBattlefield(game, 'Eternal Witness'); // mana value 3: stays
    game.resolve(C.get('Culling Ritual'), false, null);
    check(
      'Culling Ritual: destroys the nonland permanents with mana value 2 or less (Sol Ring, Elves) and adds {B} for each; lands and bigger permanents stay',
      [
        game.isOnBattlefield('Sol Ring'),
        game.isOnBattlefield('Llanowar Elves'),
        game.isOnBattlefield('Forest'),
        game.isOnBattlefield('Eternal Witness'),
        game.pool.B,
      ],
      [false, false, true, true, 2],
    );
  }

  {
    // in a pod the opponents' small nonland permanents die too and pay {B} each
    const table = newTable(allDecks);
    const meren = table.games[MEREN];
    const gale = table.games[GALE];
    putOnBattlefield(meren, 'Sol Ring');
    putOnBattlefield(gale, 'Llanowar Elves');
    putOnBattlefield(gale, 'Forest');
    putOnBattlefield(gale, 'Eternal Witness');
    meren.resolve(C.get('Culling Ritual'), false, null);
    check(
      "Culling Ritual in a pod: an opponent's Elves die too and pay {B} (Sol Ring and Elves: 2); its land and Eternal Witness stay",
      [
        meren.isOnBattlefield('Sol Ring'),
        gale.isOnBattlefield('Llanowar Elves'),
        gale.isOnBattlefield('Forest'),
        gale.isOnBattlefield('Eternal Witness'),
        meren.pool.B,
      ],
      [false, false, true, true, 2],
    );
  }

  {
    // a sorcery the opponent cast: copied unless it pays {2}
    const copiedDraws = (isPaying: boolean) => {
      const table = newTable(allDecks);
      const meren = table.games[MEREN];
      const gale = table.games[GALE];
      putOnBattlefield(gale, 'Wandering Archaic');
      fillLibrary(gale);
      if (isPaying) {
        putOnBattlefield(meren, 'Island');
        putOnBattlefield(meren, 'Island');
      }
      const handBefore = gale.hand.length;
      meren.podAnnounceCast(C.get('Harmonize'));
      return gale.hand.length - handBefore;
    };
    check(
      'Wandering Archaic: Harmonize cast by an opponent is copied (we draw 3) unless it pays {2}',
      [copiedDraws(false), copiedDraws(true)],
      [3, 0],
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
    `${isGood ? 'OK ' : 'BAD'} draw and value spells (Stinging Study, Last March, Culling Ritual, Wandering Archaic): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
