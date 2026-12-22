import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import type { RegressReport } from '../../../../../api-types';
import { ApiService } from '../../core/api';
import { CurrentRunService } from '../../core/current-run';
import { describeHttpError, ErrorMessages } from '../../core/show-http-errors';
import { RunProgress } from '../../shared/run-progress/run-progress';
import { ConfirmSave } from '../deck-edit/confirm-save';
import { regressFindings } from './regress-findings';

/**
 * The deck's regress check (`--regress check`): its results against its baseline. After a check the results can be
 * recorded as the new baseline, behind a confirm (a baseline is re-recorded only for a change Pontus accepted).
 */
@Component({
  selector: 'app-regress-panel',
  imports: [DecimalPipe, MatButton, MatCheckbox, RunProgress],
  template: `
    <h2>Regress check</h2>
    <p class="note">
      Plays the deck's regress games, its real logs and its kill-finder tests
      and compares them with its baseline: after a change of code they must be
      IDENTICAL.
    </p>
    <div class="row">
      <button
        mat-stroked-button
        type="button"
        [disabled]="currentRun.isRunning()"
        (click)="check()"
      >
        Check
      </button>
      <mat-checkbox
        [checked]="powerSave()"
        (change)="powerSave.set($event.checked)"
      >
        Power save
      </mat-checkbox>
    </div>
    @if (regressRun(); as run) {
      <app-run-progress [run]="run" (stop)="currentRun.stop()" />
      @if (report(); as report) {
        @if (report.isIdentical) {
          <p class="identical">
            IDENTICAL: {{ report.seedCount | number }} seeds of each list, every
            log and the tests.
          </p>
        } @else {
          <ul class="findings">
            @for (finding of findings(); track finding) {
              <li>{{ finding }}</li>
            }
          </ul>
        }
        <div class="row">
          <button
            mat-stroked-button
            type="button"
            [disabled]="currentRun.isRunning()"
            (click)="record()"
          >
            Record new baseline
          </button>
          @if (recordedFile(); as file) {
            <span class="note">Recorded to {{ file }}.</span>
          }
        </div>
      }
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
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 8px 0;
    }
    .identical {
      color: var(--mat-sys-primary);
    }
  `,
})
export class RegressPanel {
  readonly deck = input.required<string>();

  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly errorMessages = inject(ErrorMessages);
  protected readonly currentRun = inject(CurrentRunService);

  protected readonly powerSave = signal(true);
  protected readonly recordedFile = signal<string | undefined>(undefined);

  /** The server's run when it is (or was) a regress check of this deck. */
  protected readonly regressRun = computed(() => {
    const run = this.currentRun.run();
    return run?.request.mode === 'regress' && run.request.deck === this.deck()
      ? run
      : undefined;
  });
  protected readonly report = computed<RegressReport | undefined>(() => {
    const report = this.regressRun()?.report;
    return report?.kind === 'regress' ? report : undefined;
  });
  protected readonly findings = computed(() => {
    const report = this.report();
    return report ? regressFindings(report) : [];
  });

  constructor() {
    this.currentRun.refresh();
  }

  protected async check(): Promise<void> {
    this.recordedFile.set(undefined);
    await this.currentRun.start({
      mode: 'regress',
      deck: this.deck(),
      powerSave: this.powerSave(),
    });
  }

  protected async record(): Promise<void> {
    const confirmed = await firstValueFrom(
      this.dialog
        .open(ConfirmSave, {
          data: {
            title: `Record a new baseline for ${this.deck()}?`,
            text: `The results of this check become regress_baseline/${this.deck()}.json: from now on the deck's results are compared with them. Record only for a change you accepted.`,
          },
        })
        .afterClosed(),
    );
    if (confirmed !== true) return;
    try {
      const answer = await firstValueFrom(this.api.recordBaseline(this.deck()));
      this.recordedFile.set(answer.baselineFile);
    } catch (error) {
      this.errorMessages.show(describeHttpError(error));
    }
  }
}
