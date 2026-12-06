/** Sisay, Weatherlight Captain's deck (cEDH): card names and values. The rules of its cards are the engine's
 *  (engine/card-rules/mana-sources.ts and the others). */
import * as C from '../../engine/cards/cards';

export const SISAY = 'Sisay, Weatherlight Captain';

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
  'Lotho, Corrupt Shirriff': 60,
  'Tataru Taru': 55,
  'Ragavan, Nimble Pilferer': 62,
};

/** Cards never cast in a goldfish game: counterspells, removal and protection (the pod uses them as answers), and
 *  Imposter Mech (it can only copy an opponent's creature). */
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
]);

C.registerKnown([...Object.keys(VALUE), ...HOLD]);
