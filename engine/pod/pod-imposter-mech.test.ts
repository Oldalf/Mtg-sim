/**
 * Checks of Imposter Mech in a pod (engine/card-rules/copies.ts): it enters as a copy of an opponent's creature with
 * an enter trigger, which runs for us, and Sisay casts it only when there is one. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { PodTable } from './pod-table';
import { collectChecks } from '../testing/checks';
import { putOnBattlefield } from '../testing/test-games';

const SISAY = 0;
const OPPONENT = 1;

/** Sisay with Imposter Mech in hand and two Islands; the opponent's battlefield is empty. */
function tableWithMech(allDecks: Record<string, Deck>): PodTable {
  const spec = podSpec(
    allDecks,
    ['sisay', 'kefka', 'etali', 'bluefarm'],
    5,
    {},
  );
  const table = seatPlayers(allDecks, spec, 1, false);
  table.startTurnLog(SISAY);
  const sisay = table.games[SISAY];
  sisay.battlefield = [];
  sisay.hand = [C.get('Imposter Mech')];
  putOnBattlefield(sisay, 'Island');
  putOnBattlefield(sisay, 'Island');
  table.games[OPPONENT].battlefield = [];
  table.refreshView(SISAY);
  return table;
}

export function runImposterMechTests(allDecks: Record<string, Deck>): boolean {
  const { check, report } = collectChecks();

  {
    const table = tableWithMech(allDecks);
    const sisay = table.games[SISAY];
    const candidatesWithoutTarget = sisay.candidates(false).length;
    putOnBattlefield(table.games[OPPONENT], 'Grizzly Bears');
    const candidatesWithBears = sisay.candidates(false).length;
    putOnBattlefield(table.games[OPPONENT], 'Wall of Omens');
    check(
      'Sisay casts Imposter Mech only with an opponent creature with an enter trigger to copy',
      [
        candidatesWithBears - candidatesWithoutTarget,
        sisay.candidates(false).length - candidatesWithoutTarget,
      ],
      [0, 1],
    );
    const handBefore = sisay.hand.length;
    sisay.castPermanent(sisay.hand[0]);
    const mech = sisay.findPermanent('Imposter Mech');
    check(
      "Imposter Mech copies the opponent's Wall of Omens: we draw a card",
      [mech?.copyOf?.name, sisay.hand.length - handBefore],
      ['Wall of Omens', 0],
    );
  }

  return report('Imposter Mech in a pod');
}
