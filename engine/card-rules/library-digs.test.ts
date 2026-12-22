/**
 * Checks of the cards added for Brigid's deck (task 7): the digs of Duskwatch Recruiter, Beastrider Vanguard and
 * Water Tribe Rallier, Weathered Wayfarer's land, Invasion of Ikoria and Archivist of Oghma (a pod).
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { Deck } from '../run/runner';
import { podSpec, seatPlayers } from '../pod/pod';
import { newGame, putOnBattlefield } from './merged-cards.test';

type TestGame = ReturnType<typeof newGame>;

const namesOf = (cards: C.CardDef[]) => cards.map((card) => card.name);
const permanentNames = (permanents: Permanent[]) =>
  permanents.map((permanent) => permanent.card.name);
const putLands = (
  game: TestGame | Game<unknown>,
  name: string,
  count: number,
) =>
  Array.from({ length: count }, () => putOnBattlefield(game as TestGame, name));

/** A game whose library has these cards on top, in this order. */
function newGameWithTopCards(
  allDecks: Record<string, Deck>,
  topCards: string[],
): TestGame {
  const game = newGame(allDecks);
  game.library.unshift(...topCards.map((cardName) => C.get(cardName)));
  return game;
}

const GALE = 2;
const MEREN = 1;
/** A table of four decks where Gale and Meren can be told apart. */
function newTable(allDecks: Record<string, Deck>) {
  const spec = podSpec(allDecks, ['mike', 'meren', 'gale', 'aesi'], 17, {
    pod_answers: false,
  });
  const table = seatPlayers(allDecks, spec, 1, false);
  table.startTurnLog(MEREN);
  table.refreshView(MEREN);
  return table;
}

export function runLibraryDigTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const game = newGameWithTopCards(allDecks, [
      'Forest',
      'Llanowar Elves',
      'Forest',
      'Birds of Paradise',
    ]);
    putLands(game, 'Forest', 3);
    const recruiter = putOnBattlefield(game, 'Duskwatch Recruiter');
    game.activateAbility(recruiter, 'dig');
    check(
      'Duskwatch Recruiter: a creature of the top three to hand, the rest on the bottom',
      [
        namesOf(game.hand),
        game.library[0].name,
        namesOf(game.library.slice(-2)),
      ],
      [['Llanowar Elves'], 'Birds of Paradise', ['Forest', 'Forest']],
    );
  }

  {
    const game = newGame(allDecks);
    const recruiter = putOnBattlefield(game, 'Duskwatch Recruiter');
    game.upkeepTriggersOfTheGame();
    game.opponentUpkeep();
    check(
      'Duskwatch Recruiter: stays the Recruiter through upkeeps (no transform, so the dig stays)',
      recruiter.transformed,
      false,
    );
  }

  {
    const game = newGameWithTopCards(allDecks, [
      'Lightning Bolt',
      'Counterspell',
      'Sol Ring',
      'Birds of Paradise',
    ]);
    putLands(game, 'Forest', 5);
    const vanguard = putOnBattlefield(game, 'Beastrider Vanguard');
    game.activateAbility(vanguard, 'dig');
    check(
      'Beastrider Vanguard: a permanent card (not an instant) of the top three to hand',
      [namesOf(game.hand), game.library[0].name],
      [['Sol Ring'], 'Birds of Paradise'],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, [
      'Craterhoof Behemoth',
      'Sol Ring',
      'Llanowar Elves',
      'Island',
      'Birds of Paradise',
    ]);
    putLands(game, 'Plains', 5);
    const rallier = putOnBattlefield(game, 'Water Tribe Rallier');
    game.activateAbility(rallier, 'dig');
    check(
      'Water Tribe Rallier: a creature with power 3 or less from the top four (not Craterhoof)',
      [namesOf(game.hand), game.library[0].name],
      [['Llanowar Elves'], 'Birds of Paradise'],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, [
      'Duskwatch Recruiter',
      'Birds of Paradise',
      'Craterhoof Behemoth',
    ]);
    putLands(game, 'Forest', 4);
    const siege = C.get('Invasion of Ikoria');
    game.putCard(siege, 'hand');
    game.castPermanentWithX(siege, 2);
    const onBattlefield = permanentNames(game.battlefield);
    check(
      'Invasion of Ikoria: X=2 puts Birds of Paradise onto the battlefield (not the Human, not Craterhoof); 6 defense',
      [
        onBattlefield.includes('Birds of Paradise'),
        onBattlefield.includes('Duskwatch Recruiter'),
        onBattlefield.includes('Craterhoof Behemoth'),
        game.findPermanent('Invasion of Ikoria')?.counters,
      ],
      [true, false, false, 6],
    );
  }

  {
    const game = newGameWithTopCards(allDecks, ['Duskwatch Recruiter']);
    putLands(game, 'Forest', 4);
    game.putCard(C.get('Llanowar Elves'), 'graveyard');
    const siege = C.get('Invasion of Ikoria');
    game.putCard(siege, 'hand');
    game.castPermanentWithX(siege, 1);
    check(
      'Invasion of Ikoria: finds a creature in the graveyard when the library has none',
      [
        permanentNames(game.battlefield).includes('Llanowar Elves'),
        namesOf(game.graveyard),
      ],
      [true, []],
    );
  }

  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    putLands(gale, 'Plains', 1);
    const wayfarer = putOnBattlefield(gale as TestGame, 'Weathered Wayfarer');
    gale.library = [C.get('Forest'), C.get('Island')];
    putLands(meren, 'Forest', 1);
    const isUsableWithEqualLands = gale.activateAbility(wayfarer, 'fetch land');
    putLands(meren, 'Forest', 2);
    const handBefore = gale.hand.length;
    const isUsableWithFewerLands = gale.activateAbility(wayfarer, 'fetch land');
    check(
      'Weathered Wayfarer: a land to hand only while an opponent controls more lands',
      [
        isUsableWithEqualLands,
        isUsableWithFewerLands,
        gale.hand.length - handBefore,
      ],
      [false, true, 1],
    );
  }

  {
    const table = newTable(allDecks);
    const [meren, gale] = [table.games[MEREN], table.games[GALE]];
    putOnBattlefield(gale as TestGame, 'Archivist of Oghma');
    const tutored = C.get('Sol Ring');
    meren.library = [C.get('Forest'), tutored, C.get('Forest')];
    gale.library = [C.get('Island'), C.get('Island')];
    const lifeBefore = gale.myLife;
    const handBefore = gale.hand.length;
    meren.doTutor((card) => card === tutored, false);
    check(
      "Archivist of Oghma: Meren's search gives Gale 1 life and a card",
      [gale.myLife - lifeBefore, gale.hand.length - handBefore],
      [1, 1],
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
    `${isGood ? 'OK ' : 'BAD'} library digs: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
