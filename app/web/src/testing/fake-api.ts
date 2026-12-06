import { of, type Observable } from 'rxjs';
import type {
  CurrentRunAnswer,
  DecklistAnswer,
  DeckSetting,
  DeckSummary,
  ListCheckAnswer,
  ListTextAnswer,
  RunRequest,
  SaveListRequest,
  StartRunAnswer,
} from '../../../api-types';

/** An engine setting unless `isDeckOwn`; one a pod uses unless `appliesInPod` is false. */
function setting(
  name: string,
  defaultValue: number | boolean,
  description: string,
  { isDeckOwn = false, appliesInPod = true } = {},
): DeckSetting {
  return { name, defaultValue, description, isDeckOwn, appliesInPod };
}

/** Two made-up decks for the page tests: alpha without --diag, beta with it. */
export const FAKE_DECKS: DeckSummary[] = [
  {
    name: 'alpha',
    commanders: ['Alpha Commander'],
    defaultList: 'decklist.txt',
    lists: ['decklist.txt', 'lists/alpha-two.txt'],
    settings: [
      setting('opponents', 3, 'How many goldfish opponents.', {
        appliesInPod: false,
      }),
      setting('max_turn', 8, 'The last turn played.'),
      setting('planner_width', 2, 'How many plays the planner compares.', {
        isDeckOwn: true,
      }),
      setting('smart_mulligan', true, "The deck's mulligan rule."),
    ],
    resultNames: ['Win possible (any)', 'Win with counter backup'],
    hasDiag: false,
  },
  {
    name: 'beta',
    commanders: ['Beta Commander'],
    defaultList: 'decklist.txt',
    lists: ['decklist.txt', 'lists/beta-two.txt'],
    settings: [
      setting('max_turn', 9, 'The last turn played.'),
      setting('combat_safety', 10, 'Attack only above this life.'),
    ],
    resultNames: ['Win', 'Win by turn'],
    hasDiag: true,
  },
];

/**
 * Stands in for ApiService in the page tests: the decks above, no run going, and every run request kept in
 * `startedRuns` (as JSON would carry it) instead of being sent.
 */
export class FakeApi {
  readonly startedRuns: RunRequest[] = [];

  decks(): Observable<DeckSummary[]> {
    return of(FAKE_DECKS);
  }

  /** Every list holds the same few cards. */
  decklist(deck: string, list: string): Observable<DecklistAnswer> {
    return of({
      deck,
      list,
      commanders: [],
      sections: [
        {
          name: 'cards',
          cards: [
            { name: 'Sol Ring', count: 1, typeLine: 'Artifact' },
            { name: 'Mind Stone', count: 1, typeLine: 'Artifact' },
            { name: 'Island', count: 4, typeLine: 'Basic Land — Island' },
            { name: 'Swamp', count: 9, typeLine: 'Basic Land — Swamp' },
          ],
        },
      ],
      cardCount: 15,
      missing: [],
      generic: [],
    });
  }

  readonly savedLists: SaveListRequest[] = [];
  readonly checkedTexts: string[] = [];

  listText(deck: string, list: string): Observable<ListTextAnswer> {
    return of({
      deck,
      list,
      text: 'Commander\n1x Alpha Commander\n\nCards\n1x Sol Ring\n',
      needsConfirm: list === 'decklist.txt',
    });
  }

  checkList(deck: string, text: string): Observable<ListCheckAnswer> {
    this.checkedTexts.push(text);
    return of({
      decklist: {
        deck,
        list: 'decklist.txt',
        commanders: [],
        sections: [],
        cardCount: 99,
        missing: [],
        generic: [],
      },
      cardsOut: ['Sol Ring'],
      cardsIn: ['Island'],
      isOrderChanged: false,
    });
  }

  saveList(deck: string, request: SaveListRequest): Observable<DecklistAnswer> {
    this.savedLists.push(request);
    return this.decklist(deck, request.list);
  }

  currentRun(): Observable<CurrentRunAnswer> {
    return of(null);
  }

  startRun(request: RunRequest): Observable<StartRunAnswer> {
    // as the server receives it: Signal Forms marks array items with a symbol key, which JSON leaves out
    this.startedRuns.push(JSON.parse(JSON.stringify(request)));
    return of({ runId: `run-${this.startedRuns.length}` });
  }
}
