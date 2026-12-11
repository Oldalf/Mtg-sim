/**
 * `npm run compare`: reads every decklist (.txt file) in scripts/compare/decks,
 * writes a self-contained HTML page to scripts/compare/result.html, and prints
 * a summary of how many decks run each card. Lines that are not card lines
 * (section headers, blank lines, sideboard lines) are skipped. Decklists whose
 * file name starts with "-" are left out.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const COMPARE_FOLDER = path.dirname(fileURLToPath(import.meta.url));
const DECKS_FOLDER = path.join(COMPARE_FOLDER, 'decks');
const RESULT_FILE = path.join(COMPARE_FOLDER, 'result.html');
const DECKLIST_FILE_EXTENSION = '.txt';
// A decklist whose file name starts with this is left out of the comparison,
// so a list can be parked in the folder without being deleted.
const SKIPPED_DECKLIST_PREFIX = '-';
// "1x Gale, Waterdeep Prodigy (sld) 2488" or "1 Sol Ring": the quantity, the
// card name, then an optional set code and collector number that get dropped.
const CARD_LINE_PATTERN = /^(\d+)x?\s+(.+?)(?:\s+\([^)]*\)(?:\s+\S+)?)?\s*$/;

// Inline so the page is one file. The table's header row and first column
// stay in place while the rest scrolls.
const PAGE_STYLE = `
  body { font-family: system-ui, sans-serif; margin: 24px; color: #1d1d1f; }
  h2 { margin-top: 28px; }
  table { border-collapse: separate; border-spacing: 0; }
  th, td { padding: 4px 8px; border-bottom: 1px solid #e3e3e3; text-align: left; white-space: nowrap; background: #fff; }
  td.number, th.number { text-align: center; }
  .summary-table td, .summary-table th, .deck-table td, .deck-table th { border: 1px solid #e3e3e3; }
  .matrix-scroll { max-height: 80vh; overflow: auto; border: 1px solid #bbb; }
  .matrix thead th { position: sticky; top: 0; z-index: 2; background: #f2f2f2; border-bottom: 2px solid #999; vertical-align: bottom; }
  .matrix th.card { position: sticky; left: 0; z-index: 1; min-width: 16em; }
  .matrix thead th.card { z-index: 3; }
  .matrix th.deck { writing-mode: vertical-rl; transform: rotate(180deg); text-align: left; padding: 8px 4px; }
  .matrix tr.group th { background: #e8eef7; font-weight: 600; }
  .matrix tr.group th { position: sticky; left: 0; }
  .matrix tbody tr:hover th, .matrix tbody tr:hover td { background: #fff8d6; }
  .matrix td.yes { color: #1a7f37; font-weight: bold; text-align: center; }
`;

/**
 * Lists the decklist file names in the decks folder, in alphabetical order,
 * leaving out the skipped ones.
 */
async function listDecklistFileNames() {
  let fileNames;
  try {
    fileNames = await readdir(DECKS_FOLDER);
  } catch {
    throw new Error(`No decks folder at ${DECKS_FOLDER}. Create it first.`);
  }
  return fileNames
    .filter((fileName) => fileName.endsWith(DECKLIST_FILE_EXTENSION))
    .filter((fileName) => !fileName.startsWith(SKIPPED_DECKLIST_PREFIX))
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
      percent: percentOf(decksWithCard, deckCount),
      cardCount: cardsInExactlyThisManyDecks(deckNamesPerCard, decksWithCard)
        .length,
    });
  }
  return rows;
}

/** Whole-number percentage of `part` out of `whole`. */
function percentOf(part, whole) {
  return Math.round((part / whole) * 100);
}

/** Escapes text so it can sit inside HTML without being read as markup. */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Wraps a list of cell contents in one HTML row. */
function htmlRow(cellHtmlList) {
  return `<tr>${cellHtmlList.join('')}</tr>`;
}

/** The overlap summary as an HTML table. */
function buildOverlapTableHtml(deckCount, deckNamesPerCard) {
  const headerRow = htmlRow([
    '<th>In decks</th>',
    '<th class="number">Share</th>',
    '<th class="number">Cards</th>',
  ]);
  const bodyRows = buildSummaryRows(deckCount, deckNamesPerCard).map((row) =>
    htmlRow([
      `<td>${row.decksWithCard} of ${deckCount}</td>`,
      `<td class="number">${row.percent}%</td>`,
      `<td class="number">${row.cardCount}</td>`,
    ]),
  );
  return `<table class="summary-table"><thead>${headerRow}</thead><tbody>${bodyRows.join('')}</tbody></table>`;
}

