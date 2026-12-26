/**
 * Card facts that hold in any deck: what a land or rock taps for, which cards reduce costs, which cards are counters,
 * tutors or draw spells. A deck's *roles* (its combo pieces, engines, priorities) live in its own folder and are
 * registered with registerKnown (cards.ts) so the engine knows it has rules for them.
 */

/**
 * mana: W / U / B / R / G (one colour) / A (either of the deck's colours) / C / F (filter: pay 1,
 *       get U+B) / FGU (filter: pay 1, get G+U) / UB, GU (both colours) / "" (none)
 * etb:  untapped | tapped | catacomb (needs an Island/Swamp) | hollow (needs 2 basics) | shock (untapped for 2 life:
 *       GameCore.paysLifeForUntappedLand)
 */
export interface LandInfo {
  mana: string;
  etb?: string;
  island?: boolean;
  swamp?: boolean;
  forest?: boolean;
  plains?: boolean;
  mountain?: boolean;
  basic?: boolean;
  special?: string; // bounce | wilds | fetch
  /** A fetch land: the basic land types of the land cards it finds ("island", "mountain"). */
  fetches?: string[];
  cycling?: number;
  /** "Enters tapped unless ...", read from the card text: check:forest,island = you control a land of one of
   *  those types; fast = two or fewer other lands; slow = two or more other lands; basics2 = two or more basic
   *  lands (battle lands); others:3:island = three or more other Islands (Mystic Sanctuary).
   *  Game.entersTapped checks it. */
  cond?: string;
  /** The colours that cost 1 life when this land taps for them ("{T}: Add {G} or {U}. This land deals 1 damage to
   *  you." = "GU"; a pain land's {C} ability is free). */
  pain?: string;
  /** The life its coloured mana costs, when not 1 (Tarnished Citadel: 3). */
  painAmount?: number;
  /** It has a free "{T}: Add {C}." ability (pain lands, Tainted Wood). */
  colourless?: boolean;
  /** Its full mana needs another land with one of these types ("Activate only if you control an Island or a Swamp":
   *  island, swamp), or an artifact. */
  colourIf?: string[];
  /** What it taps for without that: C (Tainted Wood), or the colour of its first ability (Gloomlake Verge: U). */
  manaWithoutCondition?: string;
  /** The life it takes to enter untapped (etb: shock), when not 2 (the modal double-faced lands: 3). */
  lifeToEnterUntapped?: number;
  /** It makes only one of these colours, chosen as it enters ("UB": a Pathway's two faces). */
  oneColourOf?: string;
  /** Its search finds only basic lands (Prismatic Vista). */
  fetchesOnlyBasics?: boolean;
  /** "When this land enters, scry 1." */
  scry?: boolean;
  /** "When this land enters, surveil 1." (Undercity Sewers) */
  surveil?: boolean;
}

/** Filter sources (pay 1, get two coloured mana): F = Dimir (Signet, Darkwater Catacombs), FGU = Simic (Overflowing
 *  Basin). The value is the two colours made, the second one is what a generic payment feeds it last. */
export const FILTER_COLOURS: Record<string, [string, string]> = {
  F: ['U', 'B'],
  FGU: ['G', 'U'],
};
export const isFilterKind = (kind: string | null): boolean =>
  kind !== null && kind in FILTER_COLOURS;

/** The kind of "add N mana in any combination of these colours" (Vivi Ornitier: 'UR*3' is three of {U} and/or {R}). */
export const colourCombinationKind = (colours: string, count: number): string =>
  `${colours}*${count}`;

/** The colours and the mana count of a colour-combination kind, or null for another kind. */
export function parseColourCombinationKind(
  kind: string,
): { colours: string; count: number } | null {
  const match = /^([WUBRG]+)\*(\d+)$/.exec(kind);
  return match ? { colours: match[1], count: parseInt(match[2], 10) } : null;
}

