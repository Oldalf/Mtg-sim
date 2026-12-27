/**
 * Checks of the wins on another player's turn (wins_on_opponents_turns), on a hand-built table: Gale holds Thassa's
 * Oracle, Demonic Consultation and Borne Upon a Wind. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { winOnOpponentsTurn } from '../game/instant-speed';
import { Permanent } from '../game/game-types';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { PodTable } from './pod-table';
import { answerWin } from './pod-win-answers';

const CODIE_SEAT = 0;
const GALE_SEAT = 1;
const MEREN_SEAT = 2;
const WIN_IN_HAND = [
  "Thassa's Oracle",
  'Demonic Consultation',
  'Borne Upon a Wind',
];

/** Codie's turn, a kill with Exsanguinate found; `landCount` of Gale's lands are untapped. */
function tableInCodiesTurn(
  allDecks: Record<string, Deck>,
  landCount: number,
  galeHand = WIN_IN_HAND,
): PodTable {
  const names = ['codie', 'gale-haunted-undying', 'meren', 'mike'];
  const table = seatPlayers(
    allDecks,
    podSpec(allDecks, names, 17, {}),
    1,
    false,
  );
  const setUp = (seat: number, lands: string[], hand: string[]) => {
    const game = table.games[seat];
    game.turn = 4;
    game.battlefield = [];
    for (const name of lands) {
      const permanent = new Permanent(C.get(name), C.get(name).land);
      permanent.sick = false;
      game.putOntoBattlefield(permanent);
    }
    game.hand = hand.map((name) => C.get(name));
  };
  setUp(CODIE_SEAT, ['Swamp', 'Swamp', 'Swamp'], ['Exsanguinate']);
  setUp(GALE_SEAT, new Array(landCount).fill('Underground Sea'), galeHand);
  setUp(MEREN_SEAT, [], []);
  setUp(3, [], []);
  table.startTurnLog(CODIE_SEAT);
  table.refreshView(CODIE_SEAT);
  table.games[CODIE_SEAT].lastKillLine = ['cast Exsanguinate X=1 (3 mana)'];
  return table;
}

export function runInstantSpeedWinTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  const winnerInResponse = (landCount: number, galeHand?: string[]) => {
    const table = tableInCodiesTurn(allDecks, landCount, galeHand);
    const isStopped = answerWin(table, table.games[CODIE_SEAT]);
    return [isStopped, table.winnerOnAnotherTurn];
  };
  check(
    "In response to Codie's win: Borne Upon a Wind, then the Oracle win (five mana)",
    winnerInResponse(5),
    [false, GALE_SEAT],
  );
  check('With four mana Codie wins', winnerInResponse(4), [false, null]);
  check(
    'Without a flash enabler Codie wins',
    winnerInResponse(8, ["Thassa's Oracle", 'Demonic Consultation']),
    [false, null],
  );

  const winsInEndStep = (landCount: number, isOn = true) => {
    const table = tableInCodiesTurn(allDecks, landCount);
    const gale = table.games[GALE_SEAT];
    gale.config = { ...gale.config, wins_on_opponents_turns: isOn };
    return table.runOffTurn(() => winOnOpponentsTurn(gale));
  };
  check(
    "In an opponent's end step: won with five mana, not with four, not with the setting off",
    [winsInEndStep(5), winsInEndStep(4), winsInEndStep(5, false)],
    [true, false, false],
  );

  const stopped = tableInCodiesTurn(allDecks, 5);
  const codie = stopped.games[CODIE_SEAT];
  codie.hand.push(C.get('Counterspell'));
  codie.battlefield.push(
    ...['Island', 'Island'].map(
      (name) => new Permanent(C.get(name), C.get(name).land),
    ),
  );
  answerWin(stopped, codie);
  const gale = stopped.games[GALE_SEAT];
  check(
    "Codie counters Gale's win: nobody has won in response and Gale keeps its library",
    [stopped.winnerOnAnotherTurn, gale.library.length > 0, gale.died],
    [null, true, false],
  );

  let isAllOk = true;
  for (const [label, actual, expected] of checks) {
    const isOk = JSON.stringify(actual) === JSON.stringify(expected);
    if (!isOk) isAllOk = false;
    console.log(
      `${isOk ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
    );
  }
  return isAllOk;
}
