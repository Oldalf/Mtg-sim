/**
 * Card definitions shared by every deck: costs, the CardDef of each card, tokens, and reading decklists.
 *
 * Base data (mana cost, types, power, oracle text) is read from data/cards.json: only the cards the lists use,
 * taken from Scryfall's bulk data by scryfall.ts.
 * The card facts that hold in any deck (lands, rocks, cost reducers, counters, tutors, draw spells) are in
 * card-facts.ts.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  ADVENTURE,
  FILTER_COLOURS,
  KNOWN,
  LANDS,
  LandInfo,
  MDFC_LAND_BACK,
  ROCKS,
} from './card-facts';
import { readLandFromText } from './land-text';
import type { TokenFace } from '../../shared/game-log-types';
import type { CardPrintRef } from '../../shared/card-types';

/** Repo root: dist/sim.js lives one folder below it. */
export const ROOT = path.resolve(__dirname, '..');
export const DATA = path.join(ROOT, 'data', 'cards.json');

// ------------------------------------------------------------------ costs
/** A mana cost; X counts as 0. `hybrid` holds the symbols that can be paid two ways, each as its two letters:
 *  "UB" is {U/B}, "RG" is {R/G}, and "BP" is {B/P} ({B} or 2 life). */
export class Cost {
  constructor(
    public generic = 0,
    public blue = 0,
    public black = 0,
    public hybrid: readonly string[] = [],
    public white = 0,
    public red = 0,
    public green = 0,
  ) {}

  static parse(costText: string | undefined | null): Cost {
    const cost = new Cost();
    for (const match of (costText ?? '').matchAll(/\{([^}]+)\}/g)) {
      const sym = match[1];
      if (/^\d+$/.test(sym)) cost.generic += parseInt(sym, 10);
      else if (sym === 'U') cost.blue += 1;
      else if (sym === 'B') cost.black += 1;
      else if (sym === 'W') cost.white += 1;
      else if (sym === 'R') cost.red += 1;
      else if (sym === 'G') cost.green += 1;
      else if (sym.includes('/')) {
        const options = sym.replace(/\//g, '');
        // ({2/W}: no card of ours has it; the 2 generic is what it costs without its colour)
        if (options.startsWith('2')) cost.generic += 2;
        else cost.hybrid = [...cost.hybrid, options];
      } else if (sym === 'C') cost.generic += 1;
      else if (sym === 'X') {
        /* X = 0 in the library */
      } else cost.generic += 1; // anything else (snow...): treat as generic
    }
    return cost;
  }

  plus(cost: Cost): Cost {
    return new Cost(
      this.generic + cost.generic,
      this.blue + cost.blue,
      this.black + cost.black,
      [...this.hybrid, ...cost.hybrid],
      this.white + cost.white,
      this.red + cost.red,
      this.green + cost.green,
    );
  }

  /** The same coloured pips with a different generic part (cost reducers, commander tax). */
  withGeneric(generic: number): Cost {
    return new Cost(
      generic,
      this.blue,
      this.black,
      this.hybrid,
      this.white,
      this.red,
      this.green,
    );
  }

  get manaValue(): number {
    return (
      this.generic +
      this.blue +
      this.black +
      this.hybrid.length +
      this.white +
      this.red +
      this.green
    );
  }

  toString(): string {
    return (
      `{${this.generic}}` +
      'W'.repeat(this.white) +
      'U'.repeat(this.blue) +
      'B'.repeat(this.black) +
      'R'.repeat(this.red) +
      'G'.repeat(this.green) +
      this.hybrid
        .map((pip) => (pip === 'UB' ? 'H' : `(${pip[0]}/${pip[1]})`))
        .join('')
    );
  }
}

/** A deck tells the engine which extra cards it has rules for (they skip the generic model). */
export function registerKnown(names: Iterable<string>): void {
  for (const name of names) KNOWN.add(name);
  CACHE.clear();
}