export const LANDS: Record<string, LandInfo> = {
  Island: { mana: 'U', island: true, basic: true },
  Swamp: { mana: 'B', swamp: true, basic: true },
  Forest: { mana: 'G', forest: true, basic: true },
  Plains: { mana: 'W', plains: true, basic: true },
  Mountain: { mana: 'R', mountain: true, basic: true },
  'Command Tower': { mana: 'A' },
  // a Swamp only on the battlefield (its rule, card-rules/black-mana.ts): a search for a Swamp can't find it
  'Urborg, Tomb of Yawgmoth': { mana: 'B' },
  // no "{T}: Add" of its own: its {2}, {T} ability is its rule (card-rules/black-mana.ts); land play and the
  // mulligan don't count it as a black source
  'Cabal Coffers': { mana: '' },
  'Darkwater Catacombs': { mana: 'F' },
  'Overflowing Basin': { mana: 'FGU' },
  'Dimir Aqueduct': { mana: 'UB', etb: 'tapped', special: 'bounce' },
  'Drowned Catacomb': { mana: 'A', etb: 'catacomb' },
  'Evolving Wilds': { mana: '', special: 'wilds' },
  'Terramorphic Expanse': { mana: '', special: 'wilds' },
  'Simic Growth Chamber': { mana: 'GU', etb: 'tapped', special: 'chamber' }, // returns a land to hand as it enters
  'Guildless Commons': { mana: 'C2', etb: 'tapped', special: 'chamber' },
  'Fabled Passage': { mana: '', special: 'wilds' }, // (the basic enters untapped with four or more lands)
  'Myriad Landscape': { mana: 'C', etb: 'tapped', special: 'myriad' }, // {2}, T, sac: two basics of one type, tapped
  'Exotic Orchard': { mana: 'A' },
  'Grim Backwoods': { mana: 'C' }, // {2}{B}{G}, {T}, sacrifice a creature: draw a card (a deck's choice)
  'Fetid Pools': {
    mana: 'A',
    etb: 'tapped',
    island: true,
    swamp: true,
    cycling: 2,
  },
  'Reliquary Tower': { mana: 'C' },
  'Sunken Hollow': { mana: 'A', etb: 'hollow', island: true, swamp: true },
  "Thespian's Stage": { mana: 'C' },
  'Underground River': { mana: 'A', pain: 'UB', colourless: true },
  'Jidoor, Aristocratic Capital': { mana: 'U', etb: 'tapped' }, // front face; Overture is the adventure
  // Codie (5 colours): three-colour lands make exactly their colours ("W/U/B")
  "Raffine's Tower": {
    mana: 'W/U/B',
    etb: 'tapped',
    island: true,
    swamp: true,
    plains: true,
    cycling: 3,
  },
  "Spara's Headquarters": {
    mana: 'G/W/U',
    etb: 'tapped',
    island: true,
    forest: true,
    plains: true,
    cycling: 3,
  },
  "Ziatora's Proving Ground": {
    mana: 'B/R/G',
    etb: 'tapped',
    swamp: true,
    mountain: true,
    forest: true,
    cycling: 3,
  },
  'Field of the Dead': { mana: 'C', etb: 'tapped' },
  // (from the opening hand of a player who goes later: any colour, engine/game/land-play.ts)
  'Gemstone Caverns': { mana: 'C' },
  'Horizon of Progress': { mana: 'A', pain: 'WUBRG' }, // one mana of any type a land you control could produce, 1 life
  "Minamo, School at Water's Edge": { mana: 'U' },
  'Yavimaya, Cradle of Growth': { mana: 'G', forest: true },
  'Volatile Fault': { mana: 'C' },
  'Maze of Ith': { mana: '' },
  'Glacial Chasm': { mana: '', special: 'chasm' }, // never played by the AI (creatures can't attack, 2 life a turn)
  // fetch lands: pay 1 life, sacrifice it, put a land card with one of its two basic land types onto the battlefield
  // (cracked as it is played, engine/game/land-play.ts)
  'Flooded Strand': fetchLand('plains', 'island'),
  'Polluted Delta': fetchLand('island', 'swamp'),
  'Bloodstained Mire': fetchLand('swamp', 'mountain'),
  'Wooded Foothills': fetchLand('mountain', 'forest'),
  'Windswept Heath': fetchLand('forest', 'plains'),
  'Marsh Flats': fetchLand('plains', 'swamp'),
  'Scalding Tarn': fetchLand('island', 'mountain'),
  'Verdant Catacombs': fetchLand('swamp', 'forest'),
  'Arid Mesa': fetchLand('mountain', 'plains'),
  'Misty Rainforest': fetchLand('forest', 'island'),
  'Prismatic Vista': {
    mana: '',
    special: 'fetch',
    fetches: ['plains', 'island', 'swamp', 'mountain', 'forest'],
    fetchesOnlyBasics: true,
  },
  // one of its two faces is played
  'Clearwater Pathway': { mana: 'A', oneColourOf: 'UB' },
  // the basic land type we choose, untapped for 2 life
  'Multiversal Passage': { mana: 'A', etb: 'shock', oneColourOf: 'WUBRG' },
  // {T}: Add {C}{C}; it deals 2 damage to us (its rule, card-rules/mana-sources.ts)
  'Ancient Tomb': { mana: 'C2' },
  // {T}: Add {C}{C}; sacrificed when we play another land (its rule, card-rules/mana-sources.ts)
  'City of Traitors': { mana: 'C2' },
  // {G} for each creature we control (its rule)
  "Gaea's Cradle": { mana: '' },
  'City of Brass': { mana: 'A', pain: 'WUBRG' },
  'Mana Confluence': { mana: 'A', pain: 'WUBRG' },
  'Tarnished Citadel': {
    mana: 'A',
    pain: 'WUBRG',
    painAmount: 3,
    colourless: true,
  },
  // CHECK WHEN ANOTHER DECK PLAYS IT: in a pod the opponent we target gets a 1/1 Spirit for each tap.
  'Forbidden Orchard': { mana: 'A' },
  // {T}: {C} (its text would read as any colour: that costs {1} more, a filter the payment can't model).
  // CHECK WHEN ANOTHER DECK PLAYS IT: the {1}, {T} colour filter, the enter trigger (phase out a creature) and {4}: put
  // it onto the battlefield from hand are not modelled.
  'Talon Gates of Madara': { mana: 'C' },
  // enters tapped unless it is our first, second or third turn; any colour for 1 life, {C} for free
  'Starting Town': {
    mana: 'A',
    pain: 'WUBRG',
    colourless: true,
    cond: 'firstThreeTurns',
  },
  // {T}, pay 1 life: {B} or {R}. Its damage ability is the deck's to use.
  'Mount Doom': { mana: 'B/R', pain: 'BR' },
};

