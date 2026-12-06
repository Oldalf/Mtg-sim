import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';

/** What the dialog says: a title and what is at stake. */
export interface ConfirmSaveData {
  title: string;
  text: string;
}

/** What a protected list is, in words (the dialog names it so nobody overwrites it by habit). */
export function describeProtectedList(list: string): string {
  return list.toLowerCase() === 'decklist.txt'
    ? 'decklist.txt is the built deck: the cards you own. Changing it changes the shuffle of every run of the deck.'
    : 'lists/proposed.txt holds the approved swaps, waiting until the cards are in hand.';
}

/** Asks before a protected list (the built deck, the approved swaps) is written. Closes with true to go on. */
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
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>{{ data.text }}</mat-dialog-content>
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
        Write it
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmSave {
  protected readonly data = inject<ConfirmSaveData>(MAT_DIALOG_DATA);
}
