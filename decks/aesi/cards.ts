/** The cards of the Aesi deck that have rules of their own, and the facts about them. */
import * as C from '../../engine/cards/cards';
import { AWAKENED_SKYCLAVE } from '../../engine/card-rules/battles';
import { CardDef, makeToken } from '../../engine/cards/cards';
import { FLYING_ILLUSION } from '../../engine/cards/tokens';

export const AESI = 'Aesi, Tyrant of Gyre Strait';
export const RETREAT_TO_CORALHELM = 'Retreat to Coralhelm';
export const ELVEN_RAFT_STEERER = 'Elven Raft-Steerer'; // landfall: tap an opposing creature / untap a creature of ours (Retreat's untap, as a creature)
export const TATYOVA = 'Tatyova, Benthic Druid'; // landfall: gain 1 life, draw a card (always)
export const NATURES_LORE = "Nature's Lore"; // a Forest onto the battlefield untapped
export const THREE_VISITS = 'Three Visits'; // the same as Nature's Lore
export const SKYSHROUD_CLAIM = 'Skyshroud Claim'; // two Forests onto the battlefield untapped
export const WOOD_ELVES = 'Wood Elves'; // a creature: a Forest onto the battlefield untapped when it enters
export const SEARCH_FOR_TOMORROW = 'Search for Tomorrow'; // a basic untapped; suspend 2 for {G}
export const KODAMA_OF_THE_EAST_TREE = 'Kodama of the East Tree';
export const MELOKU = 'Meloku the Clouded Mirror';
export const UYO = 'Uyo, Silent Prophet';
export const SORATAMI_MINDSWEEPER = 'Soratami Mindsweeper';
export const LOTUS_COBRA = 'Lotus Cobra';
export const OMNISCIENCE = 'Omniscience';
export const KIRI_ONNA = 'Kiri-Onna';
export const HARU_ONNA = 'Haru-Onna';
export const BLUE_SUNS_ZENITH = "Blue Sun's Zenith";
export const ENDLESS_SWARM = 'Endless Swarm';
export const ETERNAL_DOMINION = 'Eternal Dominion';
export const SIMIC_GROWTH_CHAMBER = 'Simic Growth Chamber';
export const PATRON_OF_THE_MOON = 'Patron of the Moon';
export const BUDOKA_GARDENER = 'Budoka Gardener';
export const DRUID_CLASS = 'Druid Class';
export const CASE_OF_THE_LOCKED_HOTHOUSE = 'Case of the Locked Hothouse';
export const AZUSAS_MANY_JOURNEYS = "Azusa's Many Journeys";
export const BEANSTALK_GIANT = 'Beanstalk Giant';
export const KHALNI_HEART_EXPEDITION = 'Khalni Heart Expedition';
/** A Siege (defense 3): two basics tapped as it enters; defeated, it is cast as Awakened Skyclave (the engine's). */
export const INVASION_OF_ZENDIKAR = 'Invasion of Zendikar';
// candidates for the list (Pontus, 2026-11-05)
export const NATURES_REVOLT = "Nature's Revolt";
export const NATURAL_AFFINITY = 'Natural Affinity';
export const SYLVAN_AWAKENING = 'Sylvan Awakening';
export const SYLVAN_SCRYING = 'Sylvan Scrying';
export const EXPEDITION_MAP = 'Expedition Map';
export const CROP_ROTATION = 'Crop Rotation';
export const MYRIAD_LANDSCAPE = 'Myriad Landscape';
export const FABLED_PASSAGE = 'Fabled Passage';
/** Spells worth an Uyo copy outside a loop (they fetch or draw; the two returned lands are replayed). */
export const UYO_COPY = new Set([
  'Explosive Vegetation',
  'Circuitous Route',
  'Reach the Horizon',
  'Cultivate',
  'Grow from the Ashes',
  'Harrow',
  "Nissa's Pilgrimage",
  'Entish Restoration',
  'Rampant Growth',
  'Farseek',
  'Explore',
  'Growth Spiral',
  SYLVAN_SCRYING,
]);
export const FETCHES_TWO = new Set([
  'Explosive Vegetation',
  'Circuitous Route',
  'Reach the Horizon',
  'Cultivate',
  'Grow from the Ashes',
  'Harrow',
  "Nissa's Pilgrimage",
  'Entish Restoration',
]);

