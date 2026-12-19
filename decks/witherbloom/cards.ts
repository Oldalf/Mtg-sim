/** Witherbloom's deck: card names and values. The rules of its cards are the engine's (engine/card-rules/). */
import * as C from '../../engine/cards/cards';

export const WITHERBLOOM = 'Witherbloom, the Balancer';

/** How much the AI wants each card on the battlefield (the rest: 40 for a creature, 30 otherwise). Mana first, then
 *  the engines and the pieces of the loops. */
export const VALUE: Record<string, number> = {
  'Sol Ring': 100,
  'Chrome Mox': 90,
  'Mox Diamond': 90,
  'Mana Vault': 80,
  'Lotus Petal': 55,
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
  'Warren Soultrader': 80,
  'Chatterfang, Squirrel General': 80,
  'Yawgmoth, Thran Physician': 76,
  'Marionette Apprentice': 74,
  'Sephiroth, Fabled SOLDIER': 74,
  'Razaketh, the Foulblooded': 76,
  'Hoarding Broodlord': 76,
  'Eternal Witness': 60,
  'Arasta of the Endless Web': 60,
  'Springheart Nantuko': 60,
  'Lurking Predators': 50,
};

/** Cards never cast in a goldfish game: removal, protection and stax (no targets, and they would cost mana for
 *  nothing). Rules for the loop cards come with the loops. */
export const HOLD = new Set<string>([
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
  'Opposition Agent',
  'Noxious Revival',
]);

C.registerKnown([...Object.keys(VALUE), ...HOLD]);
