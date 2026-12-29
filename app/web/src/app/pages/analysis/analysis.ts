import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatOption, MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import type {
  AnalyzeReport,
  AnalyzeRunRequest,
} from '../../../../../api-types';
import { ApiService } from '../../core/api';
import { CurrentRunService } from '../../core/current-run';
import { ErrorBox } from '../../shared/error-box/error-box';
import { RunProgress } from '../../shared/run-progress/run-progress';
import { AnalysisResult } from './analysis-result';

const DEFAULT_AI_RUNS = 200;
/** The most AI replays the server plays in one analysis (app/server/run-requests.ts). */
const MOST_AI_RUNS = 2_000;

/**
 * Analysis of a real log (/games/real/<deck>/<file>/analysis): the list the game was played with and how many AI
 * replays, then the run's report. The list is kept in `?list=`.
 */
@Component({
  selector: 'app-analysis',
  imports: [
    AnalysisResult,
    ErrorBox,
    FormsModule,
    MatButton,
    MatFormField,
    MatInput,
    MatLabel,
    MatOption,
    MatProgressBar,
    MatSelect,
    RouterLink,
    RunProgress,
  ],
  template: `
    <h1>Analysis of {{ file() }}</h1>
    <p>
      <a [routerLink]="['/games/real', deck(), file()]">Open the game</a> ·
      <a routerLink="/games">All games</a>
    </p>
    @if (decks.isLoading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (decks.error()) {
      <app-error-box
        title="The decks did not load"
        message="Is the server running?"
      />
    }
    @if (decks.hasValue() && !lists().length) {
      <app-error-box title="No such deck" [message]="deck()" />
    }
    @if (lists().length) {
      <div class="form">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>List the game was played with</mat-label>
          <mat-select [value]="chosenList()" (valueChange)="chooseList($event)">
            @for (listFile of lists(); track listFile) {
              <mat-option [value]="listFile">{{ listFile }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>AI runs</mat-label>
          <input
            matInput
            type="number"
            min="1"
            [max]="mostAiRuns"
            [ngModel]="aiRuns()"
            (ngModelChange)="aiRuns.set($event)"
          />
        </mat-form-field>
        <button
          mat-flat-button
          type="button"
          [disabled]="!canStart()"
          (click)="start()"
        >
          Start
        </button>
      </div>
      <p class="note">
        Checks every turn of the log for a kill the kill finder sees (it can
        take half a minute for a long game), then lets the AI play your opening
        hand and draws.
      </p>
    }
    @if (runOfThisLog(); as run) {
      <app-run-progress [run]="run" (stop)="currentRun.stop()" />
    }
    @if (report(); as shownReport) {
      <app-analysis-result [report]="shownReport" />
    }
  `,
  styles: `
    .form {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 16px;
      margin-bottom: 8px;
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class Analysis {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly currentRun = inject(CurrentRunService);

  /** From the route /games/real/:deck/:file/analysis and `?list=`. */
  readonly deck = input.required<string>();
  readonly file = input.required<string>();
  readonly list = input<string>();

  protected readonly mostAiRuns = MOST_AI_RUNS;
  protected readonly aiRuns = signal<number>(DEFAULT_AI_RUNS);
  protected readonly decks = rxResource({ stream: () => this.api.decks() });

  private readonly chosenDeck = computed(() =>
    this.decks.value()?.find((summary) => summary.name === this.deck()),
  );
  protected readonly lists = computed(() => this.chosenDeck()?.lists ?? []);
  /** The list in the URL if the deck has it, else the deck's default list. */
  protected readonly chosenList = computed(() => {
    const askedList = this.list();
    const deck = this.chosenDeck();
    return askedList && deck?.lists.includes(askedList)
      ? askedList
      : (deck?.defaultList ?? '');
  });
  protected readonly canStart = computed(() => {
    const runs = this.aiRuns();
    return (
      !this.currentRun.isRunning() &&
      this.chosenList() !== '' &&
      Number.isInteger(runs) &&
      runs >= 1 &&
      runs <= MOST_AI_RUNS
    );
  });

  /** The current run when it is an analysis of this log. */
  protected readonly runOfThisLog = computed(() => {
    const run = this.currentRun.run();
    return run?.request.mode === 'analyze' &&
      run.request.deck === this.deck() &&
      run.request.logFile === this.file()
      ? run
      : null;
  });
  protected readonly report = computed<AnalyzeReport | null>(() => {
    const report = this.runOfThisLog()?.report;
    return report?.kind === 'analyze' ? report : null;
  });

  constructor() {
    this.currentRun.refresh();
  }

  protected chooseList(listFile: string): void {
    void this.router.navigate([], {
      queryParams: { list: listFile },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected async start(): Promise<void> {
    const request: AnalyzeRunRequest = {
      mode: 'analyze',
      deck: this.deck(),
      logFile: this.file(),
      list: this.chosenList(),
      aiRuns: this.aiRuns(),
      powerMode: 'regular',
    };
    await this.currentRun.start(request);
  }
}
