/** Witherbloom's deck: card names and values. The rules of its cards are the engine's (engine/card-rules/). */
import * as C from '../../engine/cards/cards';

export const WITHERBLOOM = 'Witherbloom, the Balancer';
export const WARREN_SOULTRADER = 'Warren Soultrader';
export const CHATTERFANG = 'Chatterfang, Squirrel General';
export const SEPHIROTH = 'Sephiroth, Fabled SOLDIER';
export const MARIONETTE_APPRENTICE = 'Marionette Apprentice';
export const ETERNAL_WITNESS = 'Eternal Witness';
export const CORPSE_DANCE = 'Corpse Dance';
export const SPROUT_SWARM = 'Sprout Swarm';
export const ENTOMB = 'Entomb';
export const CHORD_OF_CALLING = 'Chord of Calling';
export const GREEN_SUNS_ZENITH = "Green Sun's Zenith";
export const NATURES_RHYTHM = "Nature's Rhythm";
export const FINALE_OF_DEVASTATION = 'Finale of Devastation';
export const RAZAKETH = 'Razaketh, the Foulblooded';
export const HOARDING_BROODLORD = 'Hoarding Broodlord';
export const SAW_IN_HALF = 'Saw in Half';
export const CROP_ROTATION = 'Crop Rotation';
export const GAEAS_CRADLE = "Gaea's Cradle";
export const STINGING_STUDY = 'Stinging Study';
export const LAST_MARCH_OF_THE_ENTS = 'Last March of the Ents';
export const OPPOSITION_AGENT = 'Opposition Agent';

/** The searches: the last cards to imprint on Chrome Mox or discard (they find the loop's pieces). */
export const SEARCH_SPELLS = new Set([
  'Demonic Tutor',
  'Vampiric Tutor',
  'Beseech the Queen',
  'Tainted Pact',
  CHORD_OF_CALLING,
  GREEN_SUNS_ZENITH,
  NATURES_RHYTHM,
  FINALE_OF_DEVASTATION,
  ENTOMB,
  'Lively Dirge',
]);

export const LOTUS_PETAL = 'Lotus Petal';
export const MOX_DIAMOND = 'Mox Diamond';
export const CULLING_THE_WEAK = 'Culling the Weak';

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). Mana first, then
 *  the engines and the pieces of the loops. */
export const VALUE: Record<string, number> = {
  'Sol Ring': 100,
  'Chrome Mox': 90,
  [MOX_DIAMOND]: 90,
  'Mana Vault': 80,
  [LOTUS_PETAL]: 55,
  'Birds of Paradise': 90,
  'Elvish Mystic': 88,
  'Fyndhorn Elves': 88,
  'Llanowar Elves': 88,
  'Delighted Halfling': 88,
  'Elves of Deep Shadow': 88,
  'Deathrite Shaman': 80,
  'Badgermole Cub': 84,
  'Enduring Vitality': 80,
  'Shang-Chi, Master of Kung Fu': 74,
  'The Cabbage Merchant': 70,
  'Orcish Bowmasters': 70,
  [WARREN_SOULTRADER]: 92,
  [CHATTERFANG]: 90,
  'Yawgmoth, Thran Physician': 76,
  [MARIONETTE_APPRENTICE]: 86,
  [SEPHIROTH]: 88,
  'Razaketh, the Foulblooded': 76,
  'Hoarding Broodlord': 76,
  'Eternal Witness': 60,
  'Arasta of the Endless Web': 60,
  'Springheart Nantuko': 60,
  'Lurking Predators': 50,
  [OPPOSITION_AGENT]: 72,
};

/** Cards never cast in a goldfish game: the loops' spells (the win looks for them in hand), removal, protection and
 *  stax (no targets; a pod casts Dauthi Voidwalker, Collector Ouphe and Opposition Agent: candidates.ts), and the spells whose rules
 *  are not written yet. */
export const HOLD = new Set<string>([
  CORPSE_DANCE,
  SPROUT_SWARM,
  "Praetor's Grasp",
  'Abrupt Decay',
  'Deadly Rollick',
  'Dismember',
  'Force of Vigor',
  'Krosan Grip',
  'Lethal Scheme',
  'Saw in Half',
  'Culling Ritual',
  "Imp's Mischief",
  "Legolas's Quick Reflexes",
  'Veil of Summer',
  'Collector Ouphe',
  'Dauthi Voidwalker',
  OPPOSITION_AGENT,
]);

// these have engine rules (recursion.ts plays Life // Death and Yawgmoth's Will)
C.registerKnown([
  ...Object.keys(VALUE),
  ...HOLD,
  CROP_ROTATION,
  LAST_MARCH_OF_THE_ENTS,
  STINGING_STUDY,
  'Life',
  "Yawgmoth's Will",
  'Braids, Arisen Nightmare',
  'Sheoldred, the Apocalypse',
  'Noxious Revival',
]);