/** "{T}: You may put a land card from your hand onto the battlefield." (Budoka flips at 10 lands.) */
// (PuPu UFO's "{3}: base power becomes the number of Towns you control" isn't used: no list of this deck has a Town.)
export const PUTTERS = new Set([
  'Walking Atlas',
  'Sakura-Tribe Scout',
  'PuPu UFO',
  BUDOKA_GARDENER,
]);
/** The loop solver's model of the Moonfolk "{c}, return n lands you control to their owner's hand: effect" (their
 *  rules and costs: engine/card-rules/moonfolk.ts): how many lands each returns, and what its effect gives a loop. */
export const RETURNERS: Record<string, [number, string]> = {
  [MELOKU]: [1, 'token'],
  Floodbringer: [1, 'none'],
  'Moonbow Illusionist': [1, 'none'],
  'Oboro Breezecaller': [1, 'untap'],
  [UYO]: [2, 'copy'],
  'Soratami Savant': [1, 'counter'], // needs a spell to counter: not used in loops
  'Soratami Cloudskater': [1, 'loot'],
  'Soratami Mirror-Guard': [1, 'none'],
  [SORATAMI_MINDSWEEPER]: [1, 'mill'],
  'Oboro Envoy': [1, 'none'],
  'Soratami Rainshaper': [1, 'none'],
  'Soratami Mirror-Mage': [3, 'none'],
};
export const TOK = {
  /** Meloku's (the engine's). */
  illusion: FLYING_ILLUSION,
  /** Markers for endless 1/1s (so the sim knows a win is coming), logged as what they stand for. */
  illusionArmy: makeToken('Illusion army', 999, 999, 'blue', ['flying'], {
    loggedAs: { name: 'Illusion', power: 1, toughness: 1, copies: 999 },
  }),
  snakeArmy: makeToken('Snake army', 999, 999, 'green', [], {
    loggedAs: { name: 'Snake', power: 1, toughness: 1, copies: 999 },
  }),
};
/** Invasion of Zendikar's back face (the engine's: engine/card-rules/battles.ts). */
export const SKYCLAVE = AWAKENED_SKYCLAVE;

