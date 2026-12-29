/** Makes a proxy card of every picture in a theme's `art/` folder: `npm run proxies -- <theme>` saves pictures to look
 *  at, and `npm run proxies:pdf -- <theme>` puts those pictures on sheets to print. See PLAN.md. */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowserPage } from './browser';
import {
  BLEED_MM,
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  drawCardsPage,
  type CardAssets,
} from './card-html';
import { buildCardSide, sidesOf, type CardSide } from './card-side';
import { readOverrides, type CardOverride, type Overrides } from './overrides';
import { listPictures, type Picture } from './pictures';
import { runTests } from './proxies.test';
import { findCard, findFont, findSymbol, type ScryfallCard } from './scryfall';
import { drawSheetsPage } from './sheet-html';
import { placeOnSheets } from './sheets';

const PROXIES_FOLDER = path.join(process.cwd(), 'proxies');
const CACHE_FOLDER = path.join(PROXIES_FOLDER, 'cache');
const PIXELS_PER_MM_IN_BROWSER = 96 / 25.4;
/** 96 x 6.25 = 600 dots per inch */
const PICTURE_SCALE = 6.25;

/** The overrides by the exact name of the card side. Throws when a name is not a card. */
async function findOverriddenSides(overrides: Overrides) {
  const overrideOfSide = new Map<string, CardOverride>();
  for (const [writtenName, override] of Object.entries(overrides)) {
    const card = await findCard(CACHE_FOLDER, writtenName);
    if (!card)
      throw new Error(`overrides.json: there is no card "${writtenName}"`);
    overrideOfSide.set(sideWithName(card, writtenName).name, override);
  }
  return overrideOfSide;
}

function withoutPunctuation(name: string) {
  return name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** The side a name belongs to; the front when it is the name of the whole card. */
function sideWithName(card: ScryfallCard, name: string) {
  const sides = sidesOf(card);
  return (
    sides.find(
      (side) => withoutPunctuation(side.name) === withoutPunctuation(name),
    ) ?? sides[0]
  );
}

async function buildSideOfPicture(
  picture: Picture,
  overrideOfSide: Map<string, CardOverride>,
): Promise<CardSide> {
  const fileName = path.basename(picture.filePath);
  const card = await findCard(CACHE_FOLDER, picture.cardName);
  if (!card)
    throw new Error(`${fileName}: there is no card "${picture.cardName}"`);
  const sideIndex =
    picture.side === null
      ? sidesOf(card).indexOf(sideWithName(card, picture.cardName))
      : picture.side - 1;
  const side = sidesOf(card)[sideIndex];
  if (!side) throw new Error(`${fileName}: ${card.name} has only one side`);
  const override = overrideOfSide.get(side.name) ?? {};
  if (!override.printing)
    return buildCardSide(card, side, override, picture.filePath);

  const printing = await findCard(
    CACHE_FOLDER,
    picture.cardName,
    override.printing,
  );
  if (printing?.name !== card.name)
    throw new Error(
      `overrides.json: "${override.printing}" is not a printing of ${card.name}`,
    );
  return buildCardSide(
    printing,
    sidesOf(printing)[sideIndex],
    override,
    picture.filePath,
  );
}

async function collectAssets(sides: CardSide[]): Promise<CardAssets> {
  const fontFolder = path.join(PROXIES_FOLDER, 'fonts');
  const allText = sides
    .map(
      (side) =>
        side.manaCost +
        side.rulesText +
        side.flavorText +
        (side.otherSideHint ?? ''),
    )
    .join('');
  const symbols = new Map<string, string>();
  for (const symbol of new Set(allText.match(/\{[^}]+\}/g) ?? []))
    symbols.set(symbol, await findSymbol(CACHE_FOLDER, symbol));
  return {
    symbols,
    fonts: {
      title: await findFont(fontFolder, CACHE_FOLDER, 'title'),
      rules: await findFont(fontFolder, CACHE_FOLDER, 'rules'),
      'rules-italic': await findFont(fontFolder, CACHE_FOLDER, 'rules-italic'),
    },
  };
}

/** The same kind of name as the pictures in `art/`: "sink_into_stupor_2.jpg". The PDF reads the card and side from it. */
function cardFileName(side: CardSide) {
  const name = side.frontName
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/[ -]+/g, '_');
  return side.sideNumber ? `${name}_${side.sideNumber}.jpg` : `${name}.jpg`;
}

/** Pictures of cards that are no longer in `art/` would still be printed, so say so. */
function warnAboutOldPictures(cardsFolder: string, newFileNames: string[]) {
  const oldPictures = listPictures(cardsFolder)
    .map((picture) => path.basename(picture.filePath))
    .filter((fileName) => !newFileNames.includes(fileName));
  if (oldPictures.length > 0)
    console.log(
      `Not in the art folder any more: ${oldPictures.join(', ')}. Delete them from the cards folder to keep them out of the PDF.`,
    );
}

