import type {
  AnalyzedTurn,
  AnalyzeReport,
  KillCheckResult,
} from '../../../../../api-types';
import {
  checkTitle,
  hasKill,
  percentText,
  summaryText,
  viewerLine,
} from './analysis-rows';

function aCheck(changes: Partial<KillCheckResult>): KillCheckResult {
  return {
    when: 'start',
    eventIndex: 4,
    killLevel: 0,
    note: '',
    killLine: [],
    board: [],
    ...changes,
  };
}

describe('analysis rows', () => {
  it('says where the log ends and whether a kill was found', () => {
    const report = { lastTurn: 7, firstKillTurn: 5 } as AnalyzeReport;
    expect(summaryText(report)).toBe(
      'The log ends on turn 7. The kill finder first found a kill on turn 5.',
    );
    expect(summaryText({ ...report, firstKillTurn: null })).toBe(
      'The log ends on turn 7. The kill finder found no kill in it.',
    );
  });

  it('names a check by when it stood and what it found', () => {
    expect(checkTitle(aCheck({}))).toBe('No kill at the start of the turn');
    expect(checkTitle(aCheck({ killLevel: 2 }))).toBe(
      'Kill at the start of the turn (with counter backup)',
    );
    expect(
      checkTitle(aCheck({ when: 'mid', killLevel: 1, afterEvent: 'Sol Ring' })),
    ).toBe('Kill right after Sol Ring');
    expect(checkTitle(aCheck({ when: 'end', killLevel: 1 }))).toBe(
      'Kill next turn without new cards',
    );
  });

  it('marks a turn with a kill in any check', () => {
    const quietTurn = { checks: [aCheck({})] } as AnalyzedTurn;
    const killTurn = {
      checks: [aCheck({}), aCheck({ when: 'end', killLevel: 1 })],
    } as AnalyzedTurn;
    expect(hasKill(quietTurn)).toBe(false);
    expect(hasKill(killTurn)).toBe(true);
  });

  it("links to the viewer's line after the event index", () => {
    expect(viewerLine(aCheck({ eventIndex: 0 }))).toBe(1);
    expect(viewerLine(aCheck({ eventIndex: 41 }))).toBe(42);
  });

  it('writes a percent with one decimal', () => {
    expect(percentText(12.345)).toBe('12.3%');
  });
});