/** How much we want each card on the battlefield (casting order, discards, the planner's score). */
export const VALUE: Record<string, number> = {
  'Sol Ring': 100,
  [AESI]: 96,
  [OMNISCIENCE]: 90,
  'Azusa, Lost but Seeking': 86,
  [RETREAT_TO_CORALHELM]: 84,
  [LOTUS_COBRA]: 82,
  [ELVEN_RAFT_STEERER]: 70,
  [TATYOVA]: 80,
  [NATURES_LORE]: 80,
  [THREE_VISITS]: 80,
  [SKYSHROUD_CLAIM]: 74,
  [WOOD_ELVES]: 78,
  [SEARCH_FOR_TOMORROW]: 78,
  "Biomancer's Familiar": 82,
  [MELOKU]: 82,
  'Loot, Exuberant Explorer': 80,
  [KODAMA_OF_THE_EAST_TREE]: 80,
  'Walking Atlas': 76,
  'Training Grounds': 74,
  [PATRON_OF_THE_MOON]: 74,
  'Sakura-Tribe Scout': 74,
  'PuPu UFO': 74,
  [UYO]: 72,
  [CASE_OF_THE_LOCKED_HOTHOUSE]: 72,
  [DRUID_CLASS]: 70,
  [BUDOKA_GARDENER]: 70,
  [SORATAMI_MINDSWEEPER]: 70,
  'Oboro Breezecaller': 66,
  'Into the Wilds': 64,
  Heartstone: 62,
  [AZUSAS_MANY_JOURNEYS]: 60,
  [KHALNI_HEART_EXPEDITION]: 58,
  'Soratami Mirror-Mage': 55,
  'Soratami Cloudskater': 56,
  [HARU_ONNA]: 52,
  [KIRI_ONNA]: 46,
  'Graceful Adept': 45,
  Floodbringer: 48,
  'Moonbow Illusionist': 48,
  'Soratami Mirror-Guard': 46,
  'Oboro Envoy': 45,
  'Soratami Rainshaper': 45,
  'Soratami Savant': 44,
  [BEANSTALK_GIANT]: 60,
  'Sakura-Tribe Elder': 66,
  'Kira, Great Glass-Spinner': 30,
  // spells
  'Growth Spiral': 74,
  Explore: 68,
  Harrow: 80,
  'Rampant Growth': 78,
  Farseek: 78,
  Cultivate: 76,
  "Nissa's Pilgrimage": 74,
  'Explosive Vegetation': 76,
  [INVASION_OF_ZENDIKAR]: 76,
  'Circuitous Route': 74,
  'Reach the Horizon': 74,
  'Grow from the Ashes': 72,
  'Entish Restoration': 74,
  'Early Harvest': 50,
  'Summer Bloom': 50,
  'Seismic Sense': 55,
  Bushwhack: 45,
  [BLUE_SUNS_ZENITH]: 60,
  [ENDLESS_SWARM]: 40,
  [ETERNAL_DOMINION]: 30,
  [NATURES_REVOLT]: 30,
  [NATURAL_AFFINITY]: 30,
  [SYLVAN_AWAKENING]: 35,
  [SYLVAN_SCRYING]: 62,
  [EXPEDITION_MAP]: 50,
  [CROP_ROTATION]: 30,
};
/** Interaction: no targets in a goldfish game (held; the first cards to discard). */
export const HOLD = new Set(['Divert Disaster', 'Wash Away', 'Beast Within']);
/** Ramp: great early, much less later. */
export const RAMP = new Set([
  'Rampant Growth',
  'Farseek',
  'Cultivate',
  "Nissa's Pilgrimage",
  'Explosive Vegetation',
  'Circuitous Route',
  'Reach the Horizon',
  'Grow from the Ashes',
  'Entish Restoration',
  'Harrow',
  INVASION_OF_ZENDIKAR,
  'Sakura-Tribe Elder',
  'Sol Ring',
  'Khalni Heart Expedition',
  'Into the Wilds',
  NATURES_LORE,
  THREE_VISITS,
  SKYSHROUD_CLAIM,
  WOOD_ELVES,
  SEARCH_FOR_TOMORROW,
]);
/** What the loop solver casts once a loop is going, best first (they make the loop bigger or win). */
export const LOOP_CAST = [
  "Biomancer's Familiar",
  'Training Grounds',
  'Heartstone',
  LOTUS_COBRA,
  RETREAT_TO_CORALHELM,
  ELVEN_RAFT_STEERER,
  TATYOVA,
  KODAMA_OF_THE_EAST_TREE,
  MELOKU,
  SORATAMI_MINDSWEEPER,
  UYO,
  'Oboro Breezecaller',
  'Soratami Mirror-Mage',
  'Graceful Adept',
  OMNISCIENCE,
  'Walking Atlas',
  'Sakura-Tribe Scout',
  'PuPu UFO',
  PATRON_OF_THE_MOON,
  'Soratami Cloudskater',
  'Azusa, Lost but Seeking',
  'Loot, Exuberant Explorer',
];
export const BASIC_COL: Record<string, string> = { Forest: 'G', Island: 'U' };

// every card this file has rules for (lands, Sol Ring are engine facts)
C.registerKnown([
  ...Object.keys(VALUE),
  ...HOLD,
  ...PUTTERS,
  ...Object.keys(RETURNERS),
  SIMIC_GROWTH_CHAMBER,
  'Demolition Field',
  'Terramorphic Expanse',
  'Guildless Commons',
  MYRIAD_LANDSCAPE,
  FABLED_PASSAGE,
]);
