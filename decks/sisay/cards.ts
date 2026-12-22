/** Sisay, Weatherlight Captain's deck (cEDH): card names and values. The rules of its cards are the engine's
 *  (engine/card-rules/mana-sources.ts and the others). */
import * as C from '../../engine/cards/cards';

export const SISAY = 'Sisay, Weatherlight Captain';
export const TEFERI = 'Teferi, Time Raveler';

// tutors (their rules: engine/card-rules/tutors-onto-battlefield.ts and mana-spells-and-tutors.ts)
export const DEMONIC_TUTOR = 'Demonic Tutor';
export const VAMPIRIC_TUTOR = 'Vampiric Tutor';
export const IMPERIAL_SEAL = 'Imperial Seal';
export const ENLIGHTENED_TUTOR = 'Enlightened Tutor';
export const WORLDLY_TUTOR = 'Worldly Tutor';
export const ELADAMRIS_CALL = "Eladamri's Call";
export const GREEN_SUNS_ZENITH = "Green Sun's Zenith";
export const NATURES_RHYTHM = "Nature's Rhythm";
export const CHORD_OF_CALLING = 'Chord of Calling';
export const NEOFORM = 'Neoform';
export const ELDRITCH_EVOLUTION = 'Eldritch Evolution';
export const SUMMONERS_PACT = "Summoner's Pact";
const TUTORS = [
  ELDRITCH_EVOLUTION,
  DEMONIC_TUTOR,
  VAMPIRIC_TUTOR,
  IMPERIAL_SEAL,
  ENLIGHTENED_TUTOR,
  WORLDLY_TUTOR,
  ELADAMRIS_CALL,
  GREEN_SUNS_ZENITH,
  NATURES_RHYTHM,
  CHORD_OF_CALLING,
  NEOFORM,
  SUMMONERS_PACT,
  'Ranger-Captain of Eos',
  'Formidable Speaker',
];

export const CHROME_MOX = 'Chrome Mox';
export const MOX_DIAMOND = 'Mox Diamond';

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). Mana first: the
 *  deck wins by making more mana than its loops cost. */
export const VALUE: Record<string, number> = {
  [SISAY]: 95,
  'Sol Ring': 100,
  'Mana Vault': 96,
  'Lotus Petal': 60,
  'Chrome Mox': 92,
  'Mox Diamond': 92,
  'Mox Amber': 88,
  'Mox Opal': 86,
  'Arcane Signet': 84,
  "Loki's Scepter": 70,
  'Relic of Legends': 78,
  'Bloom Tender': 94,
  'Birds of Paradise': 90,
  'Noble Hierarch': 90,
  'Ignoble Hierarch': 90,
  "Avacyn's Pilgrim": 86,
  'Delighted Halfling': 86,
  'Deathrite Shaman': 84,
  'Selvala, Heart of the Wilds': 90,
  'Kinnan, Bonder Prodigy': 90,
  'Esika, God of the Tree': 90,
  'Enduring Vitality': 88,
  'Cryptolith Rite': 88,
  'Katilda, Dawnhart Prime': 80,
  'Badgermole Cub': 80,
  'Smothering Tithe': 82,
  // with two busy opponents (config.ts): about 2 Treasures and 2 recruits a turn cycle
  'Lotho, Corrupt Shirriff': 80,
  'The Queen of Dale': 78,
  // protection for our turn: the opponents can't respond (Pontus, 2026-12-10); two colours for Sisay's power
  [TEFERI]: 76,
  // the Soultrader line (SOULTRADER_LINE in game.ts)
  'Warren Soultrader': 78,
  'Chatterfang, Squirrel General': 70,
  'Liliana the Faultless': 55,
  // a Food for each busy opponent a turn cycle, two Foods a mana
  'The Cabbage Merchant': 70,
  'Tataru Taru': 55,
  'Ragavan, Nimble Pilferer': 62,
  // the legends of the combo (their rules come with C2d): wanted out, below the mana
  'Derevi, Empyrial Tactician': 75,
  'Emiel the Blessed': 70,
  'Ioreth of the Healing House': 75,
  'Marvin, Murderous Mimic': 65,
  'Fleet Captain Christopher Pike': 70,
  'Tyvar, Jubilant Brawler': 65,
  'Shang-Chi, Master of Kung Fu': 60,
};

