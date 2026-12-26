/**
 * Checks of the triggers on an opponent's draws in a pod (GameCore.onOpponentDrawsCard): Smothering Tithe on every
 * card, Faerie Mastermind and Gleaming Splendor on an opponent's second card each turn, and Gleaming Splendor's
 * ability aimed at the opponent whose next card is its second. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { PodTable } from './pod-table';

const BLUE_FARM = 0;
const DRAWER = 1;

function putOnBattlefield(game: Game<unknown>, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** Blue Farm with Smothering Tithe, Faerie Mastermind and Gleaming Splendor (and three Tundras); no one has drawn
 *  this turn. */
function tableWithDrawTriggers(allDecks: Record<string, Deck>): PodTable {
  const spec = podSpec(
    allDecks,
    ['bluefarm', 'kefka', 'etali', 'sisay'],
    5,
    {},
  );
  const table = seatPlayers(allDecks, spec, 1, false);
  table.startTurnLog(DRAWER);
  const blueFarm = table.games[BLUE_FARM];
  blueFarm.battlefield = [];
  blueFarm.hand = [];
  for (const name of [
    'Smothering Tithe',
    'Faerie Mastermind',
    'Gleaming Splendor',
    'Tundra',
    'Tundra',
    'Tundra',
  ])
    putOnBattlefield(blueFarm, name);
  table.cardsDrawnThisTurn = table.games.map(() => 0);
  table.refreshView(DRAWER);
  return table;
}

const treasures = (game: Game<unknown>) =>
  game.battlefield.filter((permanent) => permanent.card.name === 'Treasure')
    .length;

export function runOpponentDrawTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const table = tableWithDrawTriggers(allDecks);
    const ourSeat = table.turnOrder.indexOf(BLUE_FARM);
    const lastPlayer = table.turnOrder[(ourSeat + 3) % 4];
    const topCards = () => table.games.map((game) => game.library[0]?.name);
    const before = topCards();
    table.games[BLUE_FARM].lastOpponentTutorsToTop();
    const after = topCards();
    check(
      'Scheming Symmetry: only the opponent whose turn comes last puts a card on top',
      after.flatMap((name, player) =>
        name === before[player] ? [] : [player],
      ),
      [lastPlayer],
    );
  }

  {
    const table = tableWithDrawTriggers(allDecks);
    const blueFarm = table.games[BLUE_FARM];
    table.games[DRAWER].draw(3);
    check(
      'An opponent draws three: Tithe makes three Treasures, Splendor one (the second card), Mastermind draws us one',
      [treasures(blueFarm), blueFarm.hand.length],
      [4, 1],
    );
  }
  {
    const table = tableWithDrawTriggers(allDecks);
    const blueFarm = table.games[BLUE_FARM];
    table.cardsDrawnThisTurn[DRAWER] = 1; // its draw step
    const splendor = blueFarm.battlefield.find(
      (permanent) => permanent.card.name === 'Gleaming Splendor',
    )!;
    const drawerHandBefore = table.games[DRAWER].hand.length;
    blueFarm.activateAbility(splendor, 'two players draw');
    check(
      "Splendor's ability on the drawer's turn: we and the drawer draw (its second card: Splendor's and Tithe's Treasures, Mastermind's card)",
      [
        blueFarm.hand.length,
        table.games[DRAWER].hand.length - drawerHandBefore,
        treasures(blueFarm),
      ],
      [2, 1, 2],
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
    `${isGood ? 'OK ' : 'BAD'} opponent draws in a pod: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