// ------------------------------------------------------------------ card definitions
/** One entry of data/cards.json (written by scryfall.ts). The engine only reads the first group of fields. */
export interface CardData {
  name?: string;
  mana_cost?: string;
  type_line?: string;
  oracle?: string;
  power?: string | null;
  toughness?: string | null;
  keywords?: string[];
  /** The rest is kept for the tools: the full name and the Scryfall ids (for images later). */
  full_name?: string;
  layout?: string;
  oracle_id?: string;
  scryfall_id?: string;
  back?: {
    name: string;
    mana_cost: string;
    type_line: string;
    oracle: string;
  };
}

/** A modal double-faced card's land side, read from the back face's text (Bala Ged Recovery // Bala Ged Sanctuary),
 *  or null when the back is not a land. MDFC_LAND_BACK overrides it for the cards it names. */
function landOnBackFace(cardData: CardData): LandInfo | null {
  const back = cardData.back;
  if (
    cardData.layout !== 'modal_dfc' ||
    !back ||
    !/\bLand\b/.test(back.type_line)
  )
    return null;
  return readLandFromText(back.oracle, back.type_line);
}

const TYPE_WORDS = [
  'land',
  'creature',
  'artifact',
  'enchantment',
  'instant',
  'sorcery',
  'planeswalker',
  'legendary',
];

/** The colour of a card whose cost doesn't show it (Scryfall's colour indicator). */
const COLOUR_INDICATORS: Record<string, 'U' | 'G'> = {
  'Pact of Negation': 'U',
  "Summoner's Pact": 'G',
  'Dryad Arbor': 'G',
};

/** The key a card keeps its engine card rules under once looked up (rulesOf in engine/card-rules/card-rules.ts). A
 *  symbol keeps it out of the card's JSON, which tests print. */
export const CARD_RULES = Symbol('card rules');

export class CardDef {
  /** Its engine card rules: undefined until rulesOf looks them up, null when it has none. Declared here so every
   *  card has the same shape (the static-effect hooks read it at every power and mana check). */
  [CARD_RULES]: unknown = undefined;
  readonly types: Set<string>;
  readonly cost: Cost;
  readonly manaValue: number;
  readonly power: number;
  readonly toughness: number;
  /** Scryfall keywords, lower case (flying, menace, deathtouch, haste, ...). */
  readonly keywords: Set<string>;
  readonly flying: boolean;
  readonly haste: boolean;
  /** A token's definition (made by makeToken), not a real card. */
  readonly isToken: boolean;
  /** The name the game log uses: the card's name, or what a marker token stands for ("Illusion" for Aesi's
   *  "Illusion army"). */
  readonly logName: string;
  /** A creature token's face for the game log; null for cards and tokens that are not creatures. */
  readonly tokenFace: TokenFace | null;
  readonly isBlue: boolean;
  readonly oracle: string;
  readonly known: boolean;
  readonly land: LandInfo | null;
  readonly mdfcLand: LandInfo | null;
  readonly adventure: [string, string, string] | null;
  readonly rock: string | null;
  readonly isInstantOrSorcery: boolean;
  readonly isInstant: boolean;
  readonly isSorcery: boolean;
  readonly isCreature: boolean;

  constructor(
    readonly name: string,
    data: CardData | undefined,
    loggedAs: TokenLogging | null = null,
  ) {
    this.logName = loggedAs?.name ?? name;
    this.tokenFace = loggedAs?.face ?? null;
    const cardData = data ?? {};
    const typeLine = (cardData.type_line ?? '').toLowerCase();
    this.types = new Set(
      TYPE_WORDS.filter((typeWord) => typeLine.includes(typeWord)),
    );
    this.cost = Cost.parse(cardData.mana_cost);
    this.manaValue = this.cost.manaValue;
    const powerText = cardData.power;
    this.power =
      powerText && /^\d+$/.test(String(powerText))
        ? parseInt(String(powerText), 10)
        : 0;
    const toughnessText = cardData.toughness;
    this.toughness =
      toughnessText && /^\d+$/.test(String(toughnessText))
        ? parseInt(String(toughnessText), 10)
        : 0;
    this.keywords = new Set(
      (cardData.keywords ?? []).map((keyword) => keyword.toLowerCase()),
    );
    this.flying = this.keywords.has('flying');
    this.haste = this.keywords.has('haste');
    this.isToken = !!(cardData as { token?: boolean }).token;
    this.isBlue =
      this.cost.blue > 0 ||
      hasHybridSymbolOf(this.cost, 'U') ||
      COLOUR_INDICATORS[name] === 'U';
    this.oracle = cardData.oracle ?? '';
    this.known = KNOWN.has(name);
    let land: LandInfo | null = LANDS[name] ?? null;
    if (land === null && this.types.has('land'))
      land = readLandFromText(this.oracle, typeLine); // unknown land -> generic
    this.land = land;
    this.mdfcLand = MDFC_LAND_BACK[name] ?? landOnBackFace(cardData);
    this.adventure = ADVENTURE[name] ?? null;
    let rock: string | null = ROCKS[name] ?? null;
    if (
      rock === null &&
      !this.known &&
      this.types.has('artifact') &&
      this.oracle.includes('{T}: Add')
    )
      rock =
        this.oracle.includes('any color') || / or \{[WUBRG]\}/.test(this.oracle)
          ? 'A'
          : 'C';
    this.rock = rock;
    this.isInstant = this.types.has('instant');
    this.isSorcery = this.types.has('sorcery');
    this.isInstantOrSorcery = this.isInstant || this.isSorcery;
    this.isCreature = this.types.has('creature');
  }

