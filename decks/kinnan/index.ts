/** Kinnan, Bonder Prodigy (a friend's cEDH deck, pod-only): dorks and Kinnan's mana, then the Deadeye Navigator and
 *  Great Oak Guardian loop. See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { DiagRow } from '../../engine/run/runner';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { KinnanGame } from './game';
import { runKinnanTests } from './tests/kinnan.test';

export const deck = {
  name: 'kinnan',
  dir: path.join(ROOT, 'decks', 'kinnan'),
  defaultList: 'decklist.txt',
  tests: runKinnanTests,
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: KinnanGame,
  metrics: [
    ['Win (all 3 dead)', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [5, 6, 8, 10],
  diagMetrics: [
    {
      label: 'Won with the Deadeye Navigator and Great Oak loop (% of wins)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) => {
        const wins = rows.filter((row) => row.win !== null);
        return wins.length
          ? (100 * wins.filter((row) => row.loop === 1).length) / wins.length
          : 0;
      },
    },
  ],
};
