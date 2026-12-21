import { Directive, inject, input } from '@angular/core';
import { ApiService } from '../../core/api';
import { CardZoom } from './card-zoom';

/**
 * A card's name that shows the card's image in the same pop-up as a zoomed card (on hover, focus or a tap): for
 * tables that list cards by name, such as the rank report. Without an image the pop-up stays empty.
 */
@Directive({ selector: '[appCardNameZoom]' })
export class CardNameZoom extends CardZoom {
  readonly cardName = input.required<string>({ alias: 'appCardNameZoom' });
  private readonly api = inject(ApiService);

  protected override zoomedContent(): HTMLElement {
    const image = document.createElement('img');
    image.src = this.api.cardImageUrl(this.cardName());
    image.alt = this.cardName();
    image.style.cssText = 'width:100%;height:100%;border-radius:4.75%;';
    image.addEventListener('error', () => image.remove());
    const holder = document.createElement('div');
    holder.appendChild(image);
    return holder;
  }
}
