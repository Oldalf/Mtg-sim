import { Component, computed, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { RouterLink } from '@angular/router';
import type { AnalyzeReport } from '../../../../../api-types';
import {
  checkTitle,
  hasKill,
  percentText,
  summaryText,
  viewerLine,
} from './analysis-rows';

/** The result of an `--analyze` run: the turns of a real game with what the kill finder saw, and the AI's replay. */
@Component({
  selector: 'app-analysis-result',
  imports: [MatButton, MatExpansionModule, RouterLink],
  template: `
    <p class="summary">{{ summary() }}</p>
    @if (report().cardsNotInList.length > 0) {
      <p class="warning">
        Cards in the log that are not in {{ report().list }} (ignored if they
        are the opponents'): {{ report().cardsNotInList.join(', ') }}
      </p>
    }
    <mat-accordion multi>
      @for (turn of report().turns; track turn.turn) {
        <mat-expansion-panel [expanded]="turnHasKill(turn)">
          <mat-expansion-panel-header>
            <mat-panel-title>
              Turn {{ turn.turn }}
              @if (turnHasKill(turn)) {
                <span class="kill-mark">kill</span>
              }
            </mat-panel-title>
            @if (turn.onlyDraws) {
              <mat-panel-description>only draws</mat-panel-description>
            }
          </mat-expansion-panel-header>
          @for (check of turn.checks; track $index) {
            <div class="check" [class.has-kill]="check.killLevel > 0">
              <div class="check-head">
                <strong>{{ title(check) }}</strong>
                <a
                  mat-button
                  [routerLink]="[
                    '/games/real',
                    report().deck,
                    report().logFile,
                  ]"
                  [queryParams]="{ line: line(check) }"
                >
                  Open in viewer
                </a>
              </div>
              @if (check.note) {
                <p class="note">{{ check.note.trim() }}</p>
              }
              <pre>{{
                check.board.join(
                  '
'
                )
              }}</pre>
              @if (check.floatingMana) {
                <p class="note">{{ check.floatingMana }}</p>
              }
              @if (check.killLine.length > 0) {
                <pre class="kill-line">{{
                  check.killLine.join(
                    '
'
                  )
                }}</pre>
              }
            </div>
          }
        </mat-expansion-panel>
      }
    </mat-accordion>

    <h2>The AI with your draws</h2>
    @if (report().aiReplay; as replay) {
      <p class="note">
        Your opening hand and your {{ replay.drawnCards }} drawn cards in your
        order, the rest random, no shuffles; {{ replay.runs }} runs.
      </p>
      <table class="kill-by-turn">
        <tbody>
          @for (row of replay.killByTurnPercent; track row.turn) {
            <tr>
              <th>Kill by turn {{ row.turn }}</th>
              <td>{{ percent(row.percent) }}</td>
            </tr>
          }
        </tbody>
      </table>
      <mat-accordion>
        <mat-expansion-panel>
          <mat-expansion-panel-header>
            <mat-panel-title>
              One AI replay (kill turn {{ replay.shownKillTurn ?? 'none' }})
            </mat-panel-title>
          </mat-expansion-panel-header>
          <pre>{{
            replay.shownGameLines.join(
              '
'
            )
          }}</pre>
        </mat-expansion-panel>
      </mat-accordion>
    } @else {
      <p class="warning">
        No AI replay: you drew cards that are not in {{ report().list }} ({{
          report().drawnNotInList.join(', ')
        }}). Pick the list the game was played with.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    h2 {
      font: var(--mat-sys-title-medium);
      margin: 24px 0 4px;
    }
    .summary {
      font: var(--mat-sys-title-small);
    }
    .warning {
      color: var(--mat-sys-error);
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
      margin: 4px 0;
    }
    .kill-mark {
      margin-left: 12px;
      color: var(--mat-sys-primary);
      font-weight: 500;
    }
    .check {
      padding: 8px 0;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .check:first-child {
      border-top: 0;
    }
    .check-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 16px;
    }
    .has-kill .check-head strong {
      color: var(--mat-sys-primary);
    }
    pre {
      margin: 4px 0;
      overflow-x: auto;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font: var(--mat-sys-body-small);
      font-family: ui-monospace, Consolas, monospace;
    }
    .kill-line {
      padding-left: 8px;
      border-left: 3px solid var(--mat-sys-primary);
    }
    .kill-by-turn th {
      text-align: left;
      font-weight: normal;
      padding-right: 24px;
    }
  `,
})
export class AnalysisResult {
  readonly report = input.required<AnalyzeReport>();

  protected readonly summary = computed(() => summaryText(this.report()));
  protected readonly turnHasKill = hasKill;
  protected readonly title = checkTitle;
  protected readonly line = viewerLine;
  protected readonly percent = percentText;
}
