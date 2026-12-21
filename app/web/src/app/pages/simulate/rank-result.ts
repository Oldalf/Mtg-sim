import { Component, computed, input } from '@angular/core';
import type { RankReport } from '../../../../../api-types';
import { ResultsTable } from '../../shared/results-table/results-table';
import { rankTable } from './rank-tables';

/** The result of a `--rank` run: the cards by how much sooner the deck wins having seen them early. */
@Component({
  selector: 'app-rank-result',
  imports: [ResultsTable],
  template: `
    <p class="note">
      {{ report().gameCount }} games. How much sooner the average game wins when
      the card was seen by turn 4 (no win by turn {{ report().maxTurn }} counts
      as turn {{ report().maxTurn + 1 }}). Noise is about ±0.08 turns and ±3
      points. This shows correlation, not proof: test a low-ranked card with a
      cut test before cutting it. A card is compared with the cards drawn
      instead of it, not with a land: one as good as a land ranks below 0 (lands
      rank above 0). It cannot see what a goldfish game cannot (interaction,
      answers), nor a card that wins only with others later than turn 4.
    </p>
    <app-results-table
      labelHeading="Card"
      labelsAreCards
      [columns]="judged().columns"
      [rows]="judged().rows"
    />
    @if (report().notJudged.length > 0) {
      <h2>Not judged</h2>
      <p class="note">
        {{ report().notJudgedSections.join(' / ') }}: interaction does nothing
        against goldfish opponents, like counterspells. Keep or cut these on
        judgement.
      </p>
      <app-results-table
        labelHeading="Card"
        labelsAreCards
        [columns]="notJudged().columns"
        [rows]="notJudged().rows"
      />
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
export class RankResult {
  readonly report = input.required<RankReport>();

  protected readonly judged = computed(() =>
    rankTable(this.report(), this.report().rows),
  );
  protected readonly notJudged = computed(() =>
    rankTable(this.report(), this.report().notJudged),
  );
}
