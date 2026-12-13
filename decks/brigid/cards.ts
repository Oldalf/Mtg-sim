/** Brigid's deck: card names, values and the cards held back. Its cards' rules are the engine's (engine/card-rules/:
 *  brigid-combo.ts, untappers.ts, mana-sources.ts, tutors-onto-battlefield.ts). */
import * as C from '../../engine/cards/cards';
import { BRIGID, WALKING_BALLISTA } from '../../engine/card-rules/brigid-combo';

export { BRIGID, WALKING_BALLISTA };

export const STAFF_OF_DOMINATION = 'Staff of Domination';
export const UMBRAL_MANTLE = 'Umbral Mantle';
export const EMIEL = 'Emiel the Blessed';
export const VILLAGE_BELL_RINGER = 'Village Bell-Ringer';
export const HYRAX_TOWER_SCOUT = 'Hyrax Tower Scout';
export const FINALE_OF_DEVASTATION = 'Finale of Devastation';
export const DUSKWATCH_RECRUITER = 'Duskwatch Recruiter';
export const GAEAS_CRADLE = "Gaea's Cradle";
export const CROP_ROTATION = 'Crop Rotation';
export const STONEFORGE_MYSTIC = 'Stoneforge Mystic';
export const ENLIGHTENED_TUTOR = 'Enlightened Tutor';

export const ARCHDRUIDS_CHARM = "Archdruid's Charm";
export const RECRUITMENT_OFFICER = 'Recruitment Officer';
export const SEEDCRADLE_WITCH = 'Seedcradle Witch';
export const FORMIDABLE_SPEAKER = 'Formidable Speaker';

/** Creatures whose enter trigger can find Walking Ballista (mana value 0, toughness 0): with endless mana Emiel
 *  blinks one of them for it. Formidable Speaker last: it discards a card. */
export const BLINKED_TUTORS = [
  'Ranger-Captain of Eos',
  'Ranger of Eos',
  'Recruiter of the Guard',
  'Brightglass Gearhulk',
  FORMIDABLE_SPEAKER,
];

/** What the combo casts before it goes for the win (combo.ts), most protection first: a creature that stops the
 *  opponents casting spells on our turn, Silence, Ranger-Captain of Eos's sacrifice (no noncreature spells), Veil of
 *  Summer (our spells can't be countered), Orim's Chant. */
export const LOCK_CREATURES = [
  'Grand Abolisher',
  'Voice of Victory',
  'Jennifer Walters',
];
export const SILENCE = 'Silence';
export const VEIL_OF_SUMMER = 'Veil of Summer';
export const ORIMS_CHANT = "Orim's Chant";
export const RANGER_CAPTAIN_OF_EOS = 'Ranger-Captain of Eos';

/** The two cards that untap Brigid with a blink: Emiel blinks one of these. */
export const BLINKED_UNTAPPERS = [VILLAGE_BELL_RINGER, HYRAX_TOWER_SCOUT];

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). Mana and
 *  creatures first: every creature is one more mana for Brigid. */
export const VALUE: Record<string, number> = {
  [BRIGID]: 95,
  'Sol Ring': 100,
  'Mana Vault': 96,
  'Chrome Mox': 90,
  'Mox Amber': 88,
  'Lotus Petal': 60,
  'Birds of Paradise': 90,
  'Llanowar Elves': 88,
  'Elvish Mystic': 88,
  'Fyndhorn Elves': 88,
  'Arbor Elf': 88,
  "Avacyn's Pilgrim": 86,
  'Boreal Druid': 86,
  'Delighted Halfling': 86,
  'Badgermole Cub': 84,
  'Weathered Wayfarer': 70,
  'Starfield Shepherd': 66,
  [STAFF_OF_DOMINATION]: 84,
  [UMBRAL_MANTLE]: 86,
  [EMIEL]: 80,
  [VILLAGE_BELL_RINGER]: 78,
  [HYRAX_TOWER_SCOUT]: 78,
  [DUSKWATCH_RECRUITER]: 62,
  'The Queen of Dale': 64,
  'Voice of Victory': 60,
  'Grand Abolisher': 60,
  'Giver of Runes': 62,
  'Eternal Witness': 60,
  'Springheart Nantuko': 55,
  [STONEFORGE_MYSTIC]: 70,
};

/** Cards never cast in a goldfish game: protection, removal, and the finishers the combo plays itself
 *  (combo.ts). The pod uses the protection and removal as answers. */
export const HOLD = new Set<string>([
  WALKING_BALLISTA,
  'Swords to Plowshares',
  ARCHDRUIDS_CHARM,
  'Endurance',
  'Aven Interrupter',
  'Silence',
  "Orim's Chant",
  'Veil of Summer',
  "Legolas's Quick Reflexes",
]);

/** Mana dorks the engine does not know: what each taps for (Arbor Elf untaps a Forest: one {G}). */
export const DORK_MANA: Record<string, string> = {
  'Boreal Druid': 'C',
  'Arbor Elf': 'G',
};

// the cards with rules of their own (the rest is listed as played generically: PLAN.md "Not modelled")
C.registerKnown([
  BRIGID,
  WALKING_BALLISTA,
  STAFF_OF_DOMINATION,
  UMBRAL_MANTLE,
  EMIEL,
  VILLAGE_BELL_RINGER,
  HYRAX_TOWER_SCOUT,
  FINALE_OF_DEVASTATION,
  ARCHDRUIDS_CHARM,
  RECRUITMENT_OFFICER,
  SEEDCRADLE_WITCH,
  ...BLINKED_TUTORS,
  ...Object.keys(DORK_MANA),
]);