  /** A black mana symbol in its cost (a getter, so it stays out of dumps of the card). */
  get isBlack(): boolean {
    return this.cost.black > 0 || hasHybridSymbolOf(this.cost, 'B');
  }
  toString(): string {
    return this.name;
  }
}

/** Does a hybrid or Phyrexian symbol of the cost have this colour (by letter)? The card is that colour too. */
export function hasHybridSymbolOf(cost: Cost, colourLetter: string): boolean {
  return cost.hybrid.some((pip) => pip.includes(colourLetter));
}

/** How many {W}, {U}, {B}, {R} or {G} symbols (by letter) a cost has. Hybrid symbols are not counted. */
export function colouredPips(cost: Cost, colourLetter: string): number {
  switch (colourLetter) {
    case 'W':
      return cost.white;
    case 'U':
      return cost.blue;
    case 'B':
      return cost.black;
    case 'R':
      return cost.red;
    case 'G':
      return cost.green;
    default:
      return 0;
  }
}

/** The devotion a Theros god needs to be a creature: to these colours together, at least this much. */
export interface DevotionNeeded {
  colours: ('W' | 'U' | 'B' | 'R' | 'G')[];
  atLeast: number;
}

const COLOUR_LETTER: Record<string, 'W' | 'U' | 'B' | 'R' | 'G'> = {
  white: 'W',
  blue: 'U',
  black: 'B',
  red: 'R',
  green: 'G',
};
const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

// (kept apart from CardDef, read once per card: a CardDef's fields show in tests that print one)
const DEVOTION_NEEDED = new Map<CardDef, DevotionNeeded | null>();

/** A Theros god: the devotion it needs to be a creature (null for every other card). */
export function devotionToBeCreature(card: CardDef): DevotionNeeded | null {
  let needed = DEVOTION_NEEDED.get(card);
  if (needed === undefined) {
    needed = readDevotionToBeCreature(card.oracle);
    DEVOTION_NEEDED.set(card, needed);
  }
  return needed;
}

/** "As long as your devotion to white and blue is less than seven, Ephara isn't a creature." */
function readDevotionToBeCreature(oracle: string): DevotionNeeded | null {
  const match =
    /As long as your devotion to ([a-z ]+?) is less than (\w+), [^.]* isn't a creature/.exec(
      oracle,
    );
  if (!match) return null;
  const colours = match[1]
    .split(' and ')
    .map((colourWord) => COLOUR_LETTER[colourWord.trim()]);
  const atLeast = NUMBER_WORDS.indexOf(match[2]);
  if (colours.some((colour) => colour === undefined) || atLeast < 0)
    return null;
  return { colours, atLeast };
}

/** How a token is written in the game log: its name there and its face. */
interface TokenLogging {
  name: string;
  face: TokenFace | null;
}

/** A marker token logged as what it stands for: Aesi's "Illusion army" (999/999, so the sim knows a win is coming)
 *  is logged as an Illusion 1/1 with 999 copies. Its colours and keywords are the marker's. */
