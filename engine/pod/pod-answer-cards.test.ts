/**
 * Checks of the cEDH answer cards of PLAN task 6 on a hand-built table: Deflecting Swat and Redirect Lightning change
 * a removal's target (it is wasted), Snapback is cast by pitching a blue card, Cyclonic Rift bounces a permanent and
 * Eldrazi Confluence kills a creature of toughness 9 or less, Cavern of Souls makes a creature spell of the type named
 * uncounterable, Swat turns a counterspell aimed at our win when it is the only answer standing, and Praetor's Grasp
 * takes an opponent's combo piece. Run: npm run pod -- --test
 */
import { isOurSpellUncounterable, rulesOf } from '../card-rules/card-rules';
import * as C from '../cards/cards';
import { ANSWERS } from '../game/answers';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { tapCavernOfSoulsFor } from '../game/spell-only-mana';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from './pod';
import { hitWithRemoval } from './pod-interaction';
import { PodTable } from './pod-table';

const SISAY = 0;
const GALE = 1;

function putOnBattlefield(game: Game<unknown>, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** A table where Sisay holds `sisayHand` on `sisayLands` and Gale is the one to act. */
function newTable(
  allDecks: Record<string, Deck>,
  sisayHand: string[],
  sisayLands: string[],
): PodTable {
  const spec = podSpec(allDecks, ['sisay', 'gale', 'meren', 'aesi'], 17, {});
  const table = seatPlayers(allDecks, spec, 1, false);
  const sisay = table.games[SISAY];
  sisay.battlefield = [];
  for (const landName of sisayLands) putOnBattlefield(sisay, landName);
  sisay.hand = sisayHand.map((name) => C.get(name));
  table.games[GALE].hand = [];
  table.startTurnLog(GALE);
  table.refreshView(GALE);
  return table;
}

/** Gale casts this removal at Sisay's permanent: was it removed? */
function isRemovedBy(
  table: PodTable,
  removalName: string,
  permanent: Permanent,
): boolean {
  return hitWithRemoval(
    table,
    GALE,
    removalName,
    SISAY,
    permanent,
    ANSWERS[removalName],
  );
}

const namesOf = (cards: C.CardDef[]) => cards.map((card) => card.name);

export function runAnswerCardTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const table = newTable(allDecks, ['Deflecting Swat'], []);
    const sisay = table.games[SISAY];
    const commander = putOnBattlefield(sisay, sisay.commanderNames[0]);
    const removed = isRemovedBy(table, 'Swords to Plowshares', commander);
    check(
      'Deflecting Swat: free with our commander out, the removal is wasted',
      [removed, namesOf(sisay.graveyard), sisay.creatures().length],
      [false, ['Deflecting Swat'], 1],
    );
  }
  {
    const table = newTable(allDecks, ['Deflecting Swat'], ['Mountain']);
    const sisay = table.games[SISAY];
    const rhysticStudy = putOnBattlefield(sisay, 'Rhystic Study');
    check(
      'Deflecting Swat: no commander and one land, so {2}{R} is not paid',
      isRemovedBy(table, 'Abrupt Decay', rhysticStudy),
      true,
    );
  }
  {
    const lands = ['Mountain', 'Forest', 'Forest'];
    const table = newTable(allDecks, ['Deflecting Swat'], lands);
    const sisay = table.games[SISAY];
    const rhysticStudy = putOnBattlefield(sisay, 'Rhystic Study');
    check(
      'Deflecting Swat: {2}{R} protects a noncreature permanent too',
      [
        isRemovedBy(table, 'Abrupt Decay', rhysticStudy),
        namesOf(sisay.graveyard),
      ],
      [false, ['Deflecting Swat']],
    );
  }
  {
    const table = newTable(allDecks, ['Redirect Lightning'], ['Mountain']);
    const sisay = table.games[SISAY];
    sisay.myLife = 40;
    const elves = putOnBattlefield(sisay, 'Llanowar Elves');
    check(
      'Redirect Lightning: {R} and 5 life',
      [isRemovedBy(table, 'Swords to Plowshares', elves), sisay.myLife],
      [false, 35],
    );
  }
  {
    const lands = ['Mountain', 'Forest', 'Forest'];
    const table = newTable(allDecks, ['Redirect Lightning'], lands);
    const sisay = table.games[SISAY];
    sisay.myLife = 12;
    const elves = putOnBattlefield(sisay, 'Llanowar Elves');
    check(
      'Redirect Lightning: low on life, {2}{R} instead',
      [isRemovedBy(table, 'Swords to Plowshares', elves), sisay.myLife],
      [false, 12],
    );
  }
  {
    const table = newTable(allDecks, ['Snapback', 'Brainstorm'], []);
    const sisay = table.games[SISAY];
    const canCast = sisay.canCastAnswer(C.get('Snapback'));
    const snapback = sisay.hand[0];
    sisay.podCast(snapback);
    check(
      'Snapback: cast with no mana by exiling a blue card',
      [canCast, namesOf(sisay.exile), namesOf(sisay.graveyard)],
      [true, ['Brainstorm'], ['Snapback']],
    );
  }
  {
    const table = newTable(allDecks, [], []);
    const sisay = table.games[SISAY];
    const solRing = putOnBattlefield(sisay, 'Sol Ring');
    isRemovedBy(table, 'Cyclonic Rift', solRing);
    check(
      "Cyclonic Rift: the permanent goes back to its owner's hand",
      [sisay.battlefield.length, namesOf(sisay.hand)],
      [0, ['Sol Ring']],
    );
  }
  {
    const table = newTable(allDecks, [], []);
    const sisay = table.games[SISAY];
    const confluence = ANSWERS['Eldrazi Confluence'];
    const elves = putOnBattlefield(sisay, 'Llanowar Elves');
    const altisaur = putOnBattlefield(sisay, 'Apex Altisaur');
    check(
      'Eldrazi Confluence: toughness 9 or less only',
      [
        sisay.podCanTarget(elves, confluence),
        sisay.podCanTarget(altisaur, confluence),
      ],
      [true, false],
    );
  }
  {
    const table = newTable(allDecks, [], []);
    const sisay = table.games[SISAY];
    const cavern = putOnBattlefield(sisay, 'Cavern of Souls');
    const commander = C.get(sisay.commanderNames[0]);
    const elves = C.get('Llanowar Elves');
    const tappedForElves = tapCavernOfSoulsFor(sisay, elves);
    const tappedForCommander = tapCavernOfSoulsFor(sisay, commander);
    check(
      "Cavern of Souls: our commander's type (Human) can't be countered, an Elf can",
      [
        sisay.commandersCreatureType(),
        tappedForElves,
        tappedForCommander,
        cavern.tapped,
        isOurSpellUncounterable(sisay, commander),
        isOurSpellUncounterable(sisay, elves),
      ],
      ['Human', false, true, true, true, false],
    );
  }
  {
    const table = newTable(allDecks, ['Deflecting Swat'], []);
    const sisay = table.games[SISAY];
    putOnBattlefield(sisay, sisay.commanderNames[0]);
    const counterspell = ANSWERS['Force of Will'];
    const removal = ANSWERS['Swords to Plowshares'];
    check(
      'Deflecting Swat turns a lone counterspell, not a counterspell with removal also standing',
      [
        sisay.podCanTurnEveryCounterspell([counterspell]),
        sisay.podCanTurnEveryCounterspell([counterspell, removal]),
        sisay.podCanTurnEveryCounterspell([counterspell, counterspell]),
        sisay.podTurnCounterspell(counterspell),
      ],
      [true, false, false, 'Deflecting Swat'],
    );
  }
  {
    const spec = podSpec(
      allDecks,
      ['witherbloom', 'sisay', 'gale', 'meren'],
      17,
      {},
    );
    const table = seatPlayers(allDecks, spec, 1, false);
    const [witherbloom, sisay] = [table.games[0], table.games[1]];
    const chatterfang = C.get('Chatterfang, Squirrel General');
    sisay.library = [
      chatterfang,
      ...sisay.library.filter((card) => card !== chatterfang),
    ];
    table.startTurnLog(0);
    table.refreshView(0);
    const grasp = C.get("Praetor's Grasp");
    rulesOf(grasp)!.resolve!(witherbloom, grasp, {
      fromGraveyard: false,
      mode: null,
    });
    check(
      "Praetor's Grasp: Sisay's Chatterfang leaves its library for its exile, playable by Witherbloom",
      [
        sisay.library.includes(chatterfang),
        sisay.exile.includes(chatterfang),
        witherbloom.playableExile.some((entry) => entry.card === chatterfang),
      ],
      [false, true, true],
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
    `${isGood ? 'OK ' : 'BAD'} cEDH answer cards (Swat, Redirect Lightning, Snapback, Rift, Confluence, Cavern): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
