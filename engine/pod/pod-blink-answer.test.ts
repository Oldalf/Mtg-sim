/**
 * Checks of a blink in answer to an opponent's removal or board wipe, on a hand-built table with DnD: Ephemerate
 * makes removal miss the creature it was aimed at, and Lae'zel's Acrobatics takes the creatures out of a wipe and
 * brings them back at the end of the wiper's turn. Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { ANSWERS } from '../game/answers';
import { Game } from '../game/game';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { hitWithRemoval, useRemovalAfterTurn } from './pod-interaction';
import { PodTable } from './pod-table';
import { collectChecks } from '../testing/checks';
import { putOnBattlefield } from '../testing/test-games';

const DND = 0;
const GALE = 1;

/** A table where DnD has eight open lands and Gale is the one to act. */
function newTable(allDecks: Record<string, Deck>): PodTable {
  const spec = podSpec(allDecks, ['dnd', 'gale', 'meren', 'aesi'], 17, {});
  const table = seatPlayers(allDecks, spec, 1, false);
  for (let i = 0; i < 4; i++) {
    putOnBattlefield(table.games[DND], 'Plains');
    putOnBattlefield(table.games[DND], 'Island');
  }
  table.games[DND].hand = [];
  table.games[GALE].hand = [];
  table.startTurnLog(GALE);
  table.refreshView(GALE);
  return table;
}

const creatureNames = (game: Game<unknown>) =>
  game.creatures().map((creature) => creature.card.name);

export function runBlinkAnswerTests(allDecks: Record<string, Deck>): boolean {
  const { check, report } = collectChecks();

  {
    const table = newTable(allDecks);
    const dnd = table.games[DND];
    dnd.hand = [C.get('Ephemerate')];
    const dungeoneer = putOnBattlefield(dnd, 'Veteran Dungeoneer');
    hitWithRemoval(
      table,
      GALE,
      'Swords to Plowshares',
      DND,
      dungeoneer,
      ANSWERS['Swords to Plowshares'],
    );
    check(
      'removal: Ephemerate blinks the creature, the removal misses',
      [
        creatureNames(dnd),
        dnd.graveyard.length,
        table.stats.shields[DND],
        table.stats.removed[DND],
      ],
      [['Veteran Dungeoneer'], 0, 1, 0],
    );
  }
  {
    const table = newTable(allDecks);
    const dnd = table.games[DND];
    const gale = table.games[GALE];
    dnd.hand = [C.get("Lae'zel's Acrobatics")];
    putOnBattlefield(dnd, 'Veteran Dungeoneer');
    putOnBattlefield(dnd, 'Brago, King Eternal');
    for (let i = 0; i < 4; i++) putOnBattlefield(gale, 'Plains');
    gale.hand = [C.get('Day of Judgment')];
    gale.config.wipe_at = 1;
    table.runOffTurn(() => useRemovalAfterTurn(table, GALE));
    const dungeoneerAfterWipe = creatureNames(dnd);
    dnd.returnBlinkedCardsAtOpponentEndStep();
    check(
      "wipe: Day of Judgment is cast, Lae'zel's Acrobatics exiles our creatures until the end of that turn",
      [
        gale.graveyard.map((card) => card.name),
        dungeoneerAfterWipe,
        creatureNames(dnd).sort(),
        dnd.graveyard.map((card) => card.name),
      ],
      [
        ['Day of Judgment'],
        [],
        ['Brago, King Eternal', 'Veteran Dungeoneer'],
        ["Lae'zel's Acrobatics"],
      ],
    );
  }
  {
    const table = newTable(allDecks);
    const dnd = table.games[DND];
    const gale = table.games[GALE];
    putOnBattlefield(dnd, 'Veteran Dungeoneer');
    for (let i = 0; i < 4; i++) putOnBattlefield(gale, 'Plains');
    gale.hand = [C.get('Day of Judgment')];
    gale.config.wipe_at = 1;
    table.runOffTurn(() => useRemovalAfterTurn(table, GALE));
    check(
      'wipe: without a blink spell in hand the creature dies',
      [creatureNames(dnd), dnd.graveyard.map((card) => card.name)],
      [[], ['Veteran Dungeoneer']],
    );
  }

  return report('blink in answer to removal and wipes');
}