export interface MarkerLogging {
  name: string;
  power: number;
  toughness: number;
  copies: number;
}

/** "black green" -> ["black", "green"]. */
const colourWords = (colour: string): string[] =>
  colour.toLowerCase().split(/\s+/).filter(Boolean);

/** A token's definition, e.g. makeToken("Zombie", 2, 2, "black"). Same name and stats = same definition. */
export function makeToken(
  name: string,
  power: number,
  toughness: number,
  colour = '',
  keywords: string[] = [],
  options: { loggedAs?: MarkerLogging } = {},
): CardDef {
  const key = `token:${name}:${power}/${toughness}:${keywords.join(',')}`;
  let card = CACHE.get(key);
  if (card === undefined) {
    const marker = options.loggedAs;
    const face: TokenFace = {
      power: marker?.power ?? power,
      toughness: marker?.toughness ?? toughness,
      colours: colourWords(colour),
      keywords: keywords.map((keyword) => keyword.toLowerCase()),
      ...(marker ? { copies: marker.copies } : {}),
    };
    card = new CardDef(
      name,
      {
        name,
        type_line: `Token Creature — ${name} ${colour}`.trim(),
        power: String(power),
        toughness: String(toughness),
        keywords,
        token: true,
      } as CardData,
      { name: marker?.name ?? name, face },
    );
    CACHE.set(key, card);
  }
  return card;
}

/** The type lines of token copies whose creature types were changed (makeTokenCopy); hasCreatureType reads them. */
const COPY_TYPE_LINES = new WeakMap<CardDef, string>();

/** What a token copy is "except" (rule 707.9b; Ardyn's Starscourge: "except it's a 5/5 black Demon"). */
export interface CopyException {
  power: number;
  toughness: number;
  /** Unset: the card's own colours and creature types (Saw in Half changes power and toughness only). */
  colour?: string;
  creatureTypes?: string[];
}

/** A token copy of a card, except it has this power, toughness, colour and these creature types (Starscourge). It
 *  keeps the card's name (so its rules), cost, text, keywords, card types and supertypes; its creature types are the
 *  new ones only. Enter it as a token (createTokens). Same card and exception = same definition.
 *  CHECK WHEN ANOTHER DECK PLAYS IT: its colours are the new one plus the colours of its cost (coloursOf reads the
 *  cost); the rule: the new colour only. */
export function makeTokenCopy(card: CardDef, except: CopyException): CardDef {
  const key = `copy:${card.name}:${except.power}/${except.toughness}:${except.colour}:${except.creatureTypes?.join(' ')}`;
  let copy = CACHE.get(key);
  if (copy === undefined) {
    const data = cardDatabase()[card.name] ?? {};
    const cardTypes = (data.type_line ?? 'Creature').split(' — ')[0];
    const typeLine = except.creatureTypes
      ? `${cardTypes} — ${except.creatureTypes.join(' ')}`
      : (data.type_line ?? cardTypes);
    copy = new CardDef(
      card.name,
      {
        ...data,
        type_line: typeLine,
        power: String(except.power),
        toughness: String(except.toughness),
      },
      {
        name: card.logName,
        face: {
          power: except.power,
          toughness: except.toughness,
          colours: except.colour
            ? colourWords(except.colour)
            : (card.tokenFace?.colours ?? []),
          keywords: [...card.keywords],
        },
      },
    );
    COPY_TYPE_LINES.set(copy, typeLine);
    CACHE.set(key, copy);
  }
  return copy;
}

/** An artifact token: Treasure, Food, Clue, or with power and toughness an artifact creature (a Servo).
 *  Colourless. Same name and stats = same definition. */
export function makeArtifactToken(
  name: string,
  power: number | null = null,
  toughness = 0,
): CardDef {
  const key = `artifact token:${name}:${power}/${toughness}`;
  let card = CACHE.get(key);
  if (card === undefined) {
    const isCreature = power !== null;
    const face: TokenFace | null = isCreature
      ? { power, toughness, colours: [], keywords: [] }
      : null;
    card = new CardDef(
      name,
      {
        name,
        type_line: `Token Artifact${isCreature ? ' Creature' : ''} — ${name}`,
        token: true,
        power: isCreature ? String(power) : null,
        toughness: isCreature ? String(toughness) : null,
      } as CardData,
      { name, face },
    );
    CACHE.set(key, card);
  }
  return card;
}

