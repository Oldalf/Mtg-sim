/**
 * The two ways a test reports its checks. Both compare values as JSON.
 *   printEachCheck   a line for every check: the decks' tests
 *   collectChecks    one line for the whole topic, and a line for each wrong check: the engine's tests
 */

export type Check = (label: string, actual: unknown, expected: unknown) => void;

export function printEachCheck(): {
  check: Check;
  haveAllPassed: () => boolean;
} {
  let allPassed = true;
  const check: Check = (label, actual, expected) => {
    const isGood = JSON.stringify(actual) === JSON.stringify(expected);
    console.log(
      `${isGood ? 'OK ' : 'BAD'} ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
    );
    if (!isGood) allPassed = false;
  };
  return { check, haveAllPassed: () => allPassed };
}

export function collectChecks(): {
  check: Check;
  /** Prints the result and returns true when every check was right. */
  report: (topic: string) => boolean;
} {
  let checkCount = 0;
  const wrong: string[] = [];
  const check: Check = (label, actual, expected) => {
    checkCount++;
    const [actualText, expectedText] = [actual, expected].map((value) =>
      JSON.stringify(value),
    );
    if (actualText !== expectedText)
      wrong.push(`${label}: ${actualText}, expected ${expectedText}`);
  };
  const report = (topic: string) => {
    const isGood = wrong.length === 0;
    console.log(
      `${isGood ? 'OK ' : 'BAD'} ${topic}: ${wrong.length} wrong of ${checkCount}`,
    );
    for (const difference of wrong) console.log(`      ${difference}`);
    return isGood;
  };
  return { check, report };
}
