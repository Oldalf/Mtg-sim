/**
 * A pod rank report as the columns and rows of a results table: what the command line prints
 * (engine/pod/pod-rank.ts: printRanking), as data for the page.
 */
import type { PodRankReport } from '../../../../../api-types';
import type { ShownTable } from '../simulate/report-tables';

/** The judged cards, best first; a card in only one of merged lists says so. */
export function podRankTable(rank: PodRankReport): ShownTable {
  return {
    columns: [
      { label: 'Better, points', unit: 'points' },
      { label: 'Win with', unit: '%' },
      { label: 'Without', unit: '%' },
      { label: 'Seen in', unit: '%' },
    ],
    rows: rank.rows.map((row) => ({
      label: row.card + (row.isInOneListOnly ? ' (one list)' : ''),
      values: [
        row.betterPoints,
        row.winWithPercent,
        row.winWithoutPercent,
        row.seenPercent,
      ],
    })),
  };
}