/** The decks with how many distinct cards each one has, as an HTML table. */
function buildDeckTableHtml(decks) {
  const headerRow = htmlRow(['<th>Deck</th>', '<th class="number">Cards</th>']);
  const bodyRows = decks.map((deck) =>
    htmlRow([
      `<td>${escapeHtml(deck.deckName)}</td>`,
      `<td class="number">${deck.cardNames.size}</td>`,
    ]),
  );
  return `<table class="deck-table"><thead>${headerRow}</thead><tbody>${bodyRows.join('')}</tbody></table>`;
}

/** The header row of the card matrix: fixed columns, then one column per deck. */
function buildMatrixHeaderHtml(decks) {
  const fixedHeaders = [
    '<th class="card">Card</th>',
    '<th class="number">In</th>',
    '<th class="number">Share</th>',
  ];
  const deckHeaders = decks.map(
    (deck) => `<th class="deck">${escapeHtml(deck.deckName)}</th>`,
  );
  return `<thead>${htmlRow([...fixedHeaders, ...deckHeaders])}</thead>`;
}

/** A band row that introduces the cards run by the same number of decks. */
function buildGroupRowHtml(decksWithCard, deckCount, cardCount, columnCount) {
  const percent = percentOf(decksWithCard, deckCount);
  const cardWord = cardCount === 1 ? 'card' : 'cards';
  return `<tr class="group"><th colspan="${columnCount}">In ${decksWithCard} of ${deckCount} decks (${percent}%): ${cardCount} ${cardWord}</th></tr>`;
}

/** One card's row: its name, how many decks run it, and a tick per deck. */
function buildCardRowHtml(cardName, decks, deckNamesPerCard) {
  const deckNames = deckNamesPerCard.get(cardName);
  const deckCount = decks.length;
  const tickCells = decks.map((deck) =>
    deckNames.includes(deck.deckName) ? '<td class="yes">✓</td>' : '<td></td>',
  );
  return htmlRow([
    `<th scope="row" class="card">${escapeHtml(cardName)}</th>`,
    `<td class="number">${deckNames.length} of ${deckCount}</td>`,
    `<td class="number">${percentOf(deckNames.length, deckCount)}%</td>`,
    ...tickCells,
  ]);
}

/** The card matrix: one band per deck count, then a row per card. */
function buildMatrixHtml(decks, deckNamesPerCard) {
  const deckCount = decks.length;
  const columnCount = 3 + deckCount;
  const bodyParts = [];
  for (let decksWithCard = deckCount; decksWithCard >= 1; decksWithCard--) {
    const cardNames = cardsInExactlyThisManyDecks(
      deckNamesPerCard,
      decksWithCard,
    );
    if (cardNames.length === 0) {
      continue;
    }
    bodyParts.push(
      buildGroupRowHtml(
        decksWithCard,
        deckCount,
        cardNames.length,
        columnCount,
      ),
    );
    for (const cardName of cardNames) {
      bodyParts.push(buildCardRowHtml(cardName, decks, deckNamesPerCard));
    }
  }
  return `<div class="matrix-scroll"><table class="matrix">${buildMatrixHeaderHtml(decks)}<tbody>${bodyParts.join('')}</tbody></table></div>`;
}

/** Builds the whole page as one HTML string. */
function buildResultHtml(decks, deckNamesPerCard) {
  const deckCount = decks.length;
  const today = new Date().toISOString().slice(0, 10);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Decklist comparison</title>
<style>${PAGE_STYLE}</style>
</head>
<body>
<h1>Decklist comparison</h1>
<p>Generated ${today} from ${deckCount} decklists in ${escapeHtml(DECKS_FOLDER)}.</p>
<h2>Overlap</h2>
${buildOverlapTableHtml(deckCount, deckNamesPerCard)}
<h2>Decks</h2>
${buildDeckTableHtml(decks)}
<h2>Cards</h2>
${buildMatrixHtml(decks, deckNamesPerCard)}
</body>
</html>
`;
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
  await writeFile(RESULT_FILE, buildResultHtml(decks, deckNamesPerCard));
  printSummary(decks.length, deckNamesPerCard);
  console.log(`\nReport written to ${RESULT_FILE}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