let cardDatabaseCache: Record<string, CardData> | null = null;

export function cardDatabase(): Record<string, CardData> {
  if (cardDatabaseCache === null)
    cardDatabaseCache = JSON.parse(fs.readFileSync(DATA, 'utf-8')) as Record<
      string,
      CardData
    >;
  return cardDatabaseCache;
}

/** Is this subtype on the card's type line (Equipment, Elf, ...)? Case ignored. */
export function hasSubtype(card: CardDef, subtype: string): boolean {
  const typeLine = cardDatabase()[card.name]?.type_line ?? '';
  const subtypes = typeLine.split('—')[1] ?? '';
  return subtypes.toLowerCase().split(/\s+/).includes(subtype.toLowerCase());
}

/** Read data/cards.json again (after cards were added to it). */
export function reloadCardDatabase(): void {
  cardDatabaseCache = null;
  CACHE.clear();
}

const CACHE = new Map<string, CardDef>();

/** The card definition for a name ("Front // Back" names use the front face). Fast: cached. */
export function get(name: string): CardDef {
  let card = CACHE.get(name);
  if (card !== undefined) return card;
  const key = name.split(' // ')[0].trim();
  card = CACHE.get(key);
  if (card === undefined) {
    card = new CardDef(key, cardDatabase()[key]);
    CACHE.set(key, card);
  }
  CACHE.set(name, card);
  return card;
}

/** The back faces made so far (backFaceOf), each with its front face. */
const FRONT_OF_BACK_FACE = new Map<CardDef, CardDef>();
const BACK_FACE_OF_FRONT = new Map<CardDef, CardDef>();

/** A modal double-faced card's back face when it is not a land (Birgi's Harnfel, Horn of Bounty), or a split card's
 *  other half when it is an instant or sorcery cast from hand (Death of Life // Death; not a Room, not aftermath): a
 *  card of its own, cast instead of the front (GameCore.castBackFace). Null for any other card. Off the battlefield
 *  it is the front again (frontOfBackFace). */
export function backFaceOf(card: CardDef): CardDef | null {
  const known = BACK_FACE_OF_FRONT.get(card);
  if (known) return known;
  const cardData = cardDatabase()[card.name];
  const back = cardData?.back;
  if (
    !back ||
    !(isModalBackFace(card, cardData) || isSplitHalf(cardData.layout, back))
  )
    return null;
  const backFace = new CardDef(back.name, { ...back });
  BACK_FACE_OF_FRONT.set(card, backFace);
  FRONT_OF_BACK_FACE.set(backFace, card);
  return backFace;
}

function isModalBackFace(
  card: CardDef,
  cardData: { layout?: string },
): boolean {
  return cardData.layout === 'modal_dfc' && !card.mdfcLand;
}

/** The second half of a split card, cast from hand like the first (not aftermath, which is cast from the graveyard). */
function isSplitHalf(
  layout: string | undefined,
  back: { type_line?: string; oracle?: string },
): boolean {
  return (
    layout === 'split' &&
    /Instant|Sorcery/.test(back.type_line ?? '') &&
    !/Aftermath/.test(back.oracle ?? '')
  );
}

/** The front face of a back face made by backFaceOf, or null for any other card. */
export function frontOfBackFace(card: CardDef): CardDef | null {
  return FRONT_OF_BACK_FACE.get(card) ?? null;
}

/** "Cycling {2}" in the card's text: the cost, or null if it has no cycling (landcycling is not cycling). */
export function cyclingCost(card: CardDef): Cost | null {
  const match = card.oracle.match(/(?:^|\n)Cycling ((?:\{[^}]+\})+)/);
  return match ? Cost.parse(match[1]) : null;
}

/** "Transmute {1}{U}{U}" in the card's text: the cost, or null if it has no transmute. */
export function transmuteCost(card: CardDef): Cost | null {
  const match = card.oracle.match(/(?:^|\n)Transmute ((?:\{[^}]+\})+)/);
  return match ? Cost.parse(match[1]) : null;
}

