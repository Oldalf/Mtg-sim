/** What a regress check found, in lines: what `--regress check` prints as BAD, for the page. */
import type { RegressReport } from '../../../../../api-types';

/** The most differing seeds a line names. */
const SEEDS_SHOWN = 10;

export function regressFindings(report: RegressReport): string[] {
  if (!report.hasBaseline)
    return [
      `${report.deck} has no baseline yet: record one to compare later checks with it.`,
    ];
  const findings: string[] = [];
  for (const list of report.lists)
    if (list.differingSeeds.length > 0)
      findings.push(
        `${list.list}: ${list.differingSeeds.length} of ${list.seedCount} seeds differ (first: ${list.differingSeeds.slice(0, SEEDS_SHOWN).join(', ')})`,
      );
  for (const log of report.logs)
    if (!log.isSame) findings.push(`The analysis of log ${log.file} differs`);
  if (!report.areTestsSame)
    findings.push("The kill-finder tests' output differs");
  if (report.killMissSeeds.length > 0)
    findings.push(
      `${report.killMissSeeds.length} seeds with a kill miss (a kill line found but not played for real; first: ${report.killMissSeeds.slice(0, SEEDS_SHOWN).join(', ')})`,
    );
  return findings;
}
