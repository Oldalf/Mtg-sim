/** `npm run proxies -- --test`: the rules for file names, overrides and frame colours. Needs no internet. */
import * as assert from 'node:assert/strict';
import { curlQuotes } from './card-html';
import { buildCardSide, sidesOf } from './card-side';
import { chooseFrameColors, colorLettersIn } from './frame-colors';
import {
  findOverrideProblems,
  type CardOverride,
  type Overrides,
} from './overrides';
import { readPictureName } from './pictures';
import type { ScryfallCard } from './scryfall';
import { placeOnSheets } from './sheets';

const PATHWAY: ScryfallCard = {
  name: 'Clearwater Pathway // Murkwater Pathway',
  layout: 'modal_dfc',
  color_identity: ['B', 'U'],
  card_faces: [
    {
      name: 'Clearwater Pathway',
      type_line: 'Land',
      oracle_text: '{T}: Add {U}.',
    },
    {
      name: 'Murkwater Pathway',
      type_line: 'Land',
      oracle_text: '{T}: Add {B}.',
    },
  ],
};

const GALE: ScryfallCard = {
  name: 'Gale, Waterdeep Prodigy',
  layout: 'normal',
  color_identity: ['U'],
  mana_cost: '{2}{U}',
  type_line: 'Legendary Creature — Human Wizard',
  oracle_text: 'Choose a Background',
  power: '1',
  toughness: '3',
};

/** The file names on the sheets, with "-" for an empty place. A two-sided card is always one of the cards. */
function namesOnSheets(oneSidedNames: string[]) {
  const names = ['pathway_2', ...oneSidedNames, 'pathway_1'];
  return placeOnSheets(names.map(readPictureName)).map((places) =>
    places.map((picture) => picture?.filePath ?? '-'),
  );
}

const TESTS: Record<string, () => void> = {
  'a file name gives the card name': () => {
    const picture = readPictureName('art/Gale_waterdeep_prodigy.webp');
    assert.equal(picture.cardName, 'gale waterdeep prodigy');
    assert.equal(picture.side, null);
  },
  'a file name ending with _2 is the second side': () => {
    const picture = readPictureName('art/sink_into_stupor_2.png');
    assert.equal(picture.cardName, 'sink into stupor');
    assert.equal(picture.side, 2);
  },
  'frame colours follow the colour identity': () => {
    assert.deepEqual(chooseFrameColors(['U']), ['blue']);
    assert.deepEqual(chooseFrameColors(['B', 'U']), ['blue', 'black']);
    assert.deepEqual(chooseFrameColors(['B', 'U', 'R']), ['gold']);
    assert.deepEqual(chooseFrameColors([]), ['colorless']);
    assert.deepEqual(colorLettersIn('{1}{U/B}: Add {G}. Untap'), [
      'U',
      'B',
      'G',
    ]);
  },
  'each side of a two-sided card has its own frame colour': () => {
    const colors = sidesOf(PATHWAY).map(
      (side) => buildCardSide(PATHWAY, side, {}, 'art.png').frameColors,
    );
    assert.deepEqual(colors, [['blue'], ['black']]);
  },
  'each side of a two-sided card says what the other side is': () => {
    const hints = sidesOf(PATHWAY).map(
      (side) => buildCardSide(PATHWAY, side, {}, 'art.png').otherSideHint,
    );
    assert.deepEqual(hints, ['Land {T}: Add {B}.', 'Land {T}: Add {U}.']);
    assert.equal(buildCardSide(GALE, GALE, {}, 'art.png').otherSideHint, null);
  },
  'an override name keeps the real name below it': () => {
    const side = buildCardSide(
      GALE,
      GALE,
      { name: 'Frieren', flavorText: 'Own text' },
      'art.png',
    );
    assert.equal(side.title, 'Frieren');
    assert.equal(side.subtitle, 'Gale, Waterdeep Prodigy');
    assert.equal(side.flavorText, 'Own text');
    assert.equal(side.powerToughness, '1/3');
  },
  'without an override there is no second name': () => {
    assert.equal(buildCardSide(GALE, GALE, {}, 'art.png').subtitle, null);
  },
  'both sides of a card lie next to each other, front first': () => {
    assert.deepEqual(namesOnSheets(['zombie', 'ambush']), [
      ['ambush', 'pathway_1', 'pathway_2', 'zombie'],
    ]);
  },
  'a later card goes first when both sides do not fit in the row': () => {
    assert.deepEqual(namesOnSheets(['ambush', 'brainstorm', 'zombie']), [
      ['ambush', 'brainstorm', 'zombie', 'pathway_1', 'pathway_2'],
    ]);
  },
  'without a later card the last place in the row stays empty': () => {
    assert.deepEqual(namesOnSheets(['ambush', 'brainstorm']), [
      ['ambush', 'brainstorm', '-', 'pathway_1', 'pathway_2'],
    ]);
  },
  'the text box is there unless an override hides it': () => {
    const showsTextBox = (override: CardOverride) =>
      buildCardSide(GALE, GALE, override, 'art.png').showTextBox;
    assert.equal(showsTextBox({}), true);
    assert.equal(showsTextBox({ showTextBox: false }), false);
  },
  'wrong override fields are reported': () => {
    const overrides = {
      Gale: { flavourText: 'x', artZoom: '2', frameColor: 'pink' },
    } as unknown as Overrides;
    assert.equal(findOverrideProblems(overrides).length, 3);
  },
  'cards with another frame are refused': () => {
    assert.throws(() => sidesOf({ ...GALE, layout: 'saga' }), /not supported/);
  },
  'quotes become curly': () => {
    assert.equal(
      curlQuotes(`"It's here," (she said) 'now'`),
      '“It’s here,” (she said) ‘now’',
    );
  },
};

export function runTests() {
  let failures = 0;
  for (const [name, test] of Object.entries(TESTS)) {
    try {
      test();
      console.log(`OK  ${name}`);
    } catch (error) {
      failures++;
      console.log(`BAD ${name}\n${(error as Error).message}`);
    }
  }
  console.log(failures === 0 ? 'ALL OK' : `${failures} BAD`);
  if (failures > 0) process.exitCode = 1;
}