/** The counterspells: the second number is the win while holding one we can cast (game.ts). */
export const FORCE_OF_WILL = 'Force of Will';
export const PACT_OF_NEGATION = 'Pact of Negation';
export const FIERCE_GUARDIANSHIP = 'Fierce Guardianship';
export const MENTAL_MISSTEP = 'Mental Misstep';
export const COUNTERSPELLS = [
  FORCE_OF_WILL,
  PACT_OF_NEGATION,
  FIERCE_GUARDIANSHIP,
  MENTAL_MISSTEP,
  'Flusterstorm',
  'Force of Negation',
  'Mindbreak Trap',
  'Swan Song',
];

/** What counts as a Silence effect for the Deadpool draw-out (Pontus, 2026-12-06): the opponents can't answer the
 *  draws with free spells. Permanents that work while they are out (Ranger-Captain of Eos is sacrificed), and spells
 *  cast from hand. */
export const RANGER_CAPTAIN = 'Ranger-Captain of Eos';
/** The new list's pieces (C2i): Squirrel Treasures and Deathrite's drain. */
export const DEATHRITE = 'Deathrite Shaman';
export const CHATTERFANG = 'Chatterfang, Squirrel General';
export const WARREN_SOULTRADER = 'Warren Soultrader';
export const LILIANA = 'Liliana the Faultless';
export const GRAN_GRAN = 'Gran-Gran';
export const SOUL_CAULDRON = "Agatha's Soul Cauldron";
/** The pieces of the win: a loot or a discard keeps them (Sisay can only fetch what is still in the library). */
export const COMBO_PIECES = new Set<string>([
  CHATTERFANG,
  WARREN_SOULTRADER,
  LILIANA,
  'Ioreth of the Healing House',
  'Marvin, Murderous Mimic',
  'Fleet Captain Christopher Pike',
  'Derevi, Empyrial Tactician',
  'Emiel the Blessed',
  'Mount Doom',
  // Emiel blinks it with endless mana (loops.ts)
  'Orcish Bowmasters',
]);
export const SILENCE_PERMANENTS = [
  'Teferi, Time Raveler',
  'Lavinia, Azorius Renegade',
  'Deafening Silence',
  RANGER_CAPTAIN,
];
export const SILENCE_SPELLS = ['Silence', 'Veil of Summer'];

/** Cards never cast in a goldfish game: counterspells, removal and protection (the pod uses them as answers),
 *  Imposter Mech (it only copies an opponent's creature: a pod casts it, candidates.ts), and Deadpool (cast only for the draw-out). */
export const HOLD = new Set<string>([
  'Flusterstorm',
  'Force of Negation',
  'Force of Will',
  'Mental Misstep',
  'Mindbreak Trap',
  'Pact of Negation',
  'Swan Song',
  'Fierce Guardianship',
  'Deflecting Swat',
  "Legolas's Quick Reflexes",
  'Redirect Lightning',
  'Silence',
  'Veil of Summer',
  'Abrupt Decay',
  "An Offer You Can't Refuse",
  'Cyclonic Rift',
  'Touch the Spirit Realm',
  'Dismember',
  'Imposter Mech',
  // only for the draw-out (loops.ts): as a body he costs 4 and 3 life a turn
  'Deadpool, Trading Card',
]);

/** Other cards with engine rules (engine/card-rules/: untappers.ts, copies.ts, permanents.ts, abilities.ts), for the "played generically" note. */
const UNTAPPERS = [
  'Deadpool, Trading Card',
  CHATTERFANG,
  WARREN_SOULTRADER,
  LILIANA,
  GRAN_GRAN,
  SOUL_CAULDRON,
  "Samut, Hazoret's Champion",
  'Teferi, Who Slows the Sunset',
  'Mount Doom',
];

C.registerKnown([...Object.keys(VALUE), ...HOLD, ...TUTORS, ...UNTAPPERS]);
