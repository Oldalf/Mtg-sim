import type {
  AnalyzedTurn,
  AnalyzeReport,
  KillCheckResult,
} from '../../../../../api-types';

/** The one line under the title: where the log ends and where the kill finder first found a kill. */
export function summaryText(report: AnalyzeReport): string {
  const logEnds = `The log ends on turn ${report.lastTurn}.`;
  return report.firstKillTurn
    ? `${logEnds} The kill finder first found a kill on turn ${report.firstKillTurn}.`
    : `${logEnds} The kill finder found no kill in it.`;
}

/** What a check found, in words. */
export function checkTitle(check: KillCheckResult): string {
  const backup = check.killLevel === 2 ? ' (with counter backup)' : '';
  if (check.when === 'start')
    return check.killLevel
      ? `Kill at the start of the turn${backup}`
      : 'No kill at the start of the turn';
  if (check.when === 'mid')
    return check.killLevel
      ? `Kill right after ${check.afterEvent}${backup}`
      : `No kill after ${check.afterEvent}`;
  return check.killLevel
    ? `Kill next turn without new cards${backup}`
    : 'No kill next turn without new cards';
}

/** Has this turn a kill, now or next turn? Those turns are open and marked. */
export function hasKill(turn: AnalyzedTurn): boolean {
  return turn.checks.some((check) => check.killLevel > 0);
}

/** The viewer's line of a check (a real log's line is its event's index + 1). */
export function viewerLine(check: KillCheckResult): number {
  return check.eventIndex + 1;
}

/** The AI replay's kill-by-turn percents as the command line prints them. */
export function percentText(percent: number): string {
  return `${percent.toFixed(1)}%`;
}
