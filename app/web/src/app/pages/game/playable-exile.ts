import { Component, input } from '@angular/core';
import type { CardFactsAnswer } from '../../../../../api-types';
import type { PlayableExileCard } from '../../../../../../shared/game-log-types';
import { CardImage } from '../../shared/card-image/card-image';
import {
  describePlayableExileCost,
  describePlayableExileDuration,
  describePlayableExileWho,
} from './game-steps';

/**
 * A player's playable exile: the exiled cards that may be played, each with how long it can be played, what it costs
 * and what exiled it. A card of another player, or one anyone may play, says so.
 */
@Component({
  selector: 'app-playable-exile',
  imports: [CardImage],
  template: `
    <span class="title">playable exile</span>
    @for (entry of entries(); track $index) {
      <div class="entry" [title]="'exiled by ' + entry.source">
        <app-card-image
          [name]="entry.card"
          [typeLine]="cardFacts()[entry.card]?.typeLine"
          [manaCost]="cardFacts()[entry.card]?.manaCost"
          [print]="prints()[entry.card]"
        />
        <span class="badge is-duration">{{
          describeDuration(entry.duration)
        }}</span>
        <span class="badge" [class.is-free]="entry.cost === 'free'">{{
          describeCost(entry.cost)
        }}</span>
        @for (who of describeWho(entry); track who) {
          <span class="badge is-who">{{ who }}</span>
        }
        <span class="source">{{ entry.source }}</span>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 6px;
      padding: 4px 6px;
      border: 1px dashed var(--mat-sys-tertiary);
      border-radius: 8px;
    }
    .title {
      flex: 1 0 100%;
      color: var(--mat-sys-tertiary);
      font: var(--mat-sys-label-small);
    }
    .entry {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      width: 64px;
      app-card-image {
        width: 64px;
      }
    }
    .badge {
      padding: 0 4px;
      border-radius: 4px;
      background: var(--mat-sys-surface-container-highest);
      font: var(--mat-sys-label-small);
      &.is-duration {
        background: var(--mat-sys-tertiary-container);
        color: var(--mat-sys-on-tertiary-container);
      }
      &.is-free {
        background: var(--mat-sys-primary);
        color: var(--mat-sys-on-primary);
      }
    }
    .source {
      overflow: hidden;
      max-width: 100%;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-small);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class PlayableExile {
  readonly entries = input.required<PlayableExileCard[]>();
  readonly cardFacts = input<CardFactsAnswer>({});
  readonly prints = input<Record<string, string>>({});

  protected readonly describeDuration = describePlayableExileDuration;
  protected readonly describeCost = describePlayableExileCost;
  protected readonly describeWho = describePlayableExileWho;
}
