import {
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import {
  rxResource,
  takeUntilDestroyed,
  toObservable,
} from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  catchError,
  debounceTime,
  filter,
  firstValueFrom,
  switchMap,
} from 'rxjs';
import type { ListCheckAnswer } from '../../../../../api-types';
import { ApiService } from '../../core/api';
import { ErrorBox } from '../../shared/error-box/error-box';
import { ConfirmSave, describeProtectedList } from './confirm-save';
import { countText, hasProblem, newListPath } from './list-check-view';

const CHECK_DELAY_MILLISECONDS = 400;

/**
 * Edit a list as plain text (`/decks/<deck>/edit?list=`), or write a new list from it (`&new=1`). The text is saved
 * as it is: nothing is sorted or regrouped. The panel beside it (below on a phone) checks the text as you type.
 */
@Component({
  selector: 'app-deck-edit',
  imports: [
    ErrorBox,
    FormsModule,
    MatButton,
    MatFormField,
    MatInput,
    MatLabel,
    MatProgressBar,
    RouterLink,
  ],
  template: `
    <a [routerLink]="['/decks', deck()]" [queryParams]="{ list: baseList() }">
      &larr; {{ deck() }}
    </a>
    <h1>
      {{ isNewList() ? 'New list from ' + baseList() : 'Edit ' + baseList() }}
    </h1>
    @if (loaded.isLoading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (loaded.error()) {
      <app-error-box title="The list did not load" [message]="baseList()" />
    }
    @if (loaded.hasValue()) {
      @if (isNewList()) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Name of the new list</mat-label>
          <input
            matInput
            [ngModel]="newName()"
            (ngModelChange)="newName.set($event)"
            placeholder="my-list"
          />
        </mat-form-field>
        @if (target()) {
          <span class="note"> saved as {{ target() }}</span>
        }
      }
      <div class="editor">
        <textarea
          class="text"
          spellcheck="false"
          aria-label="The list as text"
          [ngModel]="text()"
          (ngModelChange)="text.set($event)"
        ></textarea>
        <aside class="check" aria-label="Check of the list">
          @if (check(); as shownCheck) {
            <p class="count" [class.is-warning]="hasProblem(shownCheck)">
              {{ countText(shownCheck) }}
            </p>
            @if (shownCheck.decklist.missing.length > 0) {
              <app-error-box
                title="Cards without data (they cannot be played)"
                [message]="shownCheck.decklist.missing.join(', ')"
              />
            }
            @if (shownCheck.decklist.generic.length > 0) {
              <p class="note">
                Played by their type (no rules of their own):
                {{ shownCheck.decklist.generic.join(', ') }}
              </p>
            }
            @if (shownCheck.isOrderChanged) {
              <p class="warning">
                The cards both lists share are in another order: the opening
                hands dealt differ from the base list's, beyond the swapped
                cards.
              </p>
            }
            <h2>Out ({{ shownCheck.cardsOut.length }})</h2>
            <p>{{ shownCheck.cardsOut.join(', ') || '-' }}</p>
            <h2>In ({{ shownCheck.cardsIn.length }})</h2>
            <p>{{ shownCheck.cardsIn.join(', ') || '-' }}</p>
          } @else {
            <p class="note">Checking...</p>
          }
        </aside>
      </div>
      <div class="actions">
        <button
          mat-flat-button
          type="button"
          [disabled]="!canSave()"
          (click)="save()"
        >
          Save
        </button>
        <a
          mat-button
          [routerLink]="['/decks', deck()]"
          [queryParams]="{ list: baseList() }"
        >
          Cancel
        </a>
      </div>
    }
  `,
  styles: `
    .editor {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      gap: 16px;
      margin: 12px 0;
    }
    @media (max-width: 800px) {
      .editor {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .text {
      box-sizing: border-box;
      width: 100%;
      min-height: 60vh;
      padding: 8px;
      resize: vertical;
      color: inherit;
      background: var(--mat-sys-surface-container);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--mat-sys-corner-small);
      font-family: ui-monospace, Consolas, monospace;
      font-size: 13px;
    }
    h2 {
      font: var(--mat-sys-title-small);
      margin: 12px 0 2px;
    }
    .count {
      font: var(--mat-sys-title-medium);
    }
    .is-warning,
    .warning {
      color: var(--mat-sys-error);
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
    }
    .actions {
      display: flex;
      gap: 12px;
    }
  `,
})
export class DeckEdit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  /** From the route, and `?list=` (the list to edit or start from) and `?new=1`. */
  readonly deck = input.required<string>();
  readonly list = input<string>('decklist.txt');
  readonly new = input<string>();

  protected readonly baseList = computed(() => this.list());
  protected readonly isNewList = computed(() => this.new() !== undefined);
  protected readonly loaded = rxResource({
    params: () => ({ deck: this.deck(), list: this.baseList() }),
    stream: ({ params }) => this.api.listText(params.deck, params.list),
  });

  /** The text in the editor: the file until it is typed in. */
  protected readonly text = linkedSignal(() => this.loaded.value()?.text ?? '');
  protected readonly newName = signal('');
  /** The list a save writes to. */
  protected readonly target = computed(() =>
    this.isNewList() ? newListPath(this.newName()) : this.baseList(),
  );
  protected readonly check = signal<ListCheckAnswer | null>(null);
  protected readonly canSave = computed(
    () =>
      this.loaded.hasValue() &&
      this.target() !== '' &&
      this.text().trim() !== '',
  );

  protected readonly countText = countText;
  protected readonly hasProblem = hasProblem;

  constructor() {
    toObservable(this.text)
      .pipe(
        filter((text) => text.trim() !== ''),
        debounceTime(CHECK_DELAY_MILLISECONDS),
        switchMap((text) =>
          this.api
            .checkList(this.deck(), text, this.baseList())
            .pipe(catchError(() => EMPTY)),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((answer) => this.check.set(answer));
  }

  protected async save(): Promise<void> {
    const list = this.target();
    const needsConfirm = !this.isNewList() && this.loaded.value()!.needsConfirm;
    if (needsConfirm && !(await this.isSaveConfirmed(list))) return;
    try {
      await firstValueFrom(
        this.api.saveList(this.deck(), {
          list,
          text: this.text(),
          replaceExisting: !this.isNewList(),
          confirmedProtected: needsConfirm,
        }),
      );
    } catch {
      return; // the snack bar shows what the server said (a name that exists, ...)
    }
    await this.router.navigate(['/decks', this.deck()], {
      queryParams: { list },
    });
  }

  private isSaveConfirmed(list: string): Promise<boolean> {
    const data = {
      title: `Overwrite ${list}?`,
      text: describeProtectedList(list),
    };
    return firstValueFrom(
      this.dialog.open(ConfirmSave, { data }).afterClosed(),
    ).then((answer) => answer === true);
  }
}