/** A fetch land that finds a land card of either basic land type. */
function fetchLand(firstType: string, secondType: string): LandInfo {
  return { mana: '', special: 'fetch', fetches: [firstType, secondType] };
}
/** Modal double-faced spells that may be played as a land instead. */
export const MDFC_LAND_BACK: Record<string, LandInfo> = {
  'Waterlogged Teachings': { mana: 'A', etb: 'tapped' },
  'Sink into Stupor': { mana: 'U', etb: 'shock', lifeToEnterUntapped: 3 },
  'Sea Gate Restoration': { mana: 'U', etb: 'shock', lifeToEnterUntapped: 3 },
};
/** card name: [spell name, cost, effect key] */
export const ADVENTURE: Record<string, [string, string, string]> = {
  'Jidoor, Aristocratic Capital': ['Overture', '{4}{U}{U}', 'mill_half_one'],
};
/** Mana rocks: C2 / C / A / F */
export const ROCKS: Record<string, string> = {
  'Sol Ring': 'C2',
  'Arcane Signet': 'A',
  'Dimir Signet': 'F',
  'Fellwar Stone': 'A',
  'Talisman of Dominance': 'A',
  "Bender's Waterskin": 'A',
  "Commander's Sphere": 'A',
  'Chromatic Lantern': 'A',
  'Pristine Talisman': 'C',
  // {T}: Add {R} (its copy effect: card-rules/copies.ts)
  'Cursed Mirror': 'R',
  // {T}: {C}{C}{C}, it doesn't untap (its rule, card-rules/mana-sources.ts): in this table so the engine does not read
  // its text as one {C}
  'Grim Monolith': 'C3',
  // {T}: {U} or {R} (or {R} or {G}) and 1 damage to us (their rule, card-rules/mana-sources.ts)
  'Talisman of Creativity': 'U/R',
  'Talisman of Impulse': 'R/G',
  // {1}, {T}: Add {W}{U}: one mana more, of either colour
  'Azorius Signet': 'W/U',
  'Midnight Clock': 'U',
  'Dungeon Map': 'C',
  "Sarevok's Tome": 'C', // {C}{C} with the initiative (GameCore.manaSourceKind)
  // CHECK WHEN ANOTHER DECK PLAYS IT: its enter trigger (steal a creature until end of turn) does nothing yet.
  "Loki's Scepter": 'A',
};

