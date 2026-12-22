/**
 * Tokens whose rules the engine knows, so every deck makes the same one.
 * (makeToken / makeArtifactToken return the same definition for the same name and stats, so a deck's own
 * makeArtifactToken('Treasure') is this one too.)
 */
import { CardData, CardDef, makeArtifactToken, makeToken } from './cards';

/** "{T}, Sacrifice this token: Add one mana of any color." GameCore taps it only when lands and rocks fall short. */
export const TREASURE = makeArtifactToken('Treasure');

/** Rasputin, the Oneiromancer's Knight. (Its protection from red is not modelled.) */
export const KNIGHT = makeToken('Knight', 2, 2, 'white');

/** "{2}, Sacrifice this token: Draw a card." (Tireless Tracker makes them: engine/game/card-draw.ts.) */
export const CLUE = makeArtifactToken('Clue');

/** "Sacrifice this token: Add {C}." Spent like a Treasure: last. */
export const ELDRAZI_SPAWN = makeToken('Eldrazi Spawn', 0, 1);
/** Ominous Seas' 8/8 Kraken. */
export const KRAKEN = makeToken('Kraken', 8, 8, 'blue');
/** Mischievous Mystic's 1/1 Faerie with flying. */
export const FLYING_FAERIE = makeToken('Faerie', 1, 1, 'blue', ['flying']);
/** Bitterblossom's 1/1 black Faerie Rogue with flying. */
export const FLYING_FAERIE_ROGUE = makeToken('Faerie Rogue', 1, 1, 'black', [
  'flying',
]);
/** Meloku the Clouded Mirror's 1/1 blue Illusion with flying. */
export const FLYING_ILLUSION = makeToken('Illusion', 1, 1, 'blue', ['flying']);
/** Kykar's 1/1 white Spirit with flying. */
export const FLYING_SPIRIT = makeToken('Spirit', 1, 1, 'white', ['flying']);
/** Springheart Nantuko's 1/1 green Insect. */
export const GREEN_INSECT = makeToken('Insect', 1, 1, 'green');
/** Arasta of the Endless Web's 1/2 green Spider with reach. */
export const REACH_SPIDER = makeToken('Spider', 1, 2, 'green', ['reach']);
/** Grist, the Hunger Tide's Insect. */
export const GRIST_INSECT = makeToken('Insect', 1, 1, 'black green');
/** Woe Strider's Goat. */
export const GOAT = makeToken('Goat', 0, 1, 'white');
/** A 2/2 black Zombie (Grave Titan). */
export const ZOMBIE = makeToken('Zombie', 2, 2, 'black');
/** A 1/1 white Vampire with lifelink (Legion's Landing, Baron Bertram Graywater, Elenda, Preacher of the Schism). */
/** A 2/2 black Vampire with flying (Bloodline Keeper). */
export const FLYING_VAMPIRE = makeToken('Vampire', 2, 2, 'black', ['flying']);
export const LIFELINK_VAMPIRE = makeToken('Vampire', 1, 1, 'white', [
  'lifelink',
]);
/** A 2/2 black Zombie Druid (Teval, Teval's Judgment). */
export const ZOMBIE_DRUID = makeToken('Zombie Druid', 2, 2, 'black');
/** A 4/4 green Beast (Rampaging Baloths). */
export const BEAST = makeToken('Beast', 4, 4, 'green');

/** "{2}, {T}, Sacrifice this token: You gain 3 life." */
export const FOOD = makeArtifactToken('Food');
/** A 1/1 white Halfling (Farmer Cotton, Of Herbs and Stewed Rabbit). */
export const HALFLING = makeToken('Halfling', 1, 1, 'white');
/** A 1/1 white Soldier with lifelink (Merry, Warden of Isengard). */
export const LIFELINK_SOLDIER = makeToken('Soldier', 1, 1, 'white', [
  'lifelink',
]);
/** A 1/1 green Squirrel (Chatterfang). */
export const SQUIRREL = makeToken('Squirrel', 1, 1, 'green');
/** The Army amass makes (Orcish Bowmasters). */
export const ORC_ARMY = makeToken('Orc Army', 0, 0, 'black');
/** A 1/1 white Cat (Cat Collector). */
export const CAT = makeToken('Cat', 1, 1, 'white');
/** A 1/1 colourless Servo artifact creature (fabricate: Marionette Apprentice). */
export const SERVO = makeArtifactToken('Servo', 1, 1);
/** Gwaihir's 3/3 white Bird with flying. */
export const GREAT_BIRD = makeToken('Bird', 3, 3, 'white', ['flying']);

