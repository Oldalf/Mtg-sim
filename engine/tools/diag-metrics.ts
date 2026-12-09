/** Building blocks for a deck's --diag measures (see Deck.diagMetrics in runner.ts). */
import { DiagRow } from '../run/runner';

/** Share of the games (0-100) where the condition holds. */
export const percentOf = (
  rows: DiagRow[],
  matches: (row: DiagRow) => boolean,
) => (100 * rows.filter(matches).length) / rows.length;

/** Average of a number taken from each game. */
export const averageOf = (rows: DiagRow[], valueOf: (row: DiagRow) => number) =>
  rows.reduce((sum, row) => sum + valueOf(row), 0) / rows.length;

/** The cEDH measures (a deck with `cedhMeasures`, engine/game/cedh-measures.ts): the fastest win; the win by turn N
 *  holding 1 or 2 protection we could cast; interaction held up at the end of turn N (among the games still going
 *  then); the tutors cast before the win; and, given the name of the deck's own diag field that is 1 when its main
 *  combo won (Sisay: "loop"), the wins without it. `winTurnOf` gives a game without a win a turn after the last. */
export function cedhMetrics(options: {
  winTurnOf: (row: DiagRow) => number;
  protectedByTurns: number[];
  heldUpOnTurns: number[];
  mainComboField?: string;
}) {
  const { winTurnOf, protectedByTurns, heldUpOnTurns, mainComboField } =
    options;
  const wins = (rows: DiagRow[]) => rows.filter((row) => row.win !== null);
  const metrics: {
    label: string;
    unit: '%' | 'turn' | 'n';
    measure: (rows: DiagRow[]) => number;
  }[] = [
    {
      label: 'Fastest win (turn)',
      unit: 'turn',
      measure: (rows) => Math.min(...rows.map(winTurnOf)),
    },
  ];
  for (const held of [1, 2])
    for (const turn of protectedByTurns)
      metrics.push({
        label: `Win by turn ${turn} holding ${held}+ protection (%)`,
        unit: '%',
        measure: (rows) =>
          percentOf(
            rows,
            (row) =>
              winTurnOf(row) <= turn && (row.protectionAtWin ?? 0) >= held,
          ),
      });
  for (const turn of heldUpOnTurns)
    metrics.push({
      label: `Interaction held up, end of turn ${turn} (% of games going on)`,
      unit: '%',
      measure: (rows) => {
        const goingOn = rows.filter(
          (row) => row[`heldUpOnTurn${turn}`] !== undefined,
        );
        return goingOn.length
          ? percentOf(goingOn, (row) => row[`heldUpOnTurn${turn}`] === 1)
          : 0;
      },
    });
  metrics.push({
    label: 'Tutors cast before the win (average, wins)',
    unit: 'n',
    measure: (rows) =>
      wins(rows).length
        ? averageOf(wins(rows), (row) => row.tutorsBeforeWin ?? 0)
        : 0,
  });
  metrics.push({
    label: 'Win attempts stopped by the goldfish answers (average per game)',
    unit: 'n',
    measure: (rows) => averageOf(rows, (row) => row.winsStopped ?? 0),
  });
  if (mainComboField)
    metrics.push({
      label: 'Won without the main combo (% of wins)',
      unit: '%',
      measure: (rows) =>
        wins(rows).length
          ? percentOf(wins(rows), (row) => row[mainComboField] !== 1)
          : 0,
    });
  return metrics;
}

/** The "Win by turn N (%)" rows every deck reports in --diag. */
export function winByTurnMetrics(
  turns: number[],
  winTurnOf: (row: DiagRow) => number,
) {
  return turns.map((turn) => ({
    label: `Win by turn ${turn} (%)`,
    unit: '%' as const,
    measure: (rows: DiagRow[]) =>
      percentOf(rows, (row) => winTurnOf(row) <= turn),
  }));
}
