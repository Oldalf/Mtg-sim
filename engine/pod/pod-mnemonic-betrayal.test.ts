/**
 * Checks of Mnemonic Betrayal in a pod (engine/card-rules/mnemonic-betrayal.ts): it exiles the opponents' graveyards
 * onto our playable exile, exiles itself, the cards can be cast, and those left go back at the end step.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Game } from '../game/game';
import { Permanent } from '../game/game-types';
import { Deck } from '../run/runner';
import { castMnemonicBetrayalIfWorthIt } from '../card-rules/mnemonic-betrayal';
import { podSpec, seatPlayers } from './pod';
import { PodTable } from './pod-table';

const BLUE_FARM_SEAT = 0;
const BETRAYAL = 'Mnemonic Betrayal';

function putOnBattlefield(game: Game<unknown>, cardName: string): Permanent {
  const card = C.get(cardName);
  const permanent = new Permanent(card, card.land);
  permanent.sick = false;
  game.putOntoBattlefield(permanent);
  return permanent;
}

/** Blue Farm's turn with seven Underground Seas and Mnemonic Betrayal in hand; the first opponent's graveyard holds
 *  these cards, the others' are empty. */
function tableWithGraveyard(
  allDecks: Record<string, Deck>,
  graveyard: string[],
): PodTable {
  const spec = podSpec(
    allDecks,
    ['bluefarm', 'kefka', 'etali', 'sisay'],
    5,
    {},
  );
  const table = seatPlayers(allDecks, spec, 1, false);
  table.startTurnLog(BLUE_FARM_SEAT);
  const blueFarm = table.games[BLUE_FARM_SEAT];
  blueFarm.battlefield = [];
  for (let i = 0; i < 7; i++) putOnBattlefield(blueFarm, 'Underground Sea');
  blueFarm.hand = [C.get(BETRAYAL)];
  for (let seat = 1; seat < table.games.length; seat++)
    table.games[seat].graveyard = [];
  table.games[1].graveyard = graveyard.map((name) => C.get(name));
  table.refreshView(BLUE_FARM_SEAT);
  return table;
}

const names = (cards: readonly C.CardDef[]) => cards.map((card) => card.name);

export function runMnemonicBetrayalTests(
  allDecks: Record<string, Deck>,
): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);

  {
    const table = tableWithGraveyard(allDecks, [
      'Sol Ring',
      'Arcane Signet',
      'Fellwar Stone',
    ]);
    const blueFarm = table.games[BLUE_FARM_SEAT];
    const opponent = table.games[1];
    castMnemonicBetrayalIfWorthIt(blueFarm);
    check(
      'Mnemonic Betrayal: three spells to steal, cast; the graveyard goes to its owner exile and onto our playable exile; it exiles itself',
      [
        names(opponent.graveyard),
        names(opponent.exile),
        blueFarm.playableExile.map((entry) => entry.card.name),
        names(blueFarm.exile),
      ],
      [
        [],
        ['Sol Ring', 'Arcane Signet', 'Fellwar Stone'],
        ['Sol Ring', 'Arcane Signet', 'Fellwar Stone'],
        [BETRAYAL],
      ],
    );
    const solRing = blueFarm.playableExile.find(
      (entry) => entry.card.name === 'Sol Ring',
    )!;
    blueFarm.playFromPlayableExile(solRing);
    blueFarm.endStepTriggersOfTheGame();
    check(
      'Mnemonic Betrayal: a stolen Sol Ring is cast; at the end step the two left go back to their owner graveyard',
      [
        blueFarm.isOnBattlefield('Sol Ring'),
        names(opponent.graveyard),
        blueFarm.playableExile.length,
      ],
      [true, ['Arcane Signet', 'Fellwar Stone'], 0],
    );
  }
  {
    const table = tableWithGraveyard(allDecks, ['Sol Ring', 'Force of Will']);
    const blueFarm = table.games[BLUE_FARM_SEAT];
    castMnemonicBetrayalIfWorthIt(blueFarm);
    check(
      'Mnemonic Betrayal: not cast for one spell (a counterspell does not count)',
      names(blueFarm.hand),
      [BETRAYAL],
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
    `${isGood ? 'OK ' : 'BAD'} Mnemonic Betrayal in a pod: ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
