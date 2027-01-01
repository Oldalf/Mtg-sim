/** Every deck the command line knows. To add a deck: make its folder, then add it here (its tests and regress
 *  lists are on its own `deck` object). */
import { Deck } from '../engine/run/runner';
import { deck as gale } from './gale/index';
import { deck as meren } from './meren/index';
import { deck as samfrodo } from './samfrodo/index';
import { deck as aesi } from './aesi/index';
import { deck as mike } from './mike/index';
import { deck as codie } from './codie/index';
import { deck as edgar } from './edgar/index';
import { deck as helga } from './helga/index';
import { deck as ardyn } from './ardyn/index';
import { deck as teval } from './teval/index';
import { deck as thantis } from './thantis/index';
import { deck as dnd } from './dnd/index';
import { deck as azula } from './azula/index';
import { deck as sisay } from './sisay/index';
import { deck as etali } from './etali/index';
import { deck as brigid } from './brigid/index';
import { deck as kefka } from './kefka/index';
import { deck as kinnan } from './kinnan/index';
import { deck as bluefarm } from './bluefarm/index';
import { deck as galeHauntedUndying } from './cedh-gale/haunted-undying/index';
import { deck as witherbloom } from './witherbloom/index';
import { deck as goldfish } from './goldfish/index';

// Archived (2026-12-23, Pontus: Griselbrand decks don't suit Gale), not registered: decks/cedh-gale/scion-reanimator,
// decks/cedh-gale/griselbrand-polymorph. Archived (2026-12-29, Pontus plays Haunted Undying): decks/cedh-gale/
// oracle-algorithm, floodcaller-mill, haunted-reanimator, doomsday-mill. They are not
// kept up to date (tsconfig.json skips them) and will probably be deleted.
export const DECKS: Record<string, Deck> = {
  gale,
  meren,
  samfrodo,
  aesi,
  mike,
  codie,
  edgar,
  helga,
  ardyn,
  teval,
  thantis,
  dnd,
  azula,
  sisay,
  etali,
  brigid,
  kefka,
  kinnan,
  bluefarm,
  'gale-haunted-undying': galeHauntedUndying,
  witherbloom,
  goldfish,
};