/** "Wizardcycling {2}" in the card's text: the cost, or null. */
export function wizardcyclingCost(card: CardDef): Cost | null {
  const match = card.oracle.match(/(?:^|\n)Wizardcycling ((?:\{[^}]+\})+)/);
  return match ? Cost.parse(match[1]) : null;
}

/** Is the card a creature of this type ("Demon", "Vampire")? A token has the types in its name ("Zombie Druid");
 *  a card reads its type line, a token copy its own (makeTokenCopy). (Edgar's isVampire predates this and does the
 *  same.) */
export function hasCreatureType(card: CardDef, creatureType: string): boolean {
  if (card.isToken) return card.name.split(' ').includes(creatureType);
  const typeLine =
    COPY_TYPE_LINES.get(card) ?? cardDatabase()[card.name]?.type_line ?? '';
  return typeLine.includes(creatureType);
}

/** The creature types on the card's type line ("Legendary Creature — Human Wizard": Human, Wizard); a token copy
 *  reads its own type line like hasCreatureType. */
export function creatureTypesOf(card: CardDef): string[] {
  const typeLine = card.isToken
    ? card.name
    : (COPY_TYPE_LINES.get(card) ?? cardDatabase()[card.name]?.type_line ?? '');
  const subtypes = card.isToken ? typeLine : (typeLine.split('—')[1] ?? '');
  return subtypes.split(/[\s/]+/).filter((word) => word.length > 0);
}

/** Do two creatures share a creature type? */
export function sharesCreatureType(first: CardDef, second: CardDef): boolean {
  const secondTypes = creatureTypesOf(second);
  return creatureTypesOf(first).some((type) => secondTypes.includes(type));
}

/** Does the card say it attacks each combat if able ("This creature attacks...", "Ruric Thar attacks...")? */
export function attacksEachCombat(card: CardDef): boolean {
  return card.oracle.split('\n').some((line) => {
    const match = /^(.+) attacks each combat if able\.$/.exec(line);
    return (
      match !== null &&
      (match[1] === 'This creature' || card.name.startsWith(match[1]))
    );
  });
}

/** Does the card make every creature attack each combat if able (Thantis, the Warweaver)? */
export function makesAllCreaturesAttack(card: CardDef): boolean {
  return /^All creatures (?:[^.\n]* and )?attack each combat if able\./m.test(
    card.oracle,
  );
}

/** Does a land card make this colour? Fetch lands count for every colour (they find a basic), "A" lands make all. */
export function landMakes(card: CardDef, colour: string): boolean {
  const land = card.land ?? card.mdfcLand;
  if (!land) return false;
  const mana = land.mana;
  if (mana === 'A' || mana === '') return mana === 'A' || !!land.special; // any colour / a fetch land
  if (mana in FILTER_COLOURS) return FILTER_COLOURS[mana].includes(colour);
  return mana.split(/[/]|(?=[A-Z])/).includes(colour) || mana.includes(colour);
}

export interface Decklist {
  commanders: string[];
  library: string[];
  missing: string[]; // no card data
  generic: string[]; // no special rules: played by type
  /** card name -> the decklist section it's listed under (lower case, e.g. "removal") */
  sections: Record<string, string>;
  /** card name -> the print its first line names (Archidekt's form: "1x Sol Ring (c21) 263"); only cards with one */
  prints: Record<string, CardPrintRef>;
}

/** One line of a decklist that holds cards: "1x Sol Ring", "2 Island", "1x Sol Ring (c21) 263". */
export interface DecklistLine {
  count: number;
  /** The card's name: the front face of a double-faced card, with no print. */
  name: string;
  /** What follows the count as written (the name with its "// Back" face and print), for rewriting the line. */
  writtenText: string;
  print?: CardPrintRef;
}

/** Archidekt's print suffix: the set code in brackets, then the collector number. */
const PRINT_SUFFIX = /\s+\(([A-Za-z0-9]+)\)\s+(\S+)$/;

