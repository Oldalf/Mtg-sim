import { describe, expect, it } from 'vitest';
import type { PodRankReport } from '../../../../../api-types';
import { podRankTable } from './pod-rank-tables';

const rank: PodRankReport = {
  deck: 'meren',
  lists: ['decklist.txt', 'proposed.txt'],
  gameCount: 400,
  rows: [
    {
      card: 'Sol Ring',
      betterPoints: 4.5,
      winWithPercent: 30,
      winWithoutPercent: 25.5,
      seenPercent: 40,
      isInOneListOnly: false,
    },
    {
      card: 'Skullclamp',
      betterPoints: -1,
      winWithPercent: 24,
      winWithoutPercent: 25,
      seenPercent: 35,
      isInOneListOnly: true,
    },
  ],
  counts: [],
};

describe('podRankTable', () => {
  it('shows each judged card in the order given, with its four numbers', () => {
    const table = podRankTable(rank);
    expect(table.columns.map((column) => column.unit)).toEqual([
      'points',
      '%',
      '%',
      '%',
    ]);
    expect(table.rows[0]).toEqual({
      label: 'Sol Ring',
      values: [4.5, 30, 25.5, 40],
    });
  });

  it('marks a card that is in only one of the merged lists', () => {
    expect(podRankTable(rank).rows[1].label).toBe('Skullclamp (one list)');
  });
});
