/** Witherbloom, the Balancer (Pontus's cEDH deck, Golgari): creatures, then the Corpse Dance and Soultrader loops.
 *  See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { DiagRow } from '../../engine/run/runner';
import { averageOf, percentOf } from '../../engine/tools/diag-metrics';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { WitherbloomGame } from './game';
import { runWitherbloomTests } from './tests/witherbloom.test';

export const deck = {
  name: 'witherbloom',
  dir: path.join(ROOT, 'decks', 'witherbloom'),
  defaultList: 'decklist.txt',
  tests: runWitherbloomTests,
  regress: { lists: ['decklist.txt'] },
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead
  podCfg: (players: number) => ({ win_dead: players - 1 }),
  Game: WitherbloomGame,
  metrics: [
    ['Win (all 3 dead)', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [5, 6, 8, 10],
  diagMetrics: [
    {
      label: 'Won by combat or burn, no loop (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(rows, (row) => row.win !== null && row.loop === 0),
    },
    ...(
      [
        'squirrels',
        'dance',
        'swarm',
        'razaketh',
        'broodlord',
        'entomb',
        'dirge',
        'tutor',
      ] as const
    ).map((line) => ({
      label: `Won with the ${line} loop (% of games)`,
      unit: '%' as const,
      measure: (rows: DiagRow[]) => percentOf(rows, (row) => row[line] === 1),
    })),
    {
      label: 'Razaketh searched (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(rows, (row) => (row.razakethTutors as number) > 0),
    },
    {
      label: 'Won after Razaketh searched (% of games)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) =>
        percentOf(
          rows,
          (row) => row.win !== null && (row.razakethTutors as number) > 0,
        ),
    },
    {
      label: 'Razaketh searches (average a game)',
      unit: 'n' as const,
      measure: (rows: DiagRow[]) =>
        averageOf(rows, (row) => row.razakethTutors as number),
    },
  ],
};
