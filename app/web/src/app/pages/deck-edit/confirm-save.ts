import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';

/** What the dialog is told: the list about to be overwritten. */
export interface ConfirmSaveData {
  list: string;
}

/** Asks before a protected list (the built deck, the approved swaps) is overwritten. Closes with true to save. */
@Component({
  selector: 'app-confirm-save',
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
  ],
  template: `
    <h2 mat-dialog-title>Overwrite {{ data.list }}?</h2>
    <mat-dialog-content>
      {{ explanation }}
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false">
        Cancel
      </button>
      <button
        mat-flat-button
        type="button"
        [mat-dialog-close]="true"
        cdkFocusInitial
      >
        Overwrite
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmSave {
  protected readonly data = inject<ConfirmSaveData>(MAT_DIALOG_DATA);
  protected readonly explanation =
    this.data.list === 'decklist.txt'
      ? 'decklist.txt is the built deck: the cards you own. Changing it changes the shuffle of every run of the deck.'
      : 'lists/proposed.txt holds the approved swaps, waiting until the cards are in hand.';
}
