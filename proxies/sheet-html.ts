/** Draws the A4 sheets to print, with the finished card pictures and cut marks. */
import { pathToFileURL } from 'node:url';
import { BLEED_MM, CARD_HEIGHT_MM, CARD_WIDTH_MM } from './card-html';
import { COLUMNS, ROWS, type Place } from './sheets';

const SHEET_WIDTH_MM = 210;
const SHEET_HEIGHT_MM = 297;
const PLACE_WIDTH_MM = CARD_WIDTH_MM + 2 * BLEED_MM;
const PLACE_HEIGHT_MM = CARD_HEIGHT_MM + 2 * BLEED_MM;
const SIDE_MARGIN_MM = (SHEET_WIDTH_MM - COLUMNS * PLACE_WIDTH_MM) / 2;
const TOP_MARGIN_MM = (SHEET_HEIGHT_MM - ROWS * PLACE_HEIGHT_MM) / 2;
const CUT_MARK_LENGTH_MM = 3;
const CUT_MARK_WIDTH_MM = 0.15;
const GAP_BEFORE_CARDS_MM = 0.5;

/** A place has the card picture twice: at its real size, and slightly larger behind it as the bleed. */
const SHEET_STYLES = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { -webkit-print-color-adjust: exact; }
.sheet { position: relative; overflow: hidden; width: ${SHEET_WIDTH_MM}mm; height: ${SHEET_HEIGHT_MM}mm; }
.sheet + .sheet { break-before: page; }
.place, .place img, .cut-mark { position: absolute; }
.place, .bleed { width: ${PLACE_WIDTH_MM}mm; height: ${PLACE_HEIGHT_MM}mm; }
.card { left: ${BLEED_MM}mm; top: ${BLEED_MM}mm; width: ${CARD_WIDTH_MM}mm; height: ${CARD_HEIGHT_MM}mm; }
.cut-mark { background: #000; }
`;

/** Where the card edges are along one side of the sheet: two for each card. */
function cutPositions(
  margin: number,
  placeSize: number,
  cardSize: number,
  count: number,
) {
  return Array.from({ length: count }, (_, i) => {
    const cardStart = margin + i * placeSize + BLEED_MM;
    return [cardStart, cardStart + cardSize];
  }).flat();
}

/** Short lines in the margins. A ruler from one mark to the one on the opposite side gives the cut. */
function drawCutMarks() {
  const mark = (left: number, top: number, width: number, height: number) =>
    `<div class="cut-mark" style="left:${left}mm;top:${top}mm;width:${width}mm;height:${height}mm"></div>`;
  const distanceToCards = GAP_BEFORE_CARDS_MM + CUT_MARK_LENGTH_MM;
  const halfWidth = CUT_MARK_WIDTH_MM / 2;
  const verticalCuts = cutPositions(
    SIDE_MARGIN_MM,
    PLACE_WIDTH_MM,
    CARD_WIDTH_MM,
    COLUMNS,
  ).flatMap((x) =>
    [
      TOP_MARGIN_MM - distanceToCards,
      SHEET_HEIGHT_MM - TOP_MARGIN_MM + GAP_BEFORE_CARDS_MM,
    ].map((y) => mark(x - halfWidth, y, CUT_MARK_WIDTH_MM, CUT_MARK_LENGTH_MM)),
  );
  const horizontalCuts = cutPositions(
    TOP_MARGIN_MM,
    PLACE_HEIGHT_MM,
    CARD_HEIGHT_MM,
    ROWS,
  ).flatMap((y) =>
    [
      SIDE_MARGIN_MM - distanceToCards,
      SHEET_WIDTH_MM - SIDE_MARGIN_MM + GAP_BEFORE_CARDS_MM,
    ].map((x) => mark(x, y - halfWidth, CUT_MARK_LENGTH_MM, CUT_MARK_WIDTH_MM)),
  );
  return [...verticalCuts, ...horizontalCuts].join('');
}

function drawPlace(picture: Place, placeIndex: number) {
  if (!picture) return '';
  const left = SIDE_MARGIN_MM + (placeIndex % COLUMNS) * PLACE_WIDTH_MM;
  const top =
    TOP_MARGIN_MM + Math.floor(placeIndex / COLUMNS) * PLACE_HEIGHT_MM;
  const source = pathToFileURL(picture.filePath);
  return `<div class="place" style="left:${left}mm;top:${top}mm"><img class="bleed" src="${source}"><img class="card" src="${source}"></div>`;
}

export function drawSheetsPage(sheets: Place[][]) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Proxy cards to print</title>
<style>${SHEET_STYLES}</style></head>
<body>
${sheets.map((places) => `<div class="sheet">${drawCutMarks()}${places.map(drawPlace).join('\n')}</div>`).join('\n')}
</body></html>`;
}
