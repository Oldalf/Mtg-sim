/** The pod tests that need a certain deck, or several at one table. The engine's own tests are in
 *  engine/testing/all-engine-tests.ts; `npm run pod -- --test` runs both. */
import type { Deck } from '../../engine/run/runner';
import { runPodAnswerTests } from './pod-answers.test';
import { runPodCardTests } from './pod-cards.test';
import { runEldraziTests } from './pod-eldrazi.test';
import { runOpponentCastTests } from './pod-opponent-cast.test';

const POD_TESTS: ((allDecks: Record<string, Deck>) => boolean)[] = [
  runPodAnswerTests,
  runOpponentCastTests,
  runEldraziTests,
  runPodCardTests,
];

/** Runs every test, also after one has failed. */
export function runAllDeckPodTests(allDecks: Record<string, Deck>): boolean {
  const results = POD_TESTS.map((runTest) => runTest(allDecks));
  return results.every((hasPassed) => hasPassed);
}
