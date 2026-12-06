import {
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  MatAutocompleteModule,
  type MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { ApiService } from '../../core/api';
import { basicLands, cuttableCards } from './cut-cards';

/**
 * What a cut test cuts: cards picked from the chosen list (never typed freely, and nothing is filled in or suggested:
 * the user names the cuts), and the list's basic land that takes their place.
 */
@Component({
  selector: 'app-cut-picker',
  imports: [
    MatAutocompleteModule,
    MatChipsModule,
    MatFormField,
    MatHint,
    MatIcon,
    MatLabel,
    MatOption,
    MatSelect,
  ],
  template: `
    <mat-form-field appearance="outline" class="cards-field">
      <mat-label>Cards to cut</mat-label>
      <mat-chip-grid #chipGrid aria-label="Cards to cut">
        @for (card of cards(); track card) {
          <mat-chip-row (removed)="removeCard(card)">
            {{ card }}
            <button matChipRemove [attr.aria-label]="'Keep ' + card">
              <mat-icon>cancel</mat-icon>
            </button>
          </mat-chip-row>
        }
      </mat-chip-grid>
      <input
        #searchField
        [matChipInputFor]="chipGrid"
        [matAutocomplete]="cardOptions"
        (input)="searchText.set(searchField.value)"
      />
      <mat-autocomplete
        #cardOptions="matAutocomplete"
        autoActiveFirstOption
        (optionSelected)="addCard($event); searchField.value = ''"
      >
        @for (card of matchingCards(); track card) {
          <mat-option [value]="card">{{ card }}</mat-option>
        }
      </mat-autocomplete>
      <mat-hint>Each is tested on its own. Pick at least one.</mat-hint>
    </mat-form-field>
    <mat-form-field appearance="outline" class="replacement-field">
      <mat-label>Replaced with</mat-label>
      <mat-select
        [value]="replacement()"
        (valueChange)="replacement.set($event)"
      >
        @for (land of lands(); track land) {
          <mat-option [value]="land">{{ land }}</mat-option>
        }
      </mat-select>
    </mat-form-field>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 8px 16px;
    }
    .cards-field {
      flex: 1 1 300px;
    }
    .replacement-field {
      width: 180px;
    }
  `,
})
export class CutPicker {
  readonly deck = input.required<string>();
  readonly list = input.required<string>();
  readonly cards = model<string[]>([]);
  readonly replacement = model('');

  private readonly api = inject(ApiService);
  private readonly decklist = rxResource({
    params: () => ({ deck: this.deck(), list: this.list() }),
    stream: ({ params }) => this.api.decklist(params.deck, params.list),
  });

  protected readonly searchText = signal('');
  protected readonly lands = computed(() =>
    this.decklist.hasValue() ? basicLands(this.decklist.value()) : [],
  );
  /** The cards not picked yet whose names hold the typed text. */
  protected readonly matchingCards = computed(() => {
    if (!this.decklist.hasValue()) return [];
    const wanted = this.searchText().trim().toLowerCase();
    return cuttableCards(this.decklist.value()).filter(
      (card) =>
        !this.cards().includes(card) && card.toLowerCase().includes(wanted),
    );
  });

  constructor() {
    // the cuts belong to one list: another deck or list starts with none
    effect(() => {
      this.deck();
      this.list();
      untracked(() => this.cards.set([]));
    });
    effect(() => {
      const lands = this.lands();
      if (lands.length === 0) return;
      untracked(() => {
        if (!lands.includes(this.replacement())) this.replacement.set(lands[0]);
      });
    });
  }

  protected addCard(event: MatAutocompleteSelectedEvent): void {
    this.cards.set([...this.cards(), event.option.value as string]);
    event.option.deselect();
    this.searchText.set('');
  }

  protected removeCard(cardName: string): void {
    this.cards.set(this.cards().filter((card) => card !== cardName));
  }
}
