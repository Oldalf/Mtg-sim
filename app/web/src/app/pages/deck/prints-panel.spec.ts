import { TestBed } from '@angular/core/testing';
import type { CardPrintRef, DecklistCard } from '../../../../../api-types';
import { FAKE_PRINTS, FakeApi } from '../../../testing/fake-api';
import { ApiService } from '../../core/api';
import { PrintsPanel } from './prints-panel';

describe('Prints panel', () => {
  async function open(card: DecklistCard) {
    TestBed.configureTestingModule({
      providers: [{ provide: ApiService, useValue: new FakeApi() }],
    });
    const fixture = TestBed.createComponent(PrintsPanel);
    fixture.componentRef.setInput('card', card);
    const picked: (CardPrintRef | null)[] = [];
    fixture.componentInstance.picked.subscribe((print) => picked.push(print));
    await fixture.whenStable();
    return { fixture, picked, page: fixture.nativeElement as HTMLElement };
  }

  it('marks the deck print among the card prints', async () => {
    const { page } = await open({
      name: 'Sol Ring',
      count: 1,
      scryfallId: FAKE_PRINTS[1].scryfallId,
      print: { set: 'lea', collectorNumber: '269' },
    });
    const buttons = [...page.querySelectorAll<HTMLElement>('button.print')];
    expect(
      buttons.map((button) => button.classList.contains('is-chosen')),
    ).toEqual([false, true]);
  });

  it('sends the picked print as a set and a collector number', async () => {
    const { page, picked } = await open({ name: 'Sol Ring', count: 1 });
    page.querySelectorAll<HTMLElement>('button.print')[0].click();
    expect(picked).toEqual([{ set: 'c21', collectorNumber: '263' }]);
  });

  it('offers the default print only when the deck names one', async () => {
    const withoutPrint = await open({ name: 'Sol Ring', count: 1 });
    expect(withoutPrint.page.textContent).not.toContain('default print');
    TestBed.resetTestingModule();
    const withPrint = await open({
      name: 'Sol Ring',
      count: 1,
      print: { set: 'c21', collectorNumber: '263' },
    });
    expect(withPrint.page.textContent).toContain('default print');
  });
});
