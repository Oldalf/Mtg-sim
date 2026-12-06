import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FakeApi } from '../../../testing/fake-api';
import { typeInto } from '../../../testing/form-actions';
import { ApiService } from '../../core/api';
import { DeckEdit } from './deck-edit';

describe('Deck edit page', () => {
  let fakeApi: FakeApi;
  let fixture: ComponentFixture<DeckEdit>;
  const page = () => fixture.nativeElement as HTMLElement;

  async function open(inputs: Record<string, string>): Promise<void> {
    fakeApi = new FakeApi();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'decks/:deck', component: DeckEdit }]),
        { provide: ApiService, useValue: fakeApi },
      ],
    });
    fixture = TestBed.createComponent(DeckEdit);
    fixture.componentRef.setInput('deck', 'alpha');
    for (const [name, value] of Object.entries(inputs))
      fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
  }

  const button = (text: string) =>
    [...page().querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === text,
    )!;

  it('shows the file as text, as it is', async () => {
    await open({ list: 'lists/alpha-two.txt' });
    expect(page().querySelector('textarea')!.value).toBe(
      'Commander\n1x Alpha Commander\n\nCards\n1x Sol Ring\n',
    );
  });

  it('saves an ordinary list over itself, with no confirm', async () => {
    await open({ list: 'lists/alpha-two.txt' });
    const textArea = page().querySelector('textarea')!;
    await typeInto(
      fixture,
      textArea as unknown as HTMLInputElement,
      'Cards\n1x Island\n',
    );
    button('Save').click();
    await fixture.whenStable();
    expect(fakeApi.savedLists).toEqual([
      {
        list: 'lists/alpha-two.txt',
        text: 'Cards\n1x Island\n',
        replaceExisting: true,
        confirmedProtected: false,
      },
    ]);
  });

  it('writes a new list under lists/ without replacing', async () => {
    await open({ list: 'decklist.txt', new: '1' });
    const nameField = page().querySelector('input')!;
    await typeInto(fixture, nameField, 'my-list');
    button('Save').click();
    await fixture.whenStable();
    expect(
      fakeApi.savedLists.map((request) => [
        request.list,
        request.replaceExisting,
      ]),
    ).toEqual([['lists/my-list.txt', false]]);
  });

  it('asks before it saves decklist.txt', async () => {
    await open({ list: 'decklist.txt' });
    button('Save').click();
    await fixture.whenStable();
    expect(fakeApi.savedLists).toEqual([]);
    expect(document.body.textContent).toContain('Overwrite decklist.txt?');
  });
});
