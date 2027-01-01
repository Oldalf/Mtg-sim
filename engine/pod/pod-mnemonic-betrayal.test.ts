/**
 * Checks of Mnemonic Betrayal in a pod (engine/card-rules/mnemonic-betrayal.ts): it exiles the opponents' graveyards
 * onto our playable exile, exiles itself, the cards can be cast, and those left go back at the end step.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck } from '../run/runner';
import { castMnemonicBetrayalIfWorthIt } from '../card-rules/mnemonic-betrayal';
import { podSpec, seatPlayers } from './pod';
import { PodTable } from './pod-table';
import { collectChecks } from '../testing/checks';
import { putOnBattlefield } from '../testing/test-games';

const BLUE_FARM_SEAT = 0;
const BETRAYAL = 'Mnemonic Betrayal';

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
  const { check, report } = collectChecks();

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
      'Mnemonic Betrayal: cast for Sol Ring; the graveyard goes to its owner exile and onto our playable exile; it exiles itself',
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
    const table = tableWithGraveyard(allDecks, [
      'Lightning Bolt',
      'Gitaxian Probe',
      'Fellwar Stone',
      'Force of Will',
    ]);
    const blueFarm = table.games[BLUE_FARM_SEAT];
    castMnemonicBetrayalIfWorthIt(blueFarm);
    check(
      'Mnemonic Betrayal: not cast for cheap spells with no value piece among them',
      names(blueFarm.hand),
      [BETRAYAL],
    );
  }
  {
    const table = tableWithGraveyard(allDecks, ['Demonic Tutor']);
    const blueFarm = table.games[BLUE_FARM_SEAT];
    castMnemonicBetrayalIfWorthIt(blueFarm);
    check('Mnemonic Betrayal: cast for a tutor', names(blueFarm.hand), []);
  }
  {
    // (the first opponent is Kefka's deck: it plays the Breach loop)
    const table = tableWithGraveyard(allDecks, ["Lion's Eye Diamond"]);
    const blueFarm = table.games[BLUE_FARM_SEAT];
    castMnemonicBetrayalIfWorthIt(blueFarm);
    const breachGone = tableWithGraveyard(allDecks, [
      "Lion's Eye Diamond",
      'Underworld Breach',
    ]).games[BLUE_FARM_SEAT];
    castMnemonicBetrayalIfWorthIt(breachGone);
    check(
      "Mnemonic Betrayal: cast to take Lion's Eye Diamond from a Breach deck, not once its Breach is in the graveyard",
      [names(blueFarm.hand), names(breachGone.hand)],
      [[], [BETRAYAL]],
    );
  }

  return report('Mnemonic Betrayal in a pod');
}
