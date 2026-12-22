import { TestBed } from '@angular/core/testing';
import { FakeApi } from '../../../testing/fake-api';
import { ApiService } from '../../core/api';
import { CardData } from './card-data';

describe('Card data page', () => {
  it('shows when the data was downloaded and its latest set, and Update starts an update', async () => {
    const fakeApi = new FakeApi();
    TestBed.configureTestingModule({
      providers: [{ provide: ApiService, useValue: fakeApi }],
    });
    const fixture = TestBed.createComponent(CardData);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('downloaded on 2026-11-13');
    expect(page.textContent).toContain('Latest set out: Set Out');
    const updateButton = [...page.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Update',
    );
    updateButton!.click();
    await fixture.whenStable();
    expect(fakeApi.cardDataUpdates).toBe(1);
  });
});
