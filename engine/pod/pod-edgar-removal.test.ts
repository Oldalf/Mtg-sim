/**
 * Checks of Edgar's removal in a pod (U3), on a hand-built table where Edgar acts against Meren: Feed the Swarm
 * (life equal to the mana value), New Blood (a steal, tapping a Vampire), Kindred Dominance (Vampires live) and Saw in
 * Half (the owner gets two half-size copies). Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { ANSWERS } from '../game/answers';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { hitWithRemoval, useRemovalAfterTurn } from './pod-interaction';
import { PodTable } from './pod-table';

const EDGAR = 0;
const MEREN = 1;

function putOnBattlefield(game: Game<unknown>, cardName: string) {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** A table where Edgar has this many Swamps and the card in hand, removal for any target, and is the one to act. */
function newTable(
  allDecks: Record<string, Deck>,
  swamps: number,
  cardInHand: string,
): PodTable {
  const spec = podSpec(allDecks, ['edgar', 'meren', 'gale', 'aesi'], 17, {});
  const table = seatPlayers(allDecks, spec, 1, false);
  const edgar = table.games[EDGAR];
  for (let i = 0; i < swamps; i++) putOnBattlefield(edgar, 'Swamp');
  edgar.hand = [C.get(cardInHand)];
  edgar.config.removal_min = 0;
  edgar.config.wipe_at = 1;
  for (const game of table.games.slice(1)) game.hand = [];
  table.startTurnLog(EDGAR);
  table.refreshView(EDGAR);
  return table;
}

const creatureNames = (game: Game<unknown>) =>
  game.creatures().map((creature) => creature.card.name);
const graveyardNames = (game: Game<unknown>) =>
  game.graveyard.map((card) => card.name);

export function runEdgarRemovalTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const table = newTable(allDecks, 2, 'Feed the Swarm');
    const edgar = table.games[EDGAR];
    const meren = table.games[MEREN];
    putOnBattlefield(meren, 'Grave Titan');
    const lifeBefore = edgar.myLife;
    table.runOffTurn(() => useRemovalAfterTurn(table, EDGAR));
    check(
      'Feed the Swarm destroys Grave Titan; Edgar loses 6 life (its mana value)',
      [creatureNames(meren), graveyardNames(meren), lifeBefore - edgar.myLife],
      [[], ['Grave Titan'], 6],
    );
  }

  {
    const table = newTable(allDecks, 4, 'New Blood');
    const edgar = table.games[EDGAR];
    const meren = table.games[MEREN];
    putOnBattlefield(meren, 'Grave Titan');
    const withoutVampire = (() => {
      table.runOffTurn(() => useRemovalAfterTurn(table, EDGAR));
      return creatureNames(meren);
    })();
    const nighthawk = putOnBattlefield(edgar, 'Vampire Nighthawk');
    table.runOffTurn(() => useRemovalAfterTurn(table, EDGAR));
    check(
      'New Blood: not cast without an untapped Vampire; then it steals Grave Titan and taps the Vampire',
      [
        withoutVampire,
        creatureNames(meren),
        creatureNames(edgar),
        nighthawk.tapped,
      ],
      [['Grave Titan'], [], ['Vampire Nighthawk', 'Grave Titan'], true],
    );
  }

  {
    const table = newTable(allDecks, 7, 'Kindred Dominance');
    const edgar = table.games[EDGAR];
    const meren = table.games[MEREN];
    putOnBattlefield(edgar, 'Vampire Nighthawk');
    putOnBattlefield(edgar, 'Llanowar Elves');
    putOnBattlefield(meren, 'Grave Titan');
    putOnBattlefield(meren, 'Vampire Nighthawk');
    table.runOffTurn(() => useRemovalAfterTurn(table, EDGAR));
    check(
      "Kindred Dominance names Vampire (Edgar's choice): every other creature dies",
      [creatureNames(edgar), creatureNames(meren), graveyardNames(meren)],
      [['Vampire Nighthawk'], ['Vampire Nighthawk'], ['Grave Titan']],
    );
  }

  {
    const table = newTable(allDecks, 0, 'Saw in Half');
    const meren = table.games[MEREN];
    const target = putOnBattlefield(meren, 'Vampire Nighthawk');
    hitWithRemoval(
      table,
      EDGAR,
      'Saw in Half',
      MEREN,
      target,
      ANSWERS['Saw in Half'],
    );
    check(
      'Saw in Half on a 2/3: it dies, its owner gets two 1/2 token copies',
      [
        graveyardNames(meren),
        meren
          .creatures()
          .map((creature) => [
            creature.card.name,
            creature.token,
            meren.power(creature),
            meren.toughness(creature),
          ]),
      ],
      [
        ['Vampire Nighthawk'],
        [
          ['Vampire Nighthawk', true, 1, 2],
          ['Vampire Nighthawk', true, 1, 2],
        ],
      ],
    );
  }

  {
    const table = newTable(allDecks, 3, 'Saw in Half');
    const meren = table.games[MEREN];
    check(
      'Meren keeps Saw in Half for its combo, not as pod removal',
      [
        meren.answer(C.get('Saw in Half')),
        table.games[EDGAR].answer(C.get('Saw in Half'))?.kind,
      ],
      [null, 'removal'],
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
    `${isGood ? 'OK ' : 'BAD'} Edgar's removal in a pod: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
