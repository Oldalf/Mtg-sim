/**
 * `npm run compare`: reads every decklist (.txt file) in scripts/compare/decks,
 * writes a Markdown report to scripts/compare/report.md, and prints a summary
 * of how many decks run each card. Lines that are not card lines (section
 * headers, blank lines, sideboard lines) are skipped.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const COMPARE_FOLDER = path.dirname(fileURLToPath(import.meta.url));
const DECKS_FOLDER = path.join(COMPARE_FOLDER, 'decks');
const REPORT_FILE = path.join(COMPARE_FOLDER, 'report.md');
const DECKLIST_FILE_EXTENSION = '.txt';
// "1x Gale, Waterdeep Prodigy (sld) 2488" or "1 Sol Ring": the quantity, the
// card name, then an optional set code and collector number that get dropped.
const CARD_LINE_PATTERN = /^(\d+)x?\s+(.+?)(?:\s+\([^)]*\)(?:\s+\S+)?)?\s*$/;

/** Lists the decklist file names in the decks folder, in alphabetical order. */
async function listDecklistFileNames() {
  let fileNames;
  try {
    fileNames = await readdir(DECKS_FOLDER);
  } catch {
    throw new Error(`No decks folder at ${DECKS_FOLDER}. Create it first.`);
  }
  return fileNames
    .filter((fileName) => fileName.endsWith(DECKLIST_FILE_EXTENSION))
    .sort((first, second) => first.localeCompare(second));
}

/** Returns the set of card names on one decklist, ignoring the quantities. */
function readCardNames(decklistText) {
  const cardNames = new Set();
  for (const rawLine of decklistText.split(/\r?\n/)) {
    const cardMatch = CARD_LINE_PATTERN.exec(rawLine.trim());
    if (cardMatch) {
      cardNames.add(cardMatch[2]);
    }
  }
  return cardNames;
}

/** Reads one decklist file into { deckName, cardNames }. */
async function readDeck(decklistFileName) {
  const decklistText = await readFile(
    path.join(DECKS_FOLDER, decklistFileName),
    'utf8',
  );
  return {
    deckName: decklistFileName.slice(0, -DECKLIST_FILE_EXTENSION.length),
    cardNames: readCardNames(decklistText),
  };
}

/** Maps each card name to the names of the decks that run it, in deck order. */
function findDecksPerCard(decks) {
  const deckNamesPerCard = new Map();
  for (const deck of decks) {
    for (const cardName of deck.cardNames) {
      if (!deckNamesPerCard.has(cardName)) {
        deckNamesPerCard.set(cardName, []);
      }
      deckNamesPerCard.get(cardName).push(deck.deckName);
    }
  }
  return deckNamesPerCard;
}

/** Sorts card names alphabetically. */
function sortByName(cardNames) {
  return [...cardNames].sort((first, second) => first.localeCompare(second));
}

/** Names of the cards that exactly `decksWithCard` decks run, sorted. */
function cardsInExactlyThisManyDecks(deckNamesPerCard, decksWithCard) {
  const matchingCardNames = [...deckNamesPerCard.keys()].filter(
    (cardName) => deckNamesPerCard.get(cardName).length === decksWithCard,
  );
  return sortByName(matchingCardNames);
}

/** One row per deck count, from every deck down to one: the overlap summary. */
function buildSummaryRows(deckCount, deckNamesPerCard) {
  const rows = [];
  for (let decksWithCard = deckCount; decksWithCard >= 1; decksWithCard--) {
    rows.push({
      decksWithCard,
      percent: Math.round((decksWithCard / deckCount) * 100),
      cardCount: cardsInExactlyThisManyDecks(deckNamesPerCard, decksWithCard)
        .length,
    });
  }
  return rows;
}

/** Escapes a value so it fits in one Markdown table cell. */
function escapeTableCell(value) {
  return String(value).replace(/\|/g, '\\|');
}

/** Builds Markdown table lines from a header row and a list of cell rows. */
function markdownTable(headers, rows) {
  const toLine = (cells) =>
    `| ${cells.map((cell) => escapeTableCell(cell)).join(' | ')} |`;
  const dividerLine = `| ${headers.map(() => '---').join(' | ')} |`;
  return [toLine(headers), dividerLine, ...rows.map(toLine)];
}

/** Markdown section listing the cards that every deck runs. */
function buildSharedByAllSection(deckCount, deckNamesPerCard) {
  const cardNames = cardsInExactlyThisManyDecks(deckNamesPerCard, deckCount);
  const lines = [`## Shared by all ${deckCount} decks (100%)`, ''];
  if (cardNames.length === 0) {
    lines.push('None.');
  } else {
    lines.push(
      ...cardNames.map((cardName) => `- ${escapeTableCell(cardName)}`),
    );
  }
  return lines;
}

