import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../core/api';
import { CardNameZoom } from './card-name-zoom';

@Component({
  imports: [CardNameZoom],
  template: `<span [appCardNameZoom]="'Sol Ring'">Sol Ring</span>`,
})
class CardNameInATable {}

describe('CardNameZoom', () => {
  afterEach(() => {
    document.body
      .querySelectorAll(':scope > [popover]')
      .forEach((popup) => popup.remove());
  });

  it("shows the card's image on a tap", () => {
    HTMLElement.prototype.showPopover = () => {};
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ApiService,
          useValue: {
            cardImageUrl: (name: string) => `/api/cards/${name}/image`,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(CardNameInATable);
    fixture.detectChanges();
    const name: HTMLElement = fixture.nativeElement.querySelector('span');
    name.dispatchEvent(
      new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
    );
    name.click();
    const image = document.body.querySelector<HTMLImageElement>(
      ':scope > [popover] img',
    );
    expect(image?.getAttribute('src')).toBe('/api/cards/Sol Ring/image');
  });
});
