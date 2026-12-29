import { Component, model } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import {
  MatButtonToggle,
  MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import type { PowerMode } from '../../../../../api-types';
import { HelpIcon } from '../help-icon/help-icon';

const POWER_MODE_CHOICES: { mode: PowerMode; label: string }[] = [
  { mode: 'regular', label: 'Regular' },
  { mode: 'eco', label: 'Eco' },
  { mode: 'super-eco', label: 'Super eco' },
];
const POWER_MODE_HELP = [
  'How hard the run works the machine. The results are the same, only slower.',
  'Regular: all cores but one.',
  'Eco: a quarter of the cores, with rests; the machine stays usable.',
  'Super eco: one core, with rests; the lowest, most even load.',
].join('\n');

/** Regular, eco or super eco: how much of the machine a run uses. Works as a field of a signal form too. */
@Component({
  selector: 'app-power-mode-picker',
  imports: [HelpIcon, MatButtonToggle, MatButtonToggleGroup],
  template: `
    <span class="label">Power</span>
    <mat-button-toggle-group
      aria-label="Power"
      [value]="value()"
      (change)="value.set($event.value)"
    >
      @for (choice of choices; track choice.mode) {
        <mat-button-toggle [value]="choice.mode">{{
          choice.label
        }}</mat-button-toggle>
      }
    </mat-button-toggle-group>
    <app-help-icon [text]="help" />
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .label {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class PowerModePicker implements FormValueControl<PowerMode> {
  readonly value = model.required<PowerMode>();

  protected readonly choices = POWER_MODE_CHOICES;
  protected readonly help = POWER_MODE_HELP;
}
