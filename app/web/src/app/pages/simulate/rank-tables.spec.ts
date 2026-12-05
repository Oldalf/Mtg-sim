import type { RankReport } from '../../../../../api-types';
import { formatResult } from '../../shared/results-table/results-table';
import { rankTable } from './rank-tables';

const REPORT: RankReport = {
  kind: 'rank',
  gameCount: 1000,
  maxTurn: 8,
  rankTurn: 7,
  rows: [
    {
      card: 'Sol Ring',
      turnsSooner: 0.5,
      winByRankTurnPointsMore: 20,
      seenPercent: 12,
    },
  ],
  notJudged: [],
  notJudgedSections: [],
};

describe('rankTable', () => {
  it('has a row per card with its numbers in the order of the columns', () => {
    const table = rankTable(REPORT, REPORT.rows);
    expect(table.columns.map((column) => column.label)).toEqual([
      'Turns sooner',
      'Win by T7, points more',
      'Seen in',
    ]);
    expect(table.rows).toEqual([{ label: 'Sol Ring', values: [0.5, 20, 12] }]);
  });

  it('shows gains and points with their sign', () => {
    expect(formatResult(0.5, 'gain')).toBe('+0.50');
    expect(formatResult(-3.25, 'points')).toBe('-3.3');
    expect(formatResult(412, 'count')).toBe('412');
    expect(formatResult(null, 'gain')).toBe('–');
  });
});
