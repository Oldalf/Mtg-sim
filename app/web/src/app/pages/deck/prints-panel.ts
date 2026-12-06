import { Component, computed, inject, input, output } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import type {
  CardPrint,
  CardPrintRef,
  DecklistCard,
} from '../../../../../api-types';
import { ApiService } from '../../core/api';
import { CardImage } from '../../shared/card-image/card-image';
import { ErrorBox } from '../../shared/error-box/error-box';

/**
 * The prints of one card as small images, the deck's marked. Picking one sets it for the whole deck (every list of
 * the deck that names the card); the parent does the setting and the asking.
 */
@Component({
  selector: 'app-prints-panel',
  imports: [CardImage, ErrorBox, MatButton, MatProgressBar],
  template: `
    <div class="head">
      <h2>Prints of {{ card().name }}</h2>
      <button mat-button type="button" (click)="closed.emit()">Close</button>
    </div>
    @if (prints.isLoading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (prints.error()) {
      <app-error-box
        title="The prints did not load"
        message="Scryfall may not be reachable."
      />
    }
    @if (card().print) {
      <button mat-stroked-button type="button" (click)="picked.emit(null)">
        Back to the default print
      </button>
    }
    <div class="prints">
      @for (print of prints.value(); track print.scryfallId) {
        <button
          type="button"
          class="print"
          [class.is-chosen]="isChosen(print)"
          [attr.aria-pressed]="isChosen(print)"
          [attr.aria-label]="describe(print)"
          (click)="picked.emit(refOf(print))"
        >
          <app-card-image [name]="card().name" [print]="print.scryfallId" />
          <span class="caption"
            >{{ print.set }} {{ print.collectorNumber }}</span
          >
          <span class="caption">{{ print.releasedAt.slice(0, 4) }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    h2 {
      font: var(--mat-sys-title-small);
      color: var(--mat-sys-primary);
      margin: 0;
    }
    .prints {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
      gap: 8px;
      margin-top: 8px;
    }
    .print {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 4px;
      color: inherit;
      font: inherit;
      background: none;
      border: 2px solid transparent;
      border-radius: 8px;
      cursor: pointer;
    }
    .print:hover,
    .print:focus-visible {
      background: var(--mat-sys-surface-container-high);
    }
    .print.is-chosen {
      border-color: var(--mat-sys-primary);
    }
    .print app-card-image {
      width: 100%;
    }
    .caption {
      font: var(--mat-sys-label-small);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class PrintsPanel {
  readonly card = input.required<DecklistCard>();
  /** A print was picked (null: back to the default). */
  readonly picked = output<CardPrintRef | null>();
  readonly closed = output<void>();

  private readonly api = inject(ApiService);
  protected readonly prints = rxResource({
    params: () => this.card().name,
    stream: ({ params }) => this.api.cardPrints(params),
  });
  private readonly chosenId = computed(() => this.card().scryfallId);

  protected isChosen(print: CardPrint): boolean {
    return print.scryfallId === this.chosenId();
  }

  protected refOf(print: CardPrint): CardPrintRef {
    return { set: print.set, collectorNumber: print.collectorNumber };
  }

  protected describe(print: CardPrint): string {
    return `${print.setName} ${print.collectorNumber}, ${print.releasedAt}`;
  }
}
