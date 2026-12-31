/** Draws the cards as one web page. All positions are millimetres on a 63 x 88 mm card. */
import { pathToFileURL } from 'node:url';
import type { CardSide } from './card-side';
import { FRAME_COLORS } from './frame-colors';
import type { FontUse } from './scryfall';

export const CARD_WIDTH_MM = 63;
export const CARD_HEIGHT_MM = 88;
/** Picture outside the cutting line, so a slightly crooked cut shows no white */
export const BLEED_MM = 1;

const LARGEST_TEXT_MM = 2.6;
const SMALLEST_TEXT_MM = 1.9;
/** Below this size reminder text is left out before the text shrinks further */
const SMALLEST_TEXT_WITH_REMINDER_MM = 2.2;

/** File paths by symbol ("{U}") and by font use. */
export interface CardAssets {
  symbols: Map<string, string>;
  fonts: Record<FontUse, string>;
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Straight quotes become the curly ones used on cards. */
export function curlQuotes(text: string) {
  return text
    .replace(/(^|[\s(—])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s(—“])'/g, '$1‘')
    .replace(/'/g, '’');
}

function drawSymbols(html: string, assets: CardAssets) {
  return html.replace(/\{[^}]+\}/g, (symbol) => {
    const file = assets.symbols.get(symbol);
    if (!file) throw new Error(`No picture for the symbol ${symbol}`);
    return `<img class="symbol" src="${pathToFileURL(file)}">`;
  });
}

function drawParagraphs(text: string, assets: CardAssets, cssClass: string) {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const withReminders = escapeHtml(curlQuotes(line))
        .replace(
          /\([^)]*\)/g,
          (reminder) => `<i class="reminder">${reminder}</i>`,
        )
        // Scryfall marks words that stand out in italic text with asterisks
        .replace(/\*([^*]+)\*/g, '<span class="upright">$1</span>');
      return `<p class="${cssClass}">${drawSymbols(withReminders, assets)}</p>`;
    })
    .join('');
}

/** The crown of a legendary card: it runs around the title bar, with a notch on each side of the arch in the middle. */
const CROWN_SHAPE = `M31.5 2.3 Q28.6 2.35 26.1 3.6 L25.7 3 Q19 4.7 16.8 4.55 Q13.8 4.3 11.6 2.9 Q10.3 3.8 10 4.4 Q6 4.5 3.9 3.2
  Q2.1 5.6 2.1 8.1 L2.15 9 Q3.9 9.2 4.1 10.3 L4.3 11.4 H8 Q20 10.6 31.5 10.6
  Q43 10.6 55 11.4 H58.7 L58.9 10.3 Q59.1 9.2 60.85 9 L60.9 8.1 Q60.9 5.6 59.1 3.2 Q57 4.5 53 4.4 Q52.7 3.8 51.4 2.9
  Q49.2 4.3 46.2 4.55 Q44 4.7 37.3 3 L36.9 3.6 Q34.4 2.35 31.5 2.3 Z`;
const TITLE_BAR_SHAPE = 'M5 4.9 H58 Q59.5 7.45 58 10 H5 Q3.5 7.45 5 4.9 Z';
/** The drop at the left end of the title bar of a two-sided card, with its point to the left */
const SIDE_ICON_SHAPE =
  'M3 7.45 Q5.2 4.2 7.7 4.2 A3.25 3.25 0 0 1 7.7 10.7 Q5.2 10.7 3 7.45 Z';
/** How far the type bar moves down on a card without a text box: to where the box would end */
const TYPE_BAR_SHIFT_MM = 26.6;
const OUTLINE_COLOR = 'rgb(12 11 16 / 0.75)';

/** Shows which side this is, as on real cards: one black triangle on the front, two white ones on the back. */
function drawSideIcon(sideNumber: number | null, bar: string, edge: string) {
  if (!sideNumber) return '';
  const isFront = sideNumber === 1;
  const triangles = isFront
    ? '<path d="M7.4 5.75 L9.2 8.85 H5.6 Z" fill="#000"/>'
    : '<path d="M6.3 6.2 L7.75 8.7 H4.85 Z M7.15 6.2 H10.05 L8.6 8.7 Z" fill="#fff"/>';
  return `<path d="${SIDE_ICON_SHAPE}" fill="${isFront ? '#d5dbe6' : bar}" stroke="${edge}" stroke-width="0.9"/>
    <path d="${SIDE_ICON_SHAPE}" fill="none" stroke="#fff" stroke-width="0.25"/>
    ${triangles}`;
}

