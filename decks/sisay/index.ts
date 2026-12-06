/** Sisay, Weatherlight Captain (cEDH, five colours): fetches legends with Sisay until it has endless mana, then
 *  Mount Doom over and over. See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { DiagRow } from '../../engine/run/runner';
import { percentOf, winByTurnMetrics } from '../../engine/tools/diag-metrics';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { SisayGame } from './game';
import { runSisayTests } from './tests/sisay.test';

/** A game with no win by turn 10 counts as turn 11. */
const win = (row: DiagRow) => (row.win ?? 11) as number;

export const deck = {
  name: 'sisay',
  dir: path.join(ROOT, 'decks', 'sisay'),
  defaultList: 'decklist.txt',
  tests: runSisayTests,
  regress: { lists: ['decklist.txt'] },
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  podCfg: (players: number) => ({ win_dead: players - 1 }),
  Game: SisayGame,
  metrics: [
    ['Win', 'win'],
    ['Win holding a counterspell', 'win+counter'],
  ] as [[string, string], [string, string]],
  compareTurns: [6, 7, 8, 10],
  // counterspells, removal and protection do nothing against goldfish opponents
  rankProtect: {
    sections: ['counters', 'removal', 'protection'],
    except: [] as string[],
  },
  rankTurn: 8,
  diagMetrics: [
    ...winByTurnMetrics([6, 7, 8, 9, 10], win),
    {
      label: 'Won by the Mount Doom loop (%)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) => percentOf(rows, (row) => row.loop === 1),
    },
    {
      label: 'Won holding a counterspell we could cast (%)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) => percentOf(rows, (row) => row.backup === 1),
    },
    {
      label: 'Slow tail: turn the 90th-percentile game wins',
      unit: 'turn' as const,
      measure: (rows: DiagRow[]) =>
        rows.map(win).sort((first, second) => first - second)[
          Math.floor(rows.length * 0.9)
        ],
    },
  ],
};
