import { Component, computed, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { CardPrintRef, DecklistCard } from '../../../../../api-types';
import { ApiService } from '../../core/api';
import { CardImage } from '../../shared/card-image/card-image';
import { ErrorMessages, describeHttpError } from '../../core/show-http-errors';
import { ErrorBox } from '../../shared/error-box/error-box';
import { ConfirmSave } from '../deck-edit/confirm-save';
import { PrintsPanel } from './prints-panel';
import { RegressPanel } from './regress-panel';

/**
 * One deck: its lists, and the chosen list by section. The card under the pointer (or the one tapped or focused)
 * is shown large next to the list. The list is chosen with `?list=`; without it the deck's default list opens.
 */
@Component({
  imports: [
    MatButton,
    MatProgressBar,
    RouterLink,
    CardImage,
    ErrorBox,
    PrintsPanel,
    RegressPanel,
  ],
  selector: 'app-deck',
  templateUrl: './deck.html',
  styleUrl: './deck.scss',
})
export class Deck {
  /** From the route. */
  readonly deck = input.required<string>();
  /** From the query string (`?list=lists/proposed.txt`). */
  readonly list = input<string>();

  private readonly api = inject(ApiService);
  protected readonly decks = rxResource({ stream: () => this.api.decks() });

  protected readonly summary = computed(() =>
    this.decks.value()?.find((deck) => deck.name === this.deck()),
  );
  protected readonly chosenList = computed(
    () => this.list() ?? this.summary()?.defaultList,
  );
  protected readonly decklist = rxResource({
    params: () => {
      const list = this.chosenList();
      return list ? { deck: this.deck(), list } : undefined;
    },
    stream: ({ params }) => this.api.decklist(params.deck, params.list),
  });

  /** The card shown large; the first commander until another is pointed at. */
  private readonly pointedAtCard = signal<DecklistCard | undefined>(undefined);
  protected readonly shownCard = computed(
    () => this.pointedAtCard() ?? this.decklist.value()?.commanders[0],
  );
  /** A Commander deck has 100 cards. */
  protected readonly hasWrongCardCount = computed(() => {
    const decklist = this.decklist.value();
    return decklist !== undefined && decklist.cardCount !== 100;
  });

  /** The card whose prints are open in the side panel. */
  protected readonly printsCard = signal<DecklistCard | undefined>(undefined);
  private readonly dialog = inject(MatDialog);
  private readonly errorMessages = inject(ErrorMessages);

  protected showCard(card: DecklistCard): void {
    this.pointedAtCard.set(card);
  }

  protected openPrints(card: DecklistCard): void {
    this.showCard(card);
    this.printsCard.set(card);
  }

  /** Sets the card's print for the whole deck; decklist.txt and proposed.txt are only written after a confirm. */
  protected async setPrint(
    card: DecklistCard,
    print: CardPrintRef | null,
  ): Promise<void> {
    const send = (confirmedProtected: boolean) =>
      firstValueFrom(
        this.api.setDeckPrint(this.deck(), {
          card: card.name,
          print,
          confirmedProtected,
        }),
      );
    try {
      try {
        await send(false);
      } catch (error) {
        if (!(error instanceof HttpErrorResponse) || error.status !== 409)
          throw error;
        const confirmed = await firstValueFrom(
          this.dialog
            .open(ConfirmSave, {
              data: {
                title: `Set the print of ${card.name} in the built lists?`,
                text: `${(error.error as { error?: string }).error ?? ''} decklist.txt is the built deck and lists/proposed.txt holds the approved swaps; only the print of this card changes.`,
              },
            })
            .afterClosed(),
        );
        if (confirmed !== true) return;
        await send(true);
      }
    } catch (error) {
      this.errorMessages.show(describeHttpError(error));
      return;
    }
    this.printsCard.set(undefined);
    this.decklist.reload();
  }

  protected listLabel(listFile: string): string {
    return listFile.replace(/\.txt$/, '');
  }
}
