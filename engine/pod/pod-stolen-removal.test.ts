/**
 * Checks of the removal Etali steals in a pod (STOLEN_REMOVAL_CAST_IN_A_POD): it is cast only with a target among the
 * other opponents' permanents, and takes the best one. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { PodTable } from './pod-table';
import { collectChecks } from '../testing/checks';
import { putOnBattlefield } from '../testing/test-games';

const ETALI_SEAT = 0;
const ETALI = 'Etali, Primal Conqueror';

/** Etali's turn: each opponent's library has `topCards[seat - 1]` on top, the opponents' boards are emptied and
 *  `opponentCreatures` put on them. */
function tableBeforeEtaliEnters(
  allDecks: Record<string, Deck>,
  topCards: string[],
  opponentCreatures: string[][],
): PodTable {
  const spec = podSpec(allDecks, ['etali', 'kefka', 'kinnan', 'sisay'], 5, {});
  const table = seatPlayers(allDecks, spec, 1, false);
  table.startTurnLog(ETALI_SEAT);
  table.refreshView(ETALI_SEAT);
  for (let seat = 1; seat < table.games.length; seat++) {
    const opponent = table.games[seat];
    opponent.battlefield = [];
    for (const creatureName of opponentCreatures[seat - 1])
      putOnBattlefield(opponent, creatureName);
    opponent.library.unshift(C.get(topCards[seat - 1]));
  }
  table.refreshView(ETALI_SEAT);
  return table;
}

function etaliEnters(table: PodTable): Game<unknown> {
  const etali = table.games[ETALI_SEAT];
  etali.command = etali.command.filter((card) => card.name !== ETALI);
  etali.enter(C.get(ETALI), 'command');
  return etali;
}

const namesOnBattlefield = (game: Game<unknown>) =>
  game.battlefield.map((permanent) => permanent.card.name);

export function runStolenRemovalTests(allDecks: Record<string, Deck>): boolean {
  const { check, report } = collectChecks();

  {
    const table = tableBeforeEtaliEnters(
      allDecks,
      ['Swords to Plowshares', 'Sol Ring', 'Sol Ring'],
      [[], [], ['Birds of Paradise']],
    );
    table.games[3].hand = []; // (no Legolas's Quick Reflexes to shield the Birds)
    const etali = etaliEnters(table);
    check(
      'A stolen Swords to Plowshares exiles a creature of an opponent (the target the pod picks: bestRemovalTarget)',
      [namesOnBattlefield(table.games[3]), etali.anotherPlayersCardsCast],
      [[], 3],
    );
  }
  {
    const table = tableBeforeEtaliEnters(
      allDecks,
      ['Swords to Plowshares', 'Sol Ring', 'Sol Ring'],
      [[], [], []],
    );
    const etali = etaliEnters(table);
    check(
      'With no creature among the opponents, a stolen Swords to Plowshares is not cast (its only target would be ours)',
      [
        namesOnBattlefield(etali).includes(ETALI),
        etali.anotherPlayersCardsCast,
      ],
      [true, 2],
    );
  }

  return report('stolen removal in a pod');
}
