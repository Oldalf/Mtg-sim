import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { firstValueFrom } from 'rxjs';
import type { PodRankReport } from '../../../../../api-types';
import { ApiService } from '../../core/api';
import { ResultsTable } from '../../shared/results-table/results-table';
import { podRankTable } from './pod-rank-tables';

/**
 * The pod's `--rank` of a run: the first seat's cards by its pod win rate when seen by turn 4. A single run can be
 * merged with the other pod runs in session-logs/ that ranked the same deck (the command line's --rank-merge).
 */
@Component({
  selector: 'app-pod-rank-result',
  imports: [DecimalPipe, MatButton, MatCheckbox, ResultsTable],
  template: `
    <p class="note">
      {{ rank().gameCount | number }} games of {{ rank().deck }} ({{
        rank().lists.join(', ')
      }}). "Better" is its pod win rate with the card seen by the end of its
      turn 4, minus without. Noise: about ±1.5 points per card (about ±1 with
      16,000 games). Correlation, not proof: a good card is also one you draw in
      good games. Only cards seen and not seen in 100 games or more are shown.
    </p>
    <app-results-table
      labelHeading="Card"
      labelsAreCards
      [columns]="table().columns"
      [rows]="table().rows"
    />

    @if (runFolder() && !rank().mergedRuns) {
      <h3>Merge with other rank runs of {{ rank().deck }}</h3>
      @if (runsToMergeWith().length === 0) {
        <p class="note">
          No other pod run in session-logs ranked this deck's cards.
        </p>
      } @else {
        <div class="runs">
          @for (run of runsToMergeWith(); track run.runFolder) {
            <mat-checkbox
              [checked]="chosenRuns().includes(run.runFolder)"
              (change)="chooseRun(run.runFolder, $event.checked)"
            >
              {{ run.runFolder }}: {{ run.lists.join(', ') }},
              {{ run.gameCount | number }} games
            </mat-checkbox>
          }
        </div>
        <button
          mat-stroked-button
          type="button"
          [disabled]="chosenRuns().length === 0"
          (click)="merge()"
        >
          Merge
        </button>
      }
      @if (merged(); as mergedRank) {
        <p class="note">
          Merged: {{ mergedRank.gameCount | number }} games of
          {{ mergedRank.mergedRuns?.length }} runs ({{
            mergedRank.lists.join(', ')
          }}).
        </p>
        <app-results-table
          labelHeading="Card"
          labelsAreCards
          [columns]="mergedTable()!.columns"
          [rows]="mergedTable()!.rows"
        />
      }
    }
  `,
  styles: `
    h3 {
      font: var(--mat-sys-title-small);
      margin: 16px 0 4px;
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
    }
    .runs {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class PodRankResult {
  private readonly api = inject(ApiService);

  readonly rank = input.required<PodRankReport>();
  /** The run the ranking is from; without it (a merged ranking) nothing more can be merged. */
  readonly runFolder = input<string>();

  protected readonly table = computed(() => podRankTable(this.rank()));

  private readonly rankRuns = rxResource({
    params: () => (this.runFolder() ? this.rank().deck : undefined),
    stream: ({ params: deck }) => this.api.podRankRuns(deck),
  });
  protected readonly runsToMergeWith = computed(() =>
    (this.rankRuns.value() ?? []).filter(
      (run) => run.runFolder !== this.runFolder(),
    ),
  );
  protected readonly chosenRuns = signal<string[]>([]);
  protected readonly merged = signal<PodRankReport | undefined>(undefined);
  protected readonly mergedTable = computed(() => {
    const merged = this.merged();
    return merged && podRankTable(merged);
  });

  protected chooseRun(runFolder: string, isChosen: boolean): void {
    this.chosenRuns.update((runs) =>
      isChosen ? [...runs, runFolder] : runs.filter((run) => run !== runFolder),
    );
  }

  protected async merge(): Promise<void> {
    const runs = [this.runFolder()!, ...this.chosenRuns()];
    this.merged.set(await firstValueFrom(this.api.mergedPodRank(runs)));
  }
}