/** Saves each card as a picture, with the bleed that the PDF needs around it. */
async function saveCardPictures(themeFolder: string) {
  const sides = await buildSides(themeFolder);
  const cardsFolder = path.join(themeFolder, 'output', 'cards');
  const pageFile = path.join(themeFolder, 'output', 'cards.html');
  fs.mkdirSync(cardsFolder, { recursive: true });
  fs.writeFileSync(pageFile, drawCardsPage(sides, await collectAssets(sides)));
  await withBrowserPage(String(pathToFileURL(pageFile)), async (page) => {
    const cardsWithoutRoom = await page.evaluate<string[]>('fitText()');
    if (cardsWithoutRoom.length > 0)
      throw new Error(`The text does not fit: ${cardsWithoutRoom.join(', ')}`);
    const widthWithBleed = CARD_WIDTH_MM + 2 * BLEED_MM;
    const heightWithBleed = CARD_HEIGHT_MM + 2 * BLEED_MM;
    for (const [index, side] of sides.entries()) {
      const picture = await page.screenshot(
        {
          x: 0,
          y: index * heightWithBleed * PIXELS_PER_MM_IN_BROWSER,
          width: widthWithBleed * PIXELS_PER_MM_IN_BROWSER,
          height: heightWithBleed * PIXELS_PER_MM_IN_BROWSER,
        },
        PICTURE_SCALE,
      );
      fs.writeFileSync(path.join(cardsFolder, cardFileName(side)), picture);
    }
  });
  console.log(`${sides.length} cards saved in ${cardsFolder}`);
  warnAboutOldPictures(cardsFolder, sides.map(cardFileName));
}

/** Saves the A4 sheets to print. They hold exactly the pictures in `output/cards/`. */
async function savePdf(themeFolder: string) {
  const cardsFolder = path.join(themeFolder, 'output', 'cards');
  const pictures = fs.existsSync(cardsFolder) ? listPictures(cardsFolder) : [];
  if (pictures.length === 0)
    throw new Error('No cards yet. Run `npm run proxies -- <theme>` first.');
  const sheets = placeOnSheets(pictures);
  const pageFile = path.join(themeFolder, 'output', 'print.html');
  const pdfFile = path.join(themeFolder, 'output', 'print.pdf');
  fs.writeFileSync(pageFile, drawSheetsPage(sheets));
  await withBrowserPage(String(pathToFileURL(pageFile)), async (page) => {
    await page.evaluate(
      'Promise.all([...document.images].map((image) => image.decode())).then(() => true)',
    );
    fs.writeFileSync(pdfFile, await page.printToPdf());
  });
  console.log(
    `${pictures.length} cards on ${sheets.length} A4 sheets: ${pdfFile}\nPrint at 100% ("Actual size"), not "Fit to page".`,
  );
}

/** A theme is a folder in `proxies/sets/`, or the path of a folder anywhere else. */
function findThemeFolder(theme: string) {
  const folder = [path.join(PROXIES_FOLDER, 'sets', theme), theme].find(
    (candidate) => fs.existsSync(candidate),
  );
  if (!folder) throw new Error(`No theme "${theme}" in proxies/sets/`);
  return folder;
}

async function buildSides(themeFolder: string): Promise<CardSide[]> {
  const pictures = listPictures(path.join(themeFolder, 'art'));
  if (pictures.length === 0) throw new Error('No pictures in the art folder');
  const overrideOfSide = await findOverriddenSides(
    readOverrides(path.join(themeFolder, 'overrides.json')),
  );
  const sides: CardSide[] = [];
  const problems: string[] = [];
  for (const picture of pictures) {
    try {
      sides.push(await buildSideOfPicture(picture, overrideOfSide));
    } catch (error) {
      problems.push((error as Error).message);
    }
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return sides;
}

const USAGE = `npm run proxies -- <theme>       a picture of each card, to look at
npm run proxies:pdf -- <theme>   the A4 sheets to print
npm run proxies -- --test        the tests`;

async function main() {
  const commandArguments = process.argv.slice(2);
  if (commandArguments[0] === '--test') return runTests();
  const makesPdf = commandArguments[0] === 'pdf';
  const theme = commandArguments[makesPdf ? 1 : 0];
  if (!theme) throw new Error(USAGE);
  const themeFolder = findThemeFolder(theme);
  if (makesPdf) await savePdf(themeFolder);
  else await saveCardPictures(themeFolder);
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