// cost reducers (+ Voracious Reader, the transformed Curious Homunculus)
export const REDUCE_INSTANT_SORCERY_COST = new Set([
  'Baral, Chief of Compliance',
  'Case of the Ransacked Lab',
  'Mocking Sprite',
  'Thunderclap Drake',
  'Wizards of Thay',
  'Archmage of Runes',
]);
export const REDUCE_NONCREATURE = new Set(['Geist of Saint Thalia']);
/** Affinity for creatures: costs {1} less for each creature we control (generic mana only). */
export const AFFINITY_FOR_CREATURES = new Set(['Witherbloom, the Balancer']);
export const REDUCE_BLUE = new Set([
  'Nightscape Familiar',
  'Sapphire Medallion',
]);
export const REDUCE_FROM_GRAVEYARD_BY_2 = new Set([
  'Emet-Selch of the Third Seat',
]);

export const COUNTERS = new Set([
  "An Offer You Can't Refuse",
  'Arcane Denial',
  "Archmage's Charm",
  'Counterspell',
  'Dispel',
  "It'll Quench Ya!",
  'Mana Sculpt',
  'Unwind',
  'Muddle the Mixture',
  'Spell Pierce',
  'Rewind',
]);
/** Creatures that tap for mana (they can't tap the turn they arrive). */
export const MANA_CREATURES: Record<string, string> = {
  'Llanowar Elves': 'G',
  'Elvish Mystic': 'G',
  'Fyndhorn Elves': 'G',
  'Boreal Druid': 'C',
  'Sylvan Caryatid': 'A',
  'Skull Prophet': 'A',
  'Birds of Paradise': 'A',
  'Prize Pig': 'A',
  'Noble Hierarch': 'G/W/U',
  'Ignoble Hierarch': 'B/R/G',
  "Avacyn's Pilgrim": 'W',
  // and 1 damage to us (its rule, card-rules/mana-sources.ts)
  'Elves of Deep Shadow': 'B',
  // CHECK WHEN ANOTHER DECK PLAYS IT: its mana of any colour for legendary spells is not modelled ({C} only).
  'Delighted Halfling': 'C',
};
/** Creatures that untap lands when they enter (Peregrine Drake 5, Cloud of Faeries 2). */
export const UNTAP_ON_ETB: Record<string, number> = {
  'Peregrine Drake': 5,
  'Cloud of Faeries': 2,
};
export const TUTORS = new Set([
  'Diabolic Tutor',
  'Gifts Ungiven',
  'Insatiable Avarice',
  'Personal Tutor',
  'Solve the Equation',
  'Waterlogged Teachings',
  'Wishclaw Talisman',
  'Merchant Scroll', // a blue instant
]);
export const RITUALS = new Set([
  'Dark Ritual',
  'High Tide',
  'Bubbling Muck',
  'Cabal Ritual',
  'Energy Tap',
  'Drain Power',
  'Rite of Flame',
  'Culling the Weak',
]);

/** Instant / sorcery draw and selection: value = rough "cards gained". */
export const DRAW_SPELLS: Record<string, number> = {
  Brainstorm: 1.2,
  Consider: 1.0,
  Opt: 1.0,
  Ponder: 1.2,
  Preordain: 1.2,
  'Deep Analysis': 2.0,
  Diresight: 2.3,
  "Night's Whisper": 2.0,
  'Stock Up': 2.4,
  'See the Truth': 1.5,
  Energybending: 1.0,
  'Focus the Mind': 2.2,
  'Frantic Search': 1.0,
  Windfall: 2.0,
  'Insatiable Avarice': 2.5,
  'Prologue to Phyresis': 1.0, // cantrip; its poison counter stays, so casting it early sets up Expansion Algorithm
  'Chart a Course': 1.6,
  'Read the Bones': 2.0,
  'Pieces of the Puzzle': 2.0,
  'Fact or Fiction': 2.3,
};

/** Which lands a land-search spell may find: basic = a basic land, forest = a Forest card, plains = a Plains card,
 *  types = a land with a basic land type other than Forest (Farseek), any = any land. */
