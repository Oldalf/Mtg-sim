/** Checks of Witherbloom's card rules and choices on hand-built boards. Run: npm run sim -- witherbloom --test */
import * as C from '../../../engine/cards/cards';
import { WITHERBLOOM } from '../cards';

export function runWitherbloomTests(): boolean {
  let allPassed = true;
  const check = (label: string, got: unknown, expect: unknown) => {
    const good = JSON.stringify(got) === JSON.stringify(expect);
    console.log(
      `${good ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(expect)}`,
    );
    if (!good) allPassed = false;
  };

  check(
    'the commander is in the card data',
    C.get(WITHERBLOOM).name,
    WITHERBLOOM,
  );
  return allPassed;
}
