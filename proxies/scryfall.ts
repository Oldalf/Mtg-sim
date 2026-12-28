/** Card data, mana symbols and fonts from the web. Everything is saved in `cache/`, so each thing is fetched once. */
import * as fs from 'node:fs';
import * as path from 'node:path';

/** One side of a card, with the Scryfall fields the tool uses. */
export interface ScryfallSide {
  name: string;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  flavor_text?: string;
  power?: string;
  toughness?: string;
}

export interface ScryfallCard extends ScryfallSide {
  layout: string;
  color_identity: string[];
  card_faces?: ScryfallSide[];
}

const REQUEST_HEADERS = {
  'User-Agent': 'proxy-card-tool/1.0',
  Accept: '*/*',
};
/** Scryfall refused requests every 120 ms after about 60 of them. */
const PAUSE_BETWEEN_REQUESTS_MS = 600;
const PAUSE_WHEN_REFUSED_MS = 60_000;
const MAX_ATTEMPTS = 3;
const TOO_MANY_REQUESTS = 429;

function pause(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Asks for one thing at a time, and waits when the server says it was too fast. Null when it does not exist. */
async function download(url: string): Promise<Buffer | null> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await pause(PAUSE_BETWEEN_REQUESTS_MS);
    const response = await fetch(url, { headers: REQUEST_HEADERS });
    if (response.ok) return Buffer.from(await response.arrayBuffer());
    if (response.status === 404) return null;
    if (response.status !== TOO_MANY_REQUESTS)
      throw new Error(`${url} answered ${response.status}`);
    if (attempt < MAX_ATTEMPTS) {
      console.log('Scryfall asks us to slow down: waiting a minute...');
      await pause(PAUSE_WHEN_REFUSED_MS);
    }
  }
  throw new Error('Scryfall gets too many requests. Try again later.');
}

/** The path of the saved file, downloaded first when it is not in the cache. Null when it does not exist. */
async function cachedFile(filePath: string, url: string) {
  if (fs.existsSync(filePath)) return filePath;
  const content = await download(url);
  if (!content) return null;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
  return filePath;
}

/** Finds a card by name. Scryfall ignores case, accents and punctuation, and also knows the name of a second side.
 *  `printing` ("sld 2488") picks one printing, whose flavor text is then used. */
export async function findCard(
  cacheFolder: string,
  cardName: string,
  printing?: string,
): Promise<ScryfallCard | null> {
  const [setCode, collectorNumber] = printing?.trim().split(/\s+/) ?? [];
  const url = printing
    ? `https://api.scryfall.com/cards/${encodeURIComponent(setCode)}/${encodeURIComponent(collectorNumber)}`
    : `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(cardName)}`;
  const cacheName = (printing ?? cardName)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_');
  const filePath = await cachedFile(
    path.join(
      cacheFolder,
      printing ? 'printings' : 'cards',
      `${cacheName}.json`,
    ),
    url,
  );
  if (!filePath) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/** The picture file of a mana symbol, such as "{U}" or "{U/B}". */
export async function findSymbol(cacheFolder: string, symbol: string) {
  const symbolName = symbol.replace(/[{}/]/g, '');
  const filePath = await cachedFile(
    path.join(cacheFolder, 'symbols', `${symbolName}.svg`),
    `https://svgs.scryfall.io/card-symbols/${symbolName}.svg`,
  );
  if (!filePath) throw new Error(`Scryfall has no symbol ${symbol}`);
  return filePath;
}

export type FontUse = 'title' | 'rules' | 'rules-italic';

/** One free font family for the whole card, so the title and the rules text don't clash. */
const GOOGLE_FONTS: Record<FontUse, string> = {
  title: 'Spectral:wght@700',
  rules: 'Spectral:wght@500',
  'rules-italic': 'Spectral:ital,wght@1,500',
};

/** The font file for a use: `fonts/title.ttf` (or .otf, .woff2) when there is one, otherwise the free font. */
export async function findFont(
  fontFolder: string,
  cacheFolder: string,
  use: FontUse,
) {
  const ownFont = ['ttf', 'otf', 'woff2']
    .map((extension) => path.join(fontFolder, `${use}.${extension}`))
    .find((filePath) => fs.existsSync(filePath));
  if (ownFont) return ownFont;
  const savedFont = path.join(cacheFolder, 'fonts', `${use}.ttf`);
  if (fs.existsSync(savedFont)) return savedFont;
  const styleSheet = await download(
    `https://fonts.googleapis.com/css2?family=${GOOGLE_FONTS[use]}`,
  );
  const fontUrl = styleSheet?.toString('utf8').match(/url\((.*?)\)/)?.[1];
  const filePath = fontUrl && (await cachedFile(savedFont, fontUrl));
  if (!filePath) throw new Error(`Could not download the ${use} font`);
  return filePath;
}
