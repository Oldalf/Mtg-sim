/** Kinnan's deck: card names and values. The rules of its cards are the engine's (engine/card-rules/). */
import * as C from '../../engine/cards/cards';
import {
  BIOMANCERS_FAMILIAR,
  DEADEYE_NAVIGATOR,
  GREAT_OAK_GUARDIAN,
} from '../../engine/card-rules/deadeye-and-great-oak';

export { BIOMANCERS_FAMILIAR, DEADEYE_NAVIGATOR, GREAT_OAK_GUARDIAN };

export const KINNAN = 'Kinnan, Bonder Prodigy';
export const PILI_PALA = 'Pili-Pala';
export const GENE_POLLINATOR = 'Gene Pollinator';
export const SHANG_CHI = 'Shang-Chi, Master of Kung Fu';
export const ULVENWALD_ODDITY = 'Ulvenwald Oddity';
export const FINALE_OF_DEVASTATION = 'Finale of Devastation';

// tutors (their rules: engine/card-rules/tutors-onto-battlefield.ts)
export const WORLDLY_TUTOR = 'Worldly Tutor';
export const SUMMONERS_PACT = "Summoner's Pact";
export const GREEN_SUNS_ZENITH = "Green Sun's Zenith";
export const NATURES_RHYTHM = "Nature's Rhythm";
export const CROP_ROTATION = 'Crop Rotation';
const TUTORS = [
  WORLDLY_TUTOR,
  SUMMONERS_PACT,
  GREEN_SUNS_ZENITH,
  NATURES_RHYTHM,
  CROP_ROTATION,
  'Formidable Speaker',
  'Woodland Bellower',
];

export const CHROME_MOX = 'Chrome Mox';
export const MOX_DIAMOND = 'Mox Diamond';

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). Kinnan first, then
 *  the mana, then the pieces of the loop. */
export const VALUE: Record<string, number> = {
  [KINNAN]: 98,
  'Sol Ring': 100,
  'Chrome Mox': 90,
  'Mox Diamond': 90,
  'Mox Amber': 86,
  'Lotus Petal': 55,
  'Arcane Signet': 84,
  'Birds of Paradise': 90,
  'Bloom Tender': 90,
  'Elvish Mystic': 88,
  'Fyndhorn Elves': 88,
  'Llanowar Elves': 88,
  'Delighted Halfling': 88,
  'Priest of Titania': 88,
  'Circle of Dreams Druid': 86,
  'Jaspera Sentinel': 70,
  'Saruli Caretaker': 60,
  'Devoted Druid': 80,
  'Incubation Druid': 82,
  'Fanatic of Rhonas': 82,
  'Armored Scrapgorger': 82,
  'Sanctum Weaver': 70,
  'Elvish Spirit Guide': 30,
  [GENE_POLLINATOR]: 72,
  [SHANG_CHI]: 74,
  'Badgermole Cub': 84,
  'Rok-Tahk, Budding Scientist': 70,
  'Cryptolith Rite': 80,
  'Enduring Vitality': 80,
  'Seedborn Muse': 78,
  'Nyxbloom Ancient': 78,
  [BIOMANCERS_FAMILIAR]: 76,
  [PILI_PALA]: 40,
  [DEADEYE_NAVIGATOR]: 80,
  [GREAT_OAK_GUARDIAN]: 80,
  [ULVENWALD_ODDITY]: 72,
  'Shai-Hulud': 50,
  'Sphinx of the Second Sun': 60,
  'Disciple of Freyalise': 60,
  'Wandering Archaic': 45,
};

/** The counterspells: held up for the win attempt (the pod uses them as answers; a goldfish never casts them). */
export const FORCE_OF_WILL = 'Force of Will';
export const PACT_OF_NEGATION = 'Pact of Negation';
export const FIERCE_GUARDIANSHIP = 'Fierce Guardianship';
export const COUNTERSPELLS = [
  FORCE_OF_WILL,
  PACT_OF_NEGATION,
  FIERCE_GUARDIANSHIP,
  'Flusterstorm',
  'Force of Negation',
  'Mindbreak Trap',
  'Mental Misstep',
  'Swan Song',
];

/** Cards never cast in a goldfish game: counterspells, removal and protection (the pod uses them as answers), the
 *  stax pieces (not modelled yet: they would cost mana for nothing) and Finale of Devastation (its rule comes with
 *  Brigid's deck; until then it is held). */
export const HOLD = new Set<string>([
  ...COUNTERSPELLS,
  'Force of Vigor',
  'Into the Flood Maw',
  'Sink into Stupor',
  "Legolas's Quick Reflexes",
  'Collector Ouphe',
  'Damping Sphere',
  'Root Maze',
  'Soulless Jailer',
  'Vexing Bauble',
  'Void Winnower',
  FINALE_OF_DEVASTATION,
]);

C.registerKnown([...Object.keys(VALUE), ...HOLD, ...TUTORS]);