/** The lines and bars of the frame. Two colours merge in the middle, from left to right. */
function drawFrame(side: CardSide, cardIndex: number) {
  const colors = side.frameColors.map((color) => FRAME_COLORS[color]);
  const first = colors[0];
  const last = colors[colors.length - 1];
  const isLegendary = side.typeLine.includes('Legendary');
  // As on real cards: under a crown with two colours the title bar is the gold one
  const [firstBar, lastBar] =
    isLegendary && colors.length > 1
      ? [FRAME_COLORS.gold.bar, FRAME_COLORS.gold.bar]
      : [first.bar, last.bar];
  const gradient = (id: string, left: string, right: string) =>
    `<linearGradient id="${id}-${cardIndex}" gradientUnits="userSpaceOnUse" x1="0" x2="${CARD_WIDTH_MM}" y1="0" y2="0">
      <stop offset="0.35" stop-color="${left}"/><stop offset="0.65" stop-color="${right}"/>
    </linearGradient>`;
  const edge = `url(#edge-${cardIndex})`;
  const bar = `url(#bar-${cardIndex})`;
  const shine = `url(#shine-${cardIndex})`;
  /** A coloured shape with light from above and an outline */
  const drawShiny = (shape: string, paint: string, outline: string) =>
    `<path d="${shape}" fill="${paint}"/>
    <path d="${shape}" fill="${shine}" stroke="${outline}" stroke-width="0.3" stroke-linejoin="round"/>`;
  const crown = isLegendary
    ? drawShiny(CROWN_SHAPE, `url(#crown-${cardIndex})`, OUTLINE_COLOR)
    : '';
  const subtitleBar = side.subtitle
    ? `<path d="M8 9.5 H55 L54.2 13.2 Q53.9 13.9 53 13.9 H10 Q9.1 13.9 8.8 13.2 Z"
        fill="#141216" fill-opacity="0.9" stroke="${edge}" stroke-width="0.3"/>`
    : '';
  const powerToughnessBox = side.powerToughness
    ? `<path d="M50.2 80.2 H58.6 Q59.2 82.6 58.6 85 H50.2 Q49.6 82.6 50.2 80.2 Z"
        fill="${bar}" stroke="${edge}" stroke-width="0.45"/>`
    : '';
  const textBox = side.showTextBox
    ? `<path d="M4.7 56.6 H58.3 V83.2 H4.7 Z" fill="#0c0b10" fill-opacity="0.68" stroke="${edge}" stroke-width="0.4"/>`
    : '';
  return `<svg class="frame" viewBox="0 0 ${CARD_WIDTH_MM} ${CARD_HEIGHT_MM}">
    <defs>
      ${gradient('edge', first.edge, last.edge)}
      ${gradient('crown', first.crown, last.crown)}
      ${gradient('bar', firstBar, lastBar)}
      <linearGradient id="shine-${cardIndex}" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0.25"/>
        <stop offset="0.35" stop-color="#fff" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity="0.22"/>
      </linearGradient>
    </defs>
    ${subtitleBar}
    ${crown}
    ${drawShiny(TITLE_BAR_SHAPE, bar, isLegendary ? OUTLINE_COLOR : edge)}
    ${drawSideIcon(side.sideNumber, bar, edge)}
    ${textBox}
    <path d="M4.6 51 H58.4 Q59.9 53.8 58.4 56.6 H4.6 Q3.1 53.8 4.6 51 Z"
      transform="translate(0 ${side.showTextBox ? 0 : TYPE_BAR_SHIFT_MM})"
      fill="#0c0b10" fill-opacity="0.86" stroke="${edge}" stroke-width="0.45"/>
    ${powerToughnessBox}
  </svg>`;
}