export type LandKind = 'basic' | 'forest' | 'plains' | 'types' | 'any';
/** What a land-search spell does (engine/game/land-search.ts plays it; the deck picks the lands). */
export interface LandSearchSpell {
  landCount: number;
  /** The lands enter tapped. */
  tapped: boolean;
  kind: LandKind;
  /** Lands we sacrifice first (Cycle of Renewal, Planar Engineering). */
  landsToSacrifice?: number;
  /** Cultivate: the second land goes to the hand. */
  secondLandToHand?: boolean;
  /** Every land goes to the hand (Sylvan Scrying). */
  toHand?: boolean;
}
export const LAND_SEARCH: Record<string, LandSearchSpell> = {
  'Rampant Growth': { landCount: 1, tapped: true, kind: 'basic' },
  'Shared Roots': { landCount: 1, tapped: true, kind: 'basic' },
  Farseek: { landCount: 1, tapped: true, kind: 'types' },
  "Nature's Lore": { landCount: 1, tapped: false, kind: 'forest' },
  'Three Visits': { landCount: 1, tapped: false, kind: 'forest' },
  Cultivate: {
    landCount: 2,
    tapped: true,
    kind: 'basic',
    secondLandToHand: true,
  },
  'Explosive Vegetation': { landCount: 2, tapped: true, kind: 'basic' },
  'Grow from the Ashes': { landCount: 1, tapped: false, kind: 'basic' },
  'Cycle of Renewal': {
    landCount: 2,
    tapped: true,
    kind: 'basic',
    landsToSacrifice: 1,
  },
  'Planar Engineering': {
    landCount: 4,
    tapped: true,
    kind: 'basic',
    landsToSacrifice: 2,
  },
  'Hour of Promise': { landCount: 2, tapped: true, kind: 'any' },
  'Sylvan Scrying': { landCount: 1, tapped: false, kind: 'any', toHand: true },
};

/** What a reanimation spell does (engine/game/reanimation.ts plays it; the deck picks the creatures). Only our own
 *  graveyard: a pod game can't reach another player's. */
export interface ReanimationSpell {
  /** How many creatures, or all of them (Rise of the Dark Realms). */
  count: number | 'all';
  maxManaValue?: number;
  nonlegendary?: boolean;
  tapped?: boolean;
  /** Persist: the creature comes back with a -1/-1 counter. */
  minusOneCounter?: boolean;
  /** Reanimate: we lose life equal to its mana value. */
  loseLifeEqualToManaValue?: boolean;
  /** Exhume: each other player puts a creature card from its graveyard onto the battlefield too. */
  eachPlayer?: boolean;
  /** An Aura (Animate Dead, Necromancy): it reanimates when it enters, as a permanent. */
  isAura?: boolean;
}
export const REANIMATION_SPELLS: Record<string, ReanimationSpell> = {
  Persist: { count: 1, nonlegendary: true, minusOneCounter: true },
  Unearth: { count: 1, maxManaValue: 3 },
  Zombify: { count: 1 },
  Victimize: { count: 2, tapped: true }, // its sacrifice is in its card rule (creature-spells.ts)
  Reanimate: { count: 1, loseLifeEqualToManaValue: true },
  'Dread Return': { count: 1 },
  Exhume: { count: 1, eachPlayer: true },
  'Animate Dead': { count: 1, isAura: true },
  Necromancy: { count: 1, isAura: true },
  // CHECK WHEN ANOTHER DECK PLAYS IT: the +1/+1, the creature staying tapped (it doesn't untap unless we pay {1}{B}
  // each upkeep) and its sacrifice when the Aura leaves are not modelled.
  'Dance of the Dead': { count: 1, isAura: true, tapped: true },
  'Rise of the Dark Realms': { count: 'all' },
};

/** Permanents the engine gives their enter, death or upkeep rules (engine/card-rules/permanents.ts and engine/game/card-draw.ts). */
export const COMMON_PERMANENTS = [
  'Solemn Simulacrum',
  'Wood Elves',
  'Eternal Witness',
  'Timeless Witness',
  'Phyrexian Arena',
  'Massacre Wurm',
  'Elvish Visionary',
  'Midnight Reaper',
  'Moldervine Reclamation',
  'Corpse Augur',
  'Tireless Tracker',
];

export const KNOWN = new Set<string>([
  ...COMMON_PERMANENTS,
  ...Object.keys(LAND_SEARCH),
  ...Object.keys(REANIMATION_SPELLS),
  ...Object.keys(LANDS),
  ...Object.keys(MDFC_LAND_BACK),
  ...Object.keys(ROCKS),
  ...REDUCE_INSTANT_SORCERY_COST,
  ...REDUCE_NONCREATURE,
  ...AFFINITY_FOR_CREATURES,
  ...REDUCE_BLUE,
  ...REDUCE_FROM_GRAVEYARD_BY_2,
  ...COUNTERS,
  ...TUTORS,
  ...Object.keys(DRAW_SPELLS),
  ...Object.keys(UNTAP_ON_ETB),
  ...Object.keys(MANA_CREATURES),
]);
