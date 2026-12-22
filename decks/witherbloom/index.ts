/** Witherbloom, the Balancer (Pontus's cEDH deck, Golgari): creatures, then the Corpse Dance and Soultrader loops.
 *  See PLAN.md. */
import * as path from 'path';
import { ROOT } from '../../engine/cards/cards';
import { DiagRow } from '../../engine/run/runner';
import { averageOf, percentOf } from '../../engine/tools/diag-metrics';
import { CFG, SETTING_DESCRIPTIONS } from './config';
import { WitherbloomGame } from './game';
import { FAST_MANA, LOOP_PIECES, MANA_CREATURES, SEARCHES } from './mulligan';
import { CardDef, landMakes } from '../../engine/cards/cards';
import { runWitherbloomTests } from './tests/witherbloom.test';

/** How many cards of the hand are in the list. */
const countIn = (hand: CardDef[], names: string[]) =>
  hand.filter((card) => names.includes(card.name)).length;

export const deck = {
  name: 'witherbloom',
  dir: path.join(ROOT, 'decks', 'witherbloom'),
  defaultList: 'decklist.txt',
  tests: runWitherbloomTests,
  regress: { lists: ['decklist.txt'] },
  config: CFG,
  settingDescriptions: SETTING_DESCRIPTIONS,
  // a pod: every other player must be dead
  podConfig: (players: number) => ({ win_dead: players - 1 }),
  Game: WitherbloomGame,
  metrics: [
    ['Win (all 3 dead)', 'win'],
    ['First opponent dead', '1st dead'],
  ] as [[string, string], [string, string]],
  compareTurns: [5, 6, 8, 10],
  handFeatures: [
    {
      label: 'a mana creature',
      matches: (hand: CardDef[]) => countIn(hand, MANA_CREATURES) >= 1,
    },
    {
      label: 'two or more fast mana (creatures, rocks)',
      matches: (hand: CardDef[]) => countIn(hand, FAST_MANA) >= 2,
    },
    {
      label: 'a search',
      matches: (hand: CardDef[]) => countIn(hand, SEARCHES) >= 1,
    },
    {
      label: 'a loop piece',
      matches: (hand: CardDef[]) => countIn(hand, LOOP_PIECES) >= 1,
    },
    {
      label: 'a search or a loop piece',
      matches: (hand: CardDef[]) =>
        countIn(hand, [...SEARCHES, ...LOOP_PIECES]) >= 1,
    },
    {
      label: 'a black and a green source',
      matches: (hand: CardDef[]) =>
        ['B', 'G'].every((colour) =>
          hand.some((card) => landMakes(card, colour)),
        ),
    },
  ],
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