function drawCard(side: CardSide, cardIndex: number, assets: CardAssets) {
  const reminderText =
    side.showReminderText === null
      ? 'when-it-fits'
      : side.showReminderText
        ? 'always'
        : 'never';
  return `<section class="card${side.showTextBox ? '' : ' without-text'}${side.sideNumber ? ' two-sided' : ''}" data-name="${escapeHtml(side.title)}" data-reminder-text="${reminderText}">
  <div class="art"><img src="${pathToFileURL(side.artFile)}"
    style="object-position:${escapeHtml(side.artPosition)};transform-origin:${escapeHtml(side.artPosition)};transform:scale(${side.artZoom})"></div>
  <div class="shade"></div>
  <div class="face">
    ${drawFrame(side, cardIndex)}
    <div class="title"><span class="one-line">${escapeHtml(curlQuotes(side.title))}</span><span class="cost">${drawSymbols(side.manaCost.replace(/ \/\/ /g, ''), assets)}</span></div>
    ${side.subtitle ? `<div class="subtitle">${escapeHtml(curlQuotes(side.subtitle))}</div>` : ''}
    <div class="type"><span class="one-line">${escapeHtml(side.typeLine)}</span></div>
    <div class="text${side.powerToughness ? ' above-power' : ''}">
      ${side.showTextBox ? drawParagraphs(side.rulesText, assets, 'rule') : ''}
      ${side.showTextBox ? drawParagraphs(side.flavorText, assets, 'flavor') : ''}
    </div>
    ${side.powerToughness ? `<div class="power">${escapeHtml(side.powerToughness)}</div>` : ''}
    ${side.otherSideHint ? `<div class="other-side" style="border-color:${FRAME_COLORS[side.frameColors[0]].edge}">${drawSymbols(escapeHtml(side.otherSideHint), assets)}</div>` : ''}
    <div class="note">Custom proxy, not for sale</div>
  </div>
</section>`;
}

/** Runs in the page: shrinks names and rules text until they fit. Returns the names of cards whose text still doesn't. */
const FIT_TEXT_SCRIPT = `
async function fitText() {
  await document.fonts.ready;
  await Promise.all([...document.images].map((image) => image.decode()));
  const cardsWithoutRoom = [];
  const setSize = (element, millimetres) => {
    element.style.fontSize = millimetres + 'mm';
  };
  for (const card of document.querySelectorAll('.card')) {
    for (const line of card.querySelectorAll('.one-line')) {
      let size = parseFloat(getComputedStyle(line).fontSize) * 25.4 / 96;
      const content = document.createRange();
      content.selectNodeContents(line);
      const isTooWide = () => content.getBoundingClientRect().width > line.getBoundingClientRect().width - 1;
      while (isTooWide() && size > 1.5)
        setSize(line, (size -= 0.05));
    }
    const text = card.querySelector('.text');
    const fits = () => text.scrollHeight <= text.clientHeight + 1;
    const shrinkTo = (smallest) => {
      let size = ${LARGEST_TEXT_MM};
      setSize(text, size);
      while (!fits() && size > smallest) setSize(text, (size -= 0.05));
      return fits();
    };
    const hideReminders = () => {
      for (const reminder of text.querySelectorAll('.reminder')) reminder.remove();
      for (const paragraph of text.querySelectorAll('p'))
        if (!paragraph.textContent.trim() && !paragraph.querySelector('img')) paragraph.remove();
    };
    const reminderText = card.dataset.reminderText;
    if (reminderText === 'never') hideReminders();
    if (reminderText === 'when-it-fits' && !shrinkTo(${SMALLEST_TEXT_WITH_REMINDER_MM})) hideReminders();
    if (!shrinkTo(${SMALLEST_TEXT_MM})) cardsWithoutRoom.push(card.dataset.name);
  }
  return cardsWithoutRoom;
}`;

const CARD_STYLES = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #fff; -webkit-print-color-adjust: exact; }
.card { position: relative; overflow: hidden; background: #000; color: #fff;
  width: ${CARD_WIDTH_MM + 2 * BLEED_MM}mm; height: ${CARD_HEIGHT_MM + 2 * BLEED_MM}mm; }
