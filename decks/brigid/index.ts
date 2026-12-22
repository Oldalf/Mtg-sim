/** Brigid, Clachan's Heart (cEDH, a friend's deck): a pod-only deck (see PLAN.md). */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { DiagRow } from '../../engine/run/runner';
import { percentOf } from '../../engine/tools/diag-metrics';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { BrigidGame } from './game';
import { runBrigidTests } from './tests/brigid.test';

export const deck = {
  name: 'brigid',
  dir: path.join(ROOT, 'decks', 'brigid'),
  defaultList: 'decklist.txt',
  tests: runBrigidTests,
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: BrigidGame,
  metrics: [
    ['Win (all 3 dead)', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [6, 8, 10],
  diagMetrics: [
    ...[5, 7, 10].map((turn) => ({
      label: `Endless mana by turn ${turn} (%)`,
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(
          rows,
          (row) => row.endlessMana !== null && row.endlessMana <= turn,
        ),
    })),
    {
      label: 'Won with the Ballista (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) => percentOf(rows, (row) => row.combo === 1),
    },
  ],
};
