import { Component, computed, input } from '@angular/core';
import type { HandsReport } from '../../../../../api-types';
import { ResultsTable } from '../../shared/results-table/results-table';
import {
  bestCardsTable,
  handFeatureTable,
  landCountTable,
  worstCardsTable,
} from './hands-tables';

/** The result of a `--hands` run: how opening hands do, by lands, by what is in them and by card. */
@Component({
  selector: 'app-hands-result',
  imports: [ResultsTable],
  template: `
    <p class="note">
      {{ report().gameCount }} raw opening sevens, no mulligans. Average turn is
      the turn the game is won (no win by turn
      {{ report().noWinTurn - 1 }} counts as {{ report().noWinTurn }}): lower is
      better.
    </p>
    <app-results-table
      labelHeading="Lands in the 7"
      [columns]="landCounts().columns"
      [rows]="landCounts().rows"
    />
    <h2>Among hands with 2-5 lands</h2>
    <p class="note">A difference under about 0.1 turns is noise.</p>
    <app-results-table
      labelHeading="The hand has"
      [columns]="features().columns"
      [rows]="features().rows"
    />
    @if (report().cardsInOpeningHand.length > 0) {
      <h2>Cards that help most in the opening 7</h2>
      <app-results-table
        labelHeading="Card"
        [columns]="bestCards().columns"
        [rows]="bestCards().rows"
      />
      <h2>Cards that help least</h2>
      <app-results-table
        labelHeading="Card"
        [columns]="worstCards().columns"
        [rows]="worstCards().rows"
      />
    } @else {
      <p class="note">
        Too few hands to judge single cards: try more games (about 8,000).
      </p>
    }
  `,
  styles: `
    h2 {
      font: var(--mat-sys-title-medium);
      margin: 24px 0 4px;
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class HandsResult {
  readonly report = input.required<HandsReport>();

  protected readonly landCounts = computed(() => landCountTable(this.report()));
  protected readonly features = computed(() => handFeatureTable(this.report()));
  protected readonly bestCards = computed(() => bestCardsTable(this.report()));
  protected readonly worstCards = computed(() =>
    worstCardsTable(this.report()),
  );
}
