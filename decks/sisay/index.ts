/** Sisay, Weatherlight Captain (cEDH, five colours): fetches legends with Sisay until it has endless mana, then
 *  Mount Doom over and over, or the Deadpool draw-out under a Silence effect. See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { DiagRow } from '../../engine/run/runner';
import { cedhMetrics, winByTurnMetrics } from '../../engine/tools/diag-metrics';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { SisayGame } from './game';
import { runSisayTests } from './tests/sisay.test';

/** A game with no win by turn 10 counts as turn 11. */
const win = (row: DiagRow) => (row.win ?? 11) as number;

export const deck = {
  name: 'sisay',
  dir: path.join(ROOT, 'decks', 'sisay'),
  defaultList: 'lists/pontus_mixed.txt',
  tests: runSisayTests,
  regress: { lists: ['lists/pontus_mixed.txt', 'decklist.txt'] },
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: SisayGame,
  metrics: [
    ['Win', 'win'],
    ['Win protected (Teferi or a counterspell)', 'win+counter'],
  ] as [[string, string], [string, string]],
  compareTurns: [6, 7, 8, 10],
  // counterspells, removal and protection do nothing against goldfish opponents
  rankProtect: {
    sections: ['counters', 'removal', 'protection'],
    // (it sits on Redirect Lightning's line in lists/swaney_new.txt, under Protection)
    except: ['Eldritch Evolution'],
  },
  rankTurn: 8,
  cedhMeasures: true,
  diagMetrics: [
    ...winByTurnMetrics([6, 7, 8, 9, 10], win),
    // the main combo: a loop, Mount Doom or the Deadpool draw-out (diag "loop")
    ...cedhMetrics({
      winTurnOf: win,
      protectedByTurns: [8, 10],
      heldUpOnTurns: [2, 4, 6],
      mainComboField: 'loop',
    }),
    {
      label: 'Won with the Deadpool draw-out (% of wins)',
      unit: '%' as const,
      measure: (rows: DiagRow[]) => {
        const wins = rows.filter((row) => row.win !== null);
        return wins.length
          ? (100 * wins.filter((row) => row.drawOut === 1).length) / wins.length
          : 0;
      },
    },
    {
      label: "Won after Katilda's endless counters (% of wins)",
      unit: '%' as const,
      measure: (rows: DiagRow[]) => {
        const wins = rows.filter((row) => row.win !== null);
        return wins.length
          ? (100 * wins.filter((row) => row.counters === 1).length) /
              wins.length
          : 0;
      },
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
