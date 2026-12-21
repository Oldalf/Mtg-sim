import { booleanAttribute, Component, computed, input } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { CardNameZoom } from '../card-zoom/card-name-zoom';

/** A column of numbers: its heading and its unit (the same shape as a measure of DiagReport). */
export interface ResultColumn {
  label: string;
  /** 'gain' and 'points' always show their sign (turns sooner, percentage points more); 'count' is a whole number. */
  unit: '%' | 'turn' | 'n' | 'gain' | 'points' | 'count';
}

/** A row: its label and one value per column (null = none, shown as a dash). */
export interface ResultRow {
  label: string;
  values: (number | null)[];
}

/** A cell as it is shown: the value, and its difference to the first row when that is asked for. */
interface ShownCell {
  value: string;
  difference: string | null;
  isBeyondNoise: boolean;
}

interface ShownRow {
  label: string;
  cells: ShownCell[];
}

/**
 * A table of results: a row per list (or deck), a column per number. With `compareToFirst`, the rows after the first
 * also show their difference to it, muted when it is within the noise (as the command line's comparison does).
 */
@Component({
  selector: 'app-results-table',
  imports: [MatTableModule, CardNameZoom],
  templateUrl: './results-table.html',
  styleUrl: './results-table.scss',
})
export class ResultsTable {
  readonly columns = input.required<ResultColumn[]>();
  readonly rows = input.required<ResultRow[]>();
  /** The heading of the label column. */
  readonly labelHeading = input('');
  readonly compareToFirst = input(false);
  /** The labels are card names: hovering one shows the card's image. */
  readonly labelsAreCards = input(false, { transform: booleanAttribute });
  /** Differences up to this many points (of a % column) count as noise. */
  readonly noisePoints = input(0);

  protected readonly columnIds = computed(() => [
    'label',
    ...this.columns().map((_column, index) => `value${index}`),
  ]);

  protected readonly shownRows = computed<ShownRow[]>(() => {
    const columns = this.columns();
    const [baseRow] = this.rows();
    return this.rows().map((row, rowIndex) => ({
      label: row.label,
      cells: columns.map((column, columnIndex) => {
        const value = row.values[columnIndex];
        const baseValue = baseRow.values[columnIndex];
        const hasDifference =
          this.compareToFirst() &&
          rowIndex > 0 &&
          value !== null &&
          baseValue !== null;
        const difference = hasDifference ? value - baseValue : 0;
        return {
          value: formatResult(value, column.unit),
          difference: hasDifference
            ? formatDifference(difference, column.unit)
            : null,
          isBeyondNoise:
            column.unit !== '%' || Math.abs(difference) > this.noisePoints(),
        };
      }),
    }));
  });
}

/** Percentages and points with one decimal, turns with two (as the command line prints them). */
export function formatResult(
  value: number | null,
  unit: ResultColumn['unit'],
): string {
  if (value === null || Number.isNaN(value)) return '–';
  if (unit === '%') return `${value.toFixed(1)}%`;
  if (unit === 'count') return value.toFixed(0);
  if (unit === 'gain') return formatSigned(value, 2);
  if (unit === 'points') return formatSigned(value, 1);
  return value.toFixed(2);
}

function formatSigned(value: number, decimals: number): string {
  return (value >= 0 ? '+' : '') + value.toFixed(decimals);
}

function formatDifference(
  difference: number,
  unit: ResultColumn['unit'],
): string {
  return formatSigned(difference, unit === '%' ? 1 : 2);
}
