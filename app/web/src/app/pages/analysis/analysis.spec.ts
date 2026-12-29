import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  AnalyzeReport,
  AnalyzeRunRequest,
} from '../../../../../api-types';
import { FakeApi } from '../../../testing/fake-api';
import { ApiService } from '../../core/api';
import { Analysis } from './analysis';
import { AnalysisResult } from './analysis-result';

const REPORT: AnalyzeReport = {
  kind: 'analyze',
  deck: 'alpha',
  logFile: 'game1.txt',
  list: 'decklist.txt',
  lastTurn: 2,
  firstKillTurn: 2,
  cardsNotInList: ['Opposing Card'],
  turns: [
    { turn: 1, onlyDraws: false, lines: [], checks: [] },
    {
      turn: 2,
      onlyDraws: false,
      lines: [],
      checks: [
        {
          when: 'mid',
          eventIndex: 6,
          afterEvent: 'Sol Ring moved hand => battlefield',
          killLevel: 1,
          note: '',
          killLine: ['cast Sol Ring'],
          board: ['    hand: -'],
        },
      ],
    },
  ],
  aiReplay: {
    runs: 20,
    drawnCards: 5,
    killByTurnPercent: [{ turn: 4, percent: 12.5 }],
    shownKillTurn: 6,
    shownGameLines: ['T1 ...'],
  },
  drawnNotInList: [],
};

describe('Analysis page', () => {
  let fakeApi: FakeApi;
  let fixture: ComponentFixture<Analysis>;

  beforeEach(async () => {
    fakeApi = new FakeApi();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: fakeApi },
      ],
    });
    fixture = TestBed.createComponent(Analysis);
    fixture.componentRef.setInput('deck', 'alpha');
    fixture.componentRef.setInput('file', 'game1.txt');
    await fixture.whenStable();
  });

  it("starts an analysis of the log with the deck's default list and 200 AI runs", async () => {
    const startButton = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ].find((button) => button.textContent?.trim() === 'Start')!;
    startButton.click();
    await fixture.whenStable();
    const expected: AnalyzeRunRequest = {
      mode: 'analyze',
      deck: 'alpha',
      logFile: 'game1.txt',
      list: 'decklist.txt',
      aiRuns: 200,
      powerMode: 'regular',
    };
    expect(fakeApi.startedRuns).toEqual([expected]);
  });
});

describe('Analysis result', () => {
  it('opens a turn with a kill and links each check to the viewer line after its event', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AnalysisResult);
    fixture.componentRef.setInput('report', REPORT);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const openPanels = page.querySelectorAll(
      'mat-expansion-panel.mat-expanded',
    );
    expect(openPanels.length).toBe(1);
    expect(openPanels[0].textContent).toContain('Kill right after Sol Ring');
    const link = page.querySelector<HTMLAnchorElement>(
      'a[href*="/games/real/alpha/game1.txt"]',
    )!;
    expect(link.getAttribute('href')).toContain('line=7');
    expect(page.textContent).toContain('Opposing Card');
    expect(page.textContent).toContain('12.5%');
  });
});
