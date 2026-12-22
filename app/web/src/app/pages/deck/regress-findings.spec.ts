import { describe, expect, it } from 'vitest';
import type { RegressReport } from '../../../../../api-types';
import { regressFindings } from './regress-findings';

const identical: RegressReport = {
  kind: 'regress',
  deck: 'meren',
  seedCount: 600,
  hasBaseline: true,
  lists: [{ list: 'decklist.txt', seedCount: 600, differingSeeds: [] }],
  logs: [{ file: 'game1.txt', isSame: true }],
  areTestsSame: true,
  killMissSeeds: [],
  isIdentical: true,
};

describe('regressFindings', () => {
  it('finds nothing in an identical check', () => {
    expect(regressFindings(identical)).toEqual([]);
  });

  it('names each list, log and test that differs, and the kill misses', () => {
    const findings = regressFindings({
      ...identical,
      lists: [
        {
          list: 'decklist.txt',
          seedCount: 600,
          differingSeeds: [3, 17],
        },
      ],
      logs: [{ file: 'game1.txt', isSame: false }],
      areTestsSame: false,
      killMissSeeds: [5],
      isIdentical: false,
    });
    expect(findings).toEqual([
      'decklist.txt: 2 of 600 seeds differ (first: 3, 17)',
      'The analysis of log game1.txt differs',
      "The kill-finder tests' output differs",
      '1 seeds with a kill miss (a kill line found but not played for real; first: 5)',
    ]);
  });

  it('says when there is no baseline to compare with', () => {
    expect(
      regressFindings({ ...identical, hasBaseline: false, isIdentical: false }),
    ).toEqual([
      'meren has no baseline yet: record one to compare later checks with it.',
    ]);
  });
});