/** Desolation Twin's. */
export const ELDRAZI = makeToken('Eldrazi', 10, 10);
/** Edgar Markov's eminence. */
export const VAMPIRE = makeToken('Vampire', 1, 1, 'black');
/** Oketra's Monument's. */
export const VIGILANT_WARRIOR = makeToken('Warrior', 1, 1, 'white', [
  'vigilance',
]);
/** Black Market Connections' 3/2 changeling. */
export const SHAPESHIFTER = makeToken('Shapeshifter', 3, 2);
/** Mobilize's attacking Warriors (Avenger of the Fallen). */
export const MOBILIZE_WARRIOR = makeToken('Warrior', 1, 1, 'red');
/** Ophiomancer's. */
export const DEATHTOUCH_SNAKE = makeToken('Snake', 1, 1, 'black', [
  'deathtouch',
]);
/** Terastodon's. */
export const ELEPHANT = makeToken('Elephant', 3, 3, 'green');
/** Ob Nixilis, the Ascended's. */
export const FLYING_ANGEL = makeToken('Angel', 4, 4, 'white', ['flying']);
/** Koma, World-Eater's. */
export const KOMAS_COIL = makeToken("Koma's Coil", 3, 3, 'blue');

/** Firebender Ascension's 2/2 red Soldier with firebending 1. */
export const FIREBENDING_SOLDIER = new CardDef(
  'Soldier',
  {
    name: 'Soldier',
    type_line: 'Token Creature — Soldier',
    power: '2',
    toughness: '2',
    keywords: ['Firebending'],
    oracle: 'Firebending 1',
    token: true,
  } as CardData,
  {
    name: 'Soldier',
    face: {
      power: 2,
      toughness: 2,
      colours: ['red'],
      keywords: ['firebending'],
    },
  },
);
/** A goldfish game's stand-in for a creature card taken from an opponent's graveyard (Breach the Multiverse,
 *  Sepulchral Primordial): there are no graveyards to look at, so a vanilla 5/5 (Pontus, 2026-11-19). */
export const STOLEN_CREATURE = makeToken('Stolen creature', 5, 5);
/** A goldfish game's stand-in for a card Eternal Dominion takes from an opponent's library: a land of any colour. */
export const STOLEN_LAND = new CardDef('Stolen land', {
  name: 'Stolen land',
  type_line: 'Land',
  oracle: '{T}: Add one mana of any color.',
} as never);
/** Endless Swarm's. */
export const SNAKE = makeToken('Snake', 1, 1, 'green');
/** Undercellar Sweep's, tapped and attacking. */
export const SOLDIER = makeToken('Soldier', 1, 1, 'white');
/** Recruit's token (The Queen of Dale): a Human, so Katilda makes it a mana dork. */
export const HUMAN_SOLDIER = makeToken('Human Soldier', 1, 1, 'white');
/** Genku, Future Shaper's three, one of each a turn. */
export const FOX = makeToken('Fox', 2, 2, 'white', ['vigilance']);
export const MOONFOLK = makeToken('Moonfolk', 1, 2, 'blue', ['flying']);
export const RAT = makeToken('Rat', 1, 1, 'black', ['lifelink']);
/** Swan Song's, for the countered spell's controller. */
export const SWAN_SONG_BIRD = makeToken('Bird', 2, 2, 'blue', ['flying']);
/** Aether Channeler's. */
export const FLYING_BIRD = makeToken('Bird', 1, 1, 'white', ['flying']);
/** Niko, Light of Hope's Shard: an enchantment token, "{2}, Sacrifice this token: Scry 1, then draw a card." */
export const SHARD = new CardDef('Shard', {
  name: 'Shard',
  type_line: 'Token Enchantment — Shard',
  token: true,
} as CardData);

/** A 1/1 green Saproling (Sprout Swarm). */
export const SAPROLING = makeToken('Saproling', 1, 1, 'green');