/** Markdown table of cards that some but not all decks run, with a tick per deck. */
function buildPartlySharedSection(decks, deckNamesPerCard) {
  const deckCount = decks.length;
  const partlySharedNames = [...deckNamesPerCard.keys()].filter((cardName) => {
    const decksWithCard = deckNamesPerCard.get(cardName).length;
    return decksWithCard >= 2 && decksWithCard < deckCount;
  });
  const sortedNames = partlySharedNames.sort(
    (first, second) =>
      deckNamesPerCard.get(second).length -
        deckNamesPerCard.get(first).length || first.localeCompare(second),
  );
  const headers = ['Card', 'In', '%', ...decks.map((deck) => deck.deckName)];
  const rows = sortedNames.map((cardName) => {
    const deckNames = deckNamesPerCard.get(cardName);
    const decksWithCard = deckNames.length;
    return [
      cardName,
      `${decksWithCard} of ${deckCount}`,
      `${Math.round((decksWithCard / deckCount) * 100)}%`,
      ...decks.map((deck) => (deckNames.includes(deck.deckName) ? '✓' : '')),
    ];
  });
  return [
    `## Shared by some decks (${partlySharedNames.length} cards)`,
    '',
    ...markdownTable(headers, rows),
  ];
}

/** Markdown section with one list per deck of the cards only that deck runs. */
function buildOnlyInOneDeckSections(decks, deckNamesPerCard) {
  const lines = ['## Only in one deck', ''];
  for (const deck of decks) {
    const cardNames = sortByName(
      [...deck.cardNames].filter(
        (cardName) => deckNamesPerCard.get(cardName).length === 1,
      ),
    );
    lines.push(`### Only in ${deck.deckName} (${cardNames.length})`, '');
    if (cardNames.length === 0) {
      lines.push('None.', '');
    } else {
      lines.push(
        ...cardNames.map((cardName) => `- ${escapeTableCell(cardName)}`),
        '',
      );
    }
  }
  return lines;
}

/** Builds the whole Markdown report as one string. */
function buildReport(decks, deckNamesPerCard) {
  const deckCount = decks.length;
  const today = new Date().toISOString().slice(0, 10);
  const deckRows = decks.map((deck) => [deck.deckName, deck.cardNames.size]);
  const summaryRows = buildSummaryRows(deckCount, deckNamesPerCard).map(
    (row) => [
      `${row.decksWithCard} of ${deckCount}`,
      `${row.percent}%`,
      row.cardCount,
    ],
  );

  const lines = [
    '# Decklist comparison',
    '',
    `Generated ${today} from ${deckCount} decklists in ${DECKS_FOLDER}.`,
    '',
    '## Decks',
    '',
    ...markdownTable(['Deck', 'Unique cards'], deckRows),
    '',
    '## Overlap',
    '',
    ...markdownTable(['In decks', 'Share', 'Cards'], summaryRows),
    '',
    ...buildSharedByAllSection(deckCount, deckNamesPerCard),
    '',
  ];
  if (deckCount > 2) {
    lines.push(...buildPartlySharedSection(decks, deckNamesPerCard), '');
  }
  if (deckCount > 1) {
    lines.push(...buildOnlyInOneDeckSections(decks, deckNamesPerCard));
  }
  return lines.join('\n');
}

/** Prints the overlap summary to the terminal as an aligned text table. */
function printSummary(deckCount, deckNamesPerCard) {
  console.log(`Comparing ${deckCount} decklists`);
  console.log('In decks  Share  Cards');
  for (const row of buildSummaryRows(deckCount, deckNamesPerCard)) {
    const decksColumn = `${row.decksWithCard} of ${deckCount}`.padEnd(9);
    const shareColumn = `${row.percent}%`.padEnd(7);
    console.log(`${decksColumn}${shareColumn}${row.cardCount}`);
  }
}

async function main() {
  const decklistFileNames = await listDecklistFileNames();
  if (decklistFileNames.length === 0) {
    throw new Error(
      `No decklists found. Put .txt decklists in ${DECKS_FOLDER}.`,
    );
  }
  const decks = await Promise.all(decklistFileNames.map(readDeck));
  const deckNamesPerCard = findDecksPerCard(decks);
  await writeFile(REPORT_FILE, buildReport(decks, deckNamesPerCard) + '\n');
  printSummary(decks.length, deckNamesPerCard);
  console.log(`\nReport written to ${REPORT_FILE}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
