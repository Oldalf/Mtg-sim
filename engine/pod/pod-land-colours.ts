/** The colours the other players' lands could make: what Exotic Orchard and Fellwar Stone tap for in a pod. */
import { CardDef } from '../cards/cards';
import { Game } from '../game/game';
import { PodTable } from './pod-table';

const COLOURS = ['W', 'U', 'B', 'R', 'G'];
const BASIC_LAND_TYPES: Record<string, string> = {
  plains: 'W',
  island: 'U',
  swamp: 'B',
  mountain: 'R',
  forest: 'G',
};

/** The colours in a land's own text: its basic land types and its "Add" abilities. Any colour is every colour, a
 *  commander's colour identity its controller's colours. A land that looks at other lands (Exotic Orchard) adds none,
 *  and a land with a chosen colour (Multiversal Passage) counts for all it could have chosen. */
function coloursOfLand(land: CardDef, controllerColours: string[]): string[] {
  const colours = new Set<string>();
  for (const [type, colour] of Object.entries(BASIC_LAND_TYPES))
    if (land.types.has(type)) colours.add(colour);
  for (const [, made] of land.oracle.matchAll(/\bAdd ([^.]*)/gi)) {
    if (/that a land/i.test(made)) continue;
    if (/commander's color identity/i.test(made))
      for (const colour of controllerColours) colours.add(colour);
    else if (/any color|any one color|chosen color/i.test(made)) return COLOURS;
    for (const [, colour] of made.matchAll(/\{([WUBRG])\}/g))
      colours.add(colour);
  }
  return [...colours];
}

/** Read for every mana source looked at, so each table remembers them until a battlefield changes size. */
const remembered = new WeakMap<
  PodTable,
  Map<number, { boardSizes: string; colours: Set<string> }>
>();

export function coloursOfOpponentsLands(
  table: PodTable,
  game: Game<unknown>,
): Set<string> {
  const player = table.playerOrCopyOf(game);
  const opponents = table
    .livingOpponents(player)
    .map((opponent) => table.games[opponent]);
  const boardSizes = opponents
    .map((opponent) => opponent.battlefield.length)
    .join();
  let ofTable = remembered.get(table);
  if (!ofTable) remembered.set(table, (ofTable = new Map()));
  const known = ofTable.get(player);
  if (known?.boardSizes === boardSizes) return known.colours;
  const colours = new Set<string>();
  for (const opponent of opponents) {
    for (const land of opponent.landsOnBattlefield())
      for (const colour of coloursOfLand(land.card, opponent.colors))
        colours.add(colour);
    if (opponent.isEveryLandASwamp()) colours.add('B');
  }
  ofTable.set(player, { boardSizes, colours });
  return colours;
}