.art, .art img, .shade { position: absolute; inset: 0; width: 100%; height: 100%; }
.art img { object-fit: cover; }
.shade { background: linear-gradient(transparent 60%, rgb(0 0 0 / 0.55) 90%, rgb(0 0 0 / 0.9) 95%); }
.face { position: absolute; left: ${BLEED_MM}mm; top: ${BLEED_MM}mm; width: ${CARD_WIDTH_MM}mm; height: ${CARD_HEIGHT_MM}mm; }
.face > * { position: absolute; }
.frame { inset: 0; width: 100%; height: 100%; filter: drop-shadow(0 0.3mm 0.4mm rgb(0 0 0 / 0.6)); }
.title, .type, .subtitle, .power { font-family: 'Card title'; white-space: nowrap; font-variant-numeric: lining-nums; text-shadow: 0 0.2mm 0.3mm #000; }
.title { left: 5.6mm; right: 5mm; top: 4.9mm; height: 5.1mm; font-size: 3.75mm; display: flex; align-items: center; gap: 1mm; }
.two-sided .title { left: 12mm; }
.type { left: 5.4mm; right: 5.4mm; top: 51mm; height: 5.6mm; font-size: 3.05mm; display: flex; align-items: center; }
.without-text .type { top: ${51 + TYPE_BAR_SHIFT_MM}mm; }
.without-text .shade { background: linear-gradient(transparent 80%, rgb(0 0 0 / 0.5)); }
.one-line { flex: 1; min-width: 0; overflow-x: clip; }
/* Trimmed to the height of the capitals, so centring puts the letters themselves in the middle of the bar */
.one-line, .power { text-box: trim-both cap alphabetic; }
.cost { display: flex; gap: 0.3mm; }
.cost .symbol { width: 3.3mm; height: 3.3mm; border-radius: 50%; box-shadow: -0.15mm 0.25mm 0 #000; }
.subtitle { left: 10mm; right: 10mm; top: 10.85mm; height: 2.8mm; line-height: 2.8mm; font: italic 2.15mm/2.8mm 'Card rules'; text-align: center; }
.text { left: 6.2mm; right: 6.2mm; top: 57.4mm; height: 25mm; font-family: 'Card rules'; line-height: 1.17;
  display: flex; flex-direction: column; justify-content: safe center; }
.text.above-power { height: 22.4mm; }
.text p + p { margin-top: 0.5em; }
.text .flavor { font-style: italic; }
.upright { font-style: normal; }
.reminder { font-size: 0.82em; }
.text .rule + .flavor { margin-top: 0.8em; }
.text .symbol { height: 0.82em; width: 0.82em; margin: 0 0.05em; vertical-align: -0.08em; }
.power { left: 50mm; width: 8.8mm; top: 82.6mm; transform: translateY(-50%); font-size: 3.4mm; text-align: center; }
.note { left: 5mm; top: 84mm; font: 1.5mm 'Card rules'; opacity: 0.75; }
.two-sided .note { left: 34mm; }
.other-side { left: 4.7mm; top: 83.7mm; padding: 0 1mm; border: 0.25mm solid; border-radius: 0.6mm; background: #0c0b10; font: 1.9mm/2.5mm 'Card title'; white-space: nowrap; }
.other-side .symbol { width: 1.75mm; height: 1.75mm; margin: 0 0.1mm; vertical-align: -0.25mm; }
`;

function fontFace(family: string, style: string, file: string) {
  return `@font-face { font-family: '${family}'; font-style: ${style}; src: url('${pathToFileURL(file)}'); }`;
}

/** All cards below each other, to take pictures of. */
export function drawCardsPage(sides: CardSide[], assets: CardAssets) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Proxy cards</title>
<style>
${fontFace('Card title', 'normal', assets.fonts.title)}
${fontFace('Card rules', 'normal', assets.fonts.rules)}
${fontFace('Card rules', 'italic', assets.fonts['rules-italic'])}
${CARD_STYLES}
</style>
<script>${FIT_TEXT_SCRIPT}</script></head>
<body>
${sides.map((side, index) => drawCard(side, index, assets)).join('\n')}
</body></html>`;
}
