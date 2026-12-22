import { TestBed } from '@angular/core/testing';
import { FakeApi } from '../../../testing/fake-api';
import { ApiService } from '../../core/api';
import { RegressPanel } from './regress-panel';

describe('Regress panel', () => {
  it('starts a regress check of its deck, in power-save mode by default', async () => {
    const fakeApi = new FakeApi();
    TestBed.configureTestingModule({
      providers: [{ provide: ApiService, useValue: fakeApi }],
    });
    const fixture = TestBed.createComponent(RegressPanel);
    fixture.componentRef.setInput('deck', 'alpha');
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const checkButton = [...page.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Check',
    );
    checkButton!.click();
    await fixture.whenStable();
    expect(fakeApi.startedRuns).toEqual([
      { mode: 'regress', deck: 'alpha', powerSave: true },
    ]);
  });
});
