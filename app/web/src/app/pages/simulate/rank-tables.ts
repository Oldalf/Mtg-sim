/**
 * A rank report as the columns and rows of a results table: what the command line prints
 * (engine/tools/ranking.ts: printRankReport), as data for the page.
 */
import type { RankReport, RankRow } from '../../../../../api-types';
import type { ShownTable } from './report-tables';

/** The cards of `rows` (the judged or the not judged ones of the report), best first. */
export function rankTable(report: RankReport, rows: RankRow[]): ShownTable {
  return {
    columns: [
      { label: 'Turns sooner', unit: 'gain' },
      { label: `Win by T${report.rankTurn}, points more`, unit: 'points' },
      { label: 'Seen in', unit: '%' },
    ],
    rows: rows.map((row) => ({
      label: row.card,
      values: [row.turnsSooner, row.winByRankTurnPointsMore, row.seenPercent],
    })),
  };
}
