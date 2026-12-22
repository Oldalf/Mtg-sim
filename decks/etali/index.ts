/** Etali, Primal Conqueror (cEDH, a friend's pod-only deck): see PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { DiagRow } from '../../engine/run/runner';
import { averageOf, percentOf } from '../../engine/tools/diag-metrics';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { EtaliGame } from './game';
import { runEtaliTests } from './tests/etali.test';
import { runEtaliLineTests } from './tests/etali-line.test';

export const deck = {
  name: 'etali',
  dir: path.join(ROOT, 'decks', 'etali'),
  defaultList: 'decklist.txt',
  tests: () => {
    const deckTestsPass = runEtaliTests();
    return runEtaliLineTests() && deckTestsPass;
  },
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: EtaliGame,
  metrics: [
    ['Win (all 3 dead)', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [4, 6, 8, 10],
  diagMetrics: [
    ...[2, 3, 4, 6].map((turn) => ({
      label: `Etali cast by turn ${turn} (%)`,
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(
          rows,
          (row) => row.etaliTurn !== null && (row.etaliTurn as number) <= turn,
        ),
    })),
    {
      label: 'Won with the Food Chain loop (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) => percentOf(rows, (row) => row.loop === 1),
    },
    {
      label: 'Won with the Dualcaster loop (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(rows, (row) => row.dualcaster === 1),
    },
    {
      label: 'The Breach and Wheel loop dug to the win (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(rows, (row) => row.breachLoop === 1),
    },
    {
      label:
        'A clone spell copied Eternal Witness for a loop piece (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(rows, (row) => row.witnessCopied === 1),
    },
    {
      label: "Opponents' cards Etali exiled for us (average per game)",
      unit: 'n' as const,
      measure: (rows: DiagRow[]) =>
        averageOf(rows, (row) => row.opponentCardsExiled ?? 0),
    },
    {
      label: "Opponents' cards we cast (average per game)",
      unit: 'n' as const,
      measure: (rows: DiagRow[]) =>
        averageOf(rows, (row) => row.opponentCardsCast ?? 0),
    },
    {
      label:
        "Opponents' cards the engine can't cast for us yet (average per game)",
      unit: 'n' as const,
      measure: (rows: DiagRow[]) =>
        averageOf(rows, (row) => row.opponentCardsNotCastableYet ?? 0),
    },
    {
      // Etali's value wins: the stolen cards and combat, no loop
      label: 'Won without a loop (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(
          rows,
          (row) => row.win !== null && row.loop === 0 && row.dualcaster === 0,
        ),
    },
  ],
};
