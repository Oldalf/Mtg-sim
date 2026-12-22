import { Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { type Observable, switchMap, takeWhile, timer } from 'rxjs';
import type { CardDataState } from '../../../../../api-types';
import { ApiService } from '../../core/api';
import { ErrorBox } from '../../shared/error-box/error-box';

/** How often the page asks how an update or refresh is going. */
const POLL_MILLISECONDS = 1000;

/**
 * The card data (`npm run cards`): when the Scryfall data was downloaded and its latest set; Update downloads it
 * again (only worth it when new sets are out) and says which cards differ; Refresh writes them into data/cards.json.
 * Missing card images come with the toolbar's image button.
 */
@Component({
  selector: 'app-card-data',
  imports: [ErrorBox, MatButton, MatProgressBar],
  template: `
    <h1>Card data</h1>
    @if (state(); as state) {
      @if (state.bulk; as bulk) {
        <p>
          Scryfall data downloaded on {{ bulk.downloadedOn }} ({{
            bulk.cardCount
          }}
          cards). Latest set out: {{ bulk.latestReleasedSet.name }} ({{
            bulk.latestReleasedSet.code
          }}, {{ bulk.latestReleasedSet.releasedAt }}).
          @if (bulk.latestSet.code !== bulk.latestReleasedSet.code) {
            In the data, not out yet: {{ bulk.latestSet.name }} ({{
              bulk.latestSet.releasedAt
            }}).
          }
        </p>
      } @else {
        <p>No Scryfall data downloaded yet.</p>
      }

      <div class="actions">
        <button
          mat-flat-button
          type="button"
          [disabled]="state.busyWith !== null"
          (click)="start(api.startCardDataUpdate())"
        >
          Update
        </button>
        <span class="note"
          >Downloads Scryfall's bulk data (when new sets are out), then says
          which cards differ. Nothing is written yet.</span
        >
      </div>
      <div class="actions">
        <button
          mat-stroked-button
          type="button"
          [disabled]="state.busyWith !== null || !state.bulk"
          (click)="start(api.startCardDataRefresh())"
        >
          Refresh
        </button>
        <span class="note"
          >Writes the cards of data/cards.json from the downloaded data. A
          changed card can change results: run each deck's regress check
          after.</span
        >
      </div>

      @if (state.busyWith) {
        <p>
          {{ state.busyWith === 'update' ? 'Downloading' : 'Refreshing' }}...
        </p>
        <mat-progress-bar mode="indeterminate" />
      }
      @if (state.error) {
        <app-error-box title="It failed" [message]="state.error" />
      }
      @if (!state.busyWith && state.lastResult; as result) {
        <h2>
          {{ result.action === 'update' ? 'Update' : 'Refresh' }}:
          {{ result.changedCards.length }} cards
          {{ result.action === 'update' ? 'differ' : 'changed' }}
        </h2>
        @if (result.action === 'update' && result.changedCards.length > 0) {
          <p class="note">Refresh writes them into data/cards.json.</p>
        }
        <ul>
          @for (card of result.changedCards; track card.name) {
            <li>{{ card.name }} ({{ card.changedFields.join(', ') }})</li>
          }
        </ul>
        @if (result.notFound.length > 0) {
          <p class="note">
            Not in the Scryfall data (kept as they were; check the spelling, or
            update if a card is newer): {{ result.notFound.join(', ') }}
          </p>
        }
      }
    } @else {
      <mat-progress-bar mode="indeterminate" />
    }
  `,
  styles: `
    h1 {
      font: var(--mat-sys-headline-small);
    }
    h2 {
      font: var(--mat-sys-title-medium);
      margin: 24px 0 4px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 8px 0;
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class CardData {
  protected readonly api = inject(ApiService);
  protected readonly state = signal<CardDataState | undefined>(undefined);

  constructor() {
    this.follow(this.api.cardData());
  }

  protected start(started: Observable<CardDataState>): void {
    this.follow(started);
  }

  /** Shows the state, then asks again while an update or refresh is going. */
  private follow(first: Observable<CardDataState>): void {
    first
      .pipe(
        switchMap((state) => {
          this.state.set(state);
          return timer(POLL_MILLISECONDS, POLL_MILLISECONDS).pipe(
            takeWhile(() => this.state()?.busyWith != null),
            switchMap(() => this.api.cardData()),
          );
        }),
      )
      .subscribe((state) => this.state.set(state));
  }
}