/** The one reader of a card line. Null for anything else (a blank line, a comment, a section heading). */
export function parseDecklistLine(rawLine: string): DecklistLine | null {
  const line = rawLine.trim();
  if (!line || line.startsWith('#')) return null;
  const match = /^(\d+)\s*x?\s+(.+)$/.exec(line);
  if (!match) return null;
  const writtenText = match[2];
  const suffix = PRINT_SUFFIX.exec(writtenText);
  const nameText = suffix ? writtenText.slice(0, suffix.index) : writtenText;
  return {
    count: parseInt(match[1], 10),
    name: nameText.split(' // ')[0].trim(),
    writtenText,
    ...(suffix
      ? {
          print: {
            set: suffix[1].toLowerCase(),
            collectorNumber: suffix[2],
          },
        }
      : {}),
  };
}

/** A card line with its print set to `print`, or with no print for null. Nothing else in the line changes. */
export function rewritePrintInLine(
  line: string,
  print: CardPrintRef | null,
): string {
  const endSpace = /\s*$/.exec(line)![0];
  const body = line.slice(0, line.length - endSpace.length);
  const withoutPrint = body.replace(PRINT_SUFFIX, '');
  const suffix = print ? ` (${print.set}) ${print.collectorNumber}` : '';
  return withoutPrint + suffix + endSpace;
}

export function loadDecklist(file: string): Decklist {
  return parseDecklistText(fs.readFileSync(file, 'utf-8'));
}

/** A decklist from its text (the app checks a list while it is being edited). */
export function parseDecklistText(text: string): Decklist {
  const commanders: string[] = [];
  const library: string[] = [];
  const sections: Record<string, string> = {};
  const prints: Record<string, CardPrintRef> = {};
  let section: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const cardLine = parseDecklistLine(line);
    if (!cardLine) {
      section = line.toLowerCase();
      continue;
    }
    // a sideboard (Archidekt's export lists it last) is not in the deck
    if (section && /^(sideboard|maybeboard)/.test(section)) continue;
    const { count, name } = cardLine;
    if (cardLine.print && !(name in prints)) prints[name] = cardLine.print;
    const target =
      section && section.startsWith('commander') ? commanders : library;
    if (section) sections[name] = section;
    for (let i = 0; i < count; i++) target.push(name);
  }
  const all = [...commanders, ...library];
  const data = cardDatabase();
  const missing = [...new Set(all.filter((name) => !(name in data)))].sort();
  const generic = [
    ...new Set(all.filter((name) => name in data && !KNOWN.has(name))),
  ].sort();
  return { commanders, library, missing, generic, sections, prints };
}

/** Is the card black (a black pip in its mana cost, hybrid or Phyrexian too)? */
export function isBlackCard(card: CardDef): boolean {
  const manaCost = cardDatabase()[card.name]?.mana_cost;
  return manaCost !== undefined
    ? manaCost.includes('B')
    : coloursOf(card).includes('B');
}

/** Is it a basic land (its type line says "Basic")? */
export function isBasicLand(card: CardDef): boolean {
  return /\bbasic\b/i.test(cardDatabase()[card.name]?.type_line ?? '');
}

/** A card's colours: the coloured mana symbols in its cost, or a creature token's colours (makeToken). A hybrid
 *  symbol counts as both its colours, a Phyrexian one as its colour. A few cards have a colour indicator instead. */
export function coloursOf(card: CardDef): ('W' | 'U' | 'B' | 'R' | 'G')[] {
  const tokenColours = card.tokenFace?.colours ?? [];
  const isColour = (pips: number, word: string) =>
    pips > 0 || tokenColours.includes(word);
  const colours: ('W' | 'U' | 'B' | 'R' | 'G')[] = [];
  const hybrid = (letter: string) =>
    hasHybridSymbolOf(card.cost, letter) ||
    COLOUR_INDICATORS[card.name] === letter;
  if (isColour(card.cost.white, 'white') || hybrid('W')) colours.push('W');
  if (isColour(card.cost.blue, 'blue') || hybrid('U')) colours.push('U');
  if (isColour(card.cost.black, 'black') || hybrid('B')) colours.push('B');
  if (isColour(card.cost.red, 'red') || hybrid('R')) colours.push('R');
  if (isColour(card.cost.green, 'green') || hybrid('G')) colours.push('G');
  return colours;
}
