/**
 * Checks of the cEDH measures (step 13 C3): engine/game/cedh-measures.ts and cedhMetrics in
 * engine/tools/diag-metrics.ts.
 * Run: npm run pod -- --test
 */
import * as C from '../cards/cards';
import { Deck, DiagRow } from '../run/runner';
import { cedhMetrics } from '../tools/diag-metrics';
import {
  newGame,
  putOnBattlefield,
  TestGame,
} from '../card-rules/merged-cards.test';
import { isTutor, protectionWeCouldCast } from './cedh-measures';

export function runCedhMeasureTests(allDecks: Record<string, Deck>): boolean {
  const checks: [string, unknown, unknown][] = [];
  const check = (label: string, actual: unknown, expected: unknown) =>
    checks.push([label, actual, expected]);
  const gameWith = (hand: string[], lands: string[]): TestGame => {
    const game = newGame(allDecks);
    for (const name of hand) game.putCard(C.get(name), 'hand');
    for (const name of lands) putOnBattlefield(game, name);
    return game;
  };
  const heldNames = (game: TestGame) =>
    protectionWeCouldCast(game)
      .map((card) => card.name)
      .sort();

  check(
    'protection: two Swan Songs with one Island are one, with two Islands two (paid together)',
    [
      heldNames(gameWith(['Swan Song', 'Swan Song'], ['Island'])).length,
      heldNames(gameWith(['Swan Song', 'Swan Song'], ['Island', 'Island']))
        .length,
    ],
    [1, 2],
  );
  check(
    'protection: Pact of Negation is free ({0}, not blue); Force of Will free needs another blue card, not one counted',
    [
      heldNames(gameWith(['Force of Will', 'Pact of Negation'], [])),
      heldNames(
        gameWith(['Force of Will', 'Pact of Negation', 'Brainstorm'], []),
      ),
      heldNames(gameWith(['Force of Will', 'Swan Song'], ['Island'])),
    ],
    [
      ['Pact of Negation'],
      ['Force of Will', 'Pact of Negation'],
      ['Force of Will'],
    ],
  );
  check(
    'protection: Deflecting Swat without our commander out costs its mana',
    heldNames(gameWith(['Deflecting Swat'], [])),
    [],
  );
  check(
    'tutors: Demonic and Vampiric Tutor are, Cultivate and a fetch land are not',
    ['Demonic Tutor', 'Vampiric Tutor', 'Cultivate', 'Wooded Foothills'].map(
      (name) => isTutor(C.get(name)),
    ),
    [true, true, false, false],
  );
  {
    const recorded = gameWith(['Pact of Negation'], []);
    recorded.recordsCedhMeasures = true;
    recorded.recordFirstWin();
    const notRecorded = gameWith(['Pact of Negation'], []);
    notRecorded.recordFirstWin();
    check(
      'the first win records the protection held, only when the measures are on',
      [recorded.protectionAtWin, notRecorded.protectionAtWin],
      [1, null],
    );
  }
  {
    const rows: DiagRow[] = [
      { win: 4, protectionAtWin: 2, tutorsBeforeWin: 1, loop: 1 },
      { win: 6, protectionAtWin: 0, tutorsBeforeWin: 3, loop: 0 },
      { win: null, heldUpOnTurn4: 1 },
      { win: null, heldUpOnTurn4: 0 },
    ];
    const metrics = cedhMetrics({
      winTurnOf: (row) => (row.win ?? 11) as number,
      protectedByTurns: [6],
      heldUpOnTurns: [4],
      mainComboField: 'loop',
    });
    check(
      'cedhMetrics: fastest 4; by turn 6 with 1+ and 2+ protection 25%; held up on turn 4 among games going on 50%; 2 tutors; half the wins without the combo',
      metrics.map((metric) => [metric.label, metric.measure(rows)]),
      [
        ['Fastest win (turn)', 4],
        ['Win by turn 6 holding 1+ protection (%)', 25],
        ['Win by turn 6 holding 2+ protection (%)', 25],
        ['Interaction held up, end of turn 4 (% of games going on)', 50],
        ['Tutors cast before the win (average, wins)', 2],
        ['Win attempts stopped by the goldfish answers (average per game)', 0],
        ['Won without the main combo (% of wins)', 50],
      ],
    );
  }

  const wrong = checks
    .map(([label, actual, expected]): [string, string, string] => [
      label,
      JSON.stringify(actual),
      JSON.stringify(expected),
    ])
    .filter(([, actual, expected]) => actual !== expected)
    .map(
      ([label, actual, expected]) =>
        `${label}: ${actual}, expected ${expected}`,
    );
  const isGood = wrong.length === 0;
  console.log(
    `${isGood ? 'OK ' : 'BAD'} cEDH measures (C3): ${wrong.length} wrong of ${checks.length}`,
  );
  for (const difference of wrong) console.log(`      ${difference}`);
  return isGood;
}
