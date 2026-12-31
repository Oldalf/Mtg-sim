/**
 * Interaction cards, as a pod uses them (see engine/pod/PLAN.md, step 3). A card is a card in every deck, so this is one shared table.
 *
 * - counter: an instant that counters a spell on the stack (`spells` says which spells it may target).
 * - removal: takes one permanent (or `count` of them) off the battlefield (or steals it: `how` "steal"). `instant`
 *   ones can answer a win attempt.
 * - wipe: all creatures ("all"), those with power 3 or more ("power3"), those bigger than our smallest ("bigger"),
 *   all creatures back to their owners' hands ("bounce"), the attacking creatures back to hand ("attackers", cast
 *   when we are attacked), all but those of the creature type the caster names ("other-types"), or the creatures that
 *   entered this turn ("entered": Force of Despair).
 * - ability: counters an activated ability (Stifle). With `how`, the permanent whose ability it was is lost too
 *   (Tishana's Tidebinder: it loses all abilities while she stays, played as exiled). Only the interactive goldfish
 *   casts these (goldfish-answers.ts, from a deck's WinAttempt.abilities); a pod leaves them in hand.
 * `cost` replaces the printed mana cost (Wash Away: the cleave cost, the mode that counters any spell).
 * A counter with `hits` also has a removal mode (Pyroblast: counter a blue spell or destroy a blue permanent); only the
 * interactive goldfish uses that mode.
 */
export type Hit =
  'creature' | 'artifact' | 'enchantment' | 'planeswalker' | 'land';
export interface Answer {
  kind: 'counter' | 'removal' | 'wipe' | 'ability';
  instant: boolean;
  spells?: 'any' | 'noncreature' | 'instant' | 'instant-sorcery';
  hits?: Hit[];
  how?: 'destroy' | 'exile' | 'bounce' | 'steal';
  count?: number;
  wipe?:
    | 'all'
    | 'power3'
    | 'bigger'
    | 'bounce'
    | 'attackers'
    | 'other-types'
    | 'entered';
  cost?: string;
  /** An ability and not a spell (a channel land): it works when its player can't cast spells. */
  isNotASpell?: boolean;
  /** A counterspell for spells of this mana value only (Mental Misstep: 1). */
  manaValue?: number;
  /** Removal for permanents of this mana value or less only (Fatal Push: 2, its revolt not modelled). */
  maxManaValue?: number;
  /** Damage: removal for creatures of this toughness or less only (Lightning Bolt: 3). */
  maxToughness?: number;
  /** Spells and permanents of this colour only (Pyroblast, Red Elemental Blast: blue). */
  colour?: 'blue';
  /** Targets it can't take: "artifact" (nonartifact), "black" (nonblack), "counters" (a creature with counters on it),
   *  "basic" (a basic land). */
  not?: ('artifact' | 'black' | 'counters' | 'basic')[];
  /** What the target's owner gets: a 3/3 token, a basic land (tapped), life equal to its power, a 2/2 (manifest),
   *  two token copies of it with half its power and toughness (Saw in Half). */
  gives?: 'token3' | 'land' | 'life' | 'manifest' | 'half-copies';
  /** Life the caster pays. */
  pay?: number;
  /** The caster loses life equal to the target's mana value (Feed the Swarm). */
  losesLifeEqualToManaValue?: boolean;
  /** Its additional cost: tap an untapped Vampire we control (New Blood). */
  tapsOurVampire?: boolean;
}

/** Can it answer a win attempt at instant speed? Not a wipe, and not Saw in Half: the owner's two copies of the win
 *  piece would go on with the win. */
export function canAnswerAWin(answer: Answer): boolean {
  return (
    answer.instant && answer.kind !== 'wipe' && answer.gives !== 'half-copies'
  );
}

const counter = (spells: Answer['spells'] = 'any', cost?: string): Answer => ({
  kind: 'counter',
  instant: true,
  spells,
  cost,
});
const kill = (
  hits: Hit[],
  how: Answer['how'] = 'destroy',
  instant = true,
  count = 1,
  more: Partial<Answer> = {},
): Answer => ({ kind: 'removal', instant, hits, how, count, ...more });
const wipe = (wipeKind: Answer['wipe'], instant = false): Answer => ({
  kind: 'wipe',
  instant,
  wipe: wipeKind,
});
const abilityCounter = (how?: Answer['how']): Answer => ({
  kind: 'ability',
  instant: true,
  how,
});
const NONLAND: Hit[] = ['creature', 'artifact', 'enchantment', 'planeswalker'];

export const ANSWERS: Record<string, Answer> = {
  // ---- counterspells ("unless its controller pays" ones count as hard counters: a deck going for the win is tapped out)
  Counterspell: counter(),
  'Mana Drain': counter(),
  'Void Shatter': counter(),
  // (free by pitching a blue card, or with a commander out: Game.answerCost)
  'Force of Will': counter(),
  'Fierce Guardianship': counter('noncreature'),
  // (returns the spell to its owner's hand: it is stopped this time)
  'Sink into Stupor': counter(),
  'Arcane Denial': counter(),
  "It'll Quench Ya!": counter(),
  "Archmage's Charm": counter(),
  'Mana Sculpt': counter(),
  // (free by returning an Island: Game.answerCost; Bilbo's Gambit returns the spell to hand, so it is stopped this time)
  Daze: counter(),
  "Bilbo's Gambit": counter(),
  Rewind: counter(),
  Refute: counter(),
  'Aether Spike': counter(),
  'Divert Disaster': counter(),
  'Spell Syphon': counter(),
  'Wash Away': counter('any', '{1}{U}{U}'),
  "An Offer You Can't Refuse": counter('noncreature'),
  Unwind: counter('noncreature'),
  Negate: counter('noncreature'),
  'Spell Pierce': counter('noncreature'),
  Dispel: counter('instant'),
  'Muddle the Mixture': counter('instant-sorcery'),
  // (the cEDH staples of the interactive goldfish, C4b; Pact's upkeep payment: pod-answers.ts, Swan Song's Bird is not
  // made, Swan Song may also counter an artifact here, Mindbreak Trap costs its mana; Force of Negation is free off our turn
  // by exiling a blue card, Snuff Out for 4 life, Deadly Rollick with our commander out: pod-answers.ts)
  'Pact of Negation': counter(),
  'Swan Song': counter('noncreature'),
  Flusterstorm: counter('instant-sorcery'),
  'Mental Misstep': { ...counter(), manaValue: 1 },
  'Force of Negation': counter('noncreature'),
  'Mindbreak Trap': counter(),
  // (cycling is the deck's; the {2} the caster may pay is not asked: a hard counter, like the other soft counters)
  Miscalculation: counter(),
  Miscast: counter('instant-sorcery'),
  // (the spell is plotted: cast free on a later turn; played as countered)
  'Aven Interrupter': counter(),
  Pyroblast: { ...counter(), colour: 'blue', hits: NONLAND },
  'Red Elemental Blast': { ...counter(), colour: 'blue', hits: NONLAND },
  // ---- ability counters (the interactive goldfish only)
  Stifle: abilityCounter(),
  "Tishana's Tidebinder": abilityCounter('exile'),
  // ---- instant-speed removal
  'Snuff Out': kill(['creature'], 'destroy', true, 1, { not: ['black'] }),
  // (4 damage divided: one creature is enough at a win)
  Pyrokinesis: kill(['creature'], 'destroy', true, 1, { maxToughness: 4 }),
  // (it enters as a 1/1 too; played as a spell)
  'Orcish Bowmasters': kill(['creature'], 'destroy', true, 1, {
    maxToughness: 1,
  }),
  'Into the Flood Maw': kill(['creature'], 'bounce'),
  'Chain of Vapor': kill(NONLAND, 'bounce'),
  // CHECK WHEN ANOTHER DECK PLAYS IT: the overload ({6}{U}: each nonland permanent we don't control) is not cast
  'Cyclonic Rift': kill(NONLAND, 'bounce'),
  // (free by pitching a blue card: Game.answerCost)
  Snapback: kill(['creature'], 'bounce'),
  // the +3/-3 mode three times: toughness 9 or less dies, indestructible or not
  // CHECK WHEN ANOTHER DECK PLAYS IT: the blink mode (exile a nonland permanent, it returns tapped) and the Scions
  'Eldrazi Confluence': kill(['creature'], 'destroy', true, 1, {
    maxToughness: 9,
  }),
  "Archdruid's Charm": kill(['artifact', 'enchantment'], 'exile'),
  'Force of Vigor': kill(['artifact', 'enchantment'], 'destroy', true, 2),
  "Nature's Claim": kill(['artifact', 'enchantment']),
  'Fatal Push': kill(['creature'], 'destroy', true, 1, { maxManaValue: 2 }),
  'Heartless Act': kill(['creature'], 'destroy', true, 1, {
    not: ['counters'],
  }),
  'Infernal Grasp': kill(['creature'], 'destroy', true, 1, { pay: 2 }),
  'Go for the Throat': kill(['creature'], 'destroy', true, 1, {
    not: ['artifact'],
  }),
  Pongify: kill(['creature'], 'destroy', true, 1, { gives: 'token3' }),
  'Rapid Hybridization': kill(['creature'], 'destroy', true, 1, {
    gives: 'token3',
  }),
  'Path to Exile': kill(['creature'], 'exile', true, 1, { gives: 'land' }),
  'Swords to Plowshares': kill(['creature'], 'exile', true, 1, {
    gives: 'life',
  }),
  'Reality Shift': kill(['creature'], 'exile', true, 1, { gives: 'manifest' }),
  'Extended Absence': kill(['creature', 'planeswalker'], 'exile'),
  Mortify: kill(['creature', 'enchantment']),
  'Beast Within': kill(NONLAND, 'destroy', true, 1, { gives: 'token3' }),
  "Assassin's Trophy": kill(NONLAND, 'destroy', true, 1, { gives: 'land' }),
  'Chaos Warp': kill(NONLAND, 'destroy'), // (shuffled away; the top card it may give back is not modelled)
  'Deadly Rollick': kill(['creature'], 'exile'),
  // (it can't be countered: not modelled, a winner's counterspell may still meet it)
  'Abrupt Decay': kill(NONLAND, 'destroy', true, 1, { maxManaValue: 3 }),
  // (-5/-5; the two {B/P} are paid with 4 life)
  Dismember: kill(['creature'], 'destroy', true, 1, {
    maxToughness: 5,
    cost: '{1}',
    pay: 4,
  }),
  // (split second: the engine reads its keyword, so it can't be countered back)
  'Krosan Grip': kill(['artifact', 'enchantment']),
  // (convoke and its connive are not modelled: paid with mana)
  'Lethal Scheme': kill(['creature', 'planeswalker']),
  'Anguished Unmaking': kill(NONLAND, 'exile', true, 1, { pay: 3 }),
  Snap: kill(['creature'], 'bounce'),
  // (an enchantment: its enter trigger exiles the target until it leaves, so it works at sorcery speed)
  // CHECK WHEN ANOTHER DECK PLAYS IT: the exile is for good here (it ends if the enchantment is removed), and its channel
  // ({1}{W}, discard: exile at instant speed, back at the next end step) is not an answer here
  'Touch the Spirit Realm': kill(['creature', 'artifact'], 'exile', false),
  'Kill! Maim! Burn!': kill(['creature', 'artifact']),
  "Isildur's Fateful Strike": kill(['creature']),
  'Untimely Malfunction': kill(['artifact']),
  // (a commander goes to the command zone, so it doesn't die: no copies)
  'Saw in Half': kill(['creature'], 'destroy', true, 1, {
    gives: 'half-copies',
  }),
  // ---- sorcery-speed removal
  'Aether Gale': kill(NONLAND, 'bounce', false, 6),
  'Feed the Swarm': kill(['creature', 'enchantment'], 'destroy', false, 1, {
    losesLifeEqualToManaValue: true,
  }),
  // (the text change to Vampire isn't modelled)
  'New Blood': kill(['creature'], 'steal', false, 1, { tapsOurVampire: true }),
  // ---- wipes
  'Toxic Deluge': wipe('all'),
  'Day of Judgment': wipe('all'),
  'Singularity Rupture': wipe('all'),
  Dusk: wipe('power3'),
  // (the type is the caster's chosenCreatureType; without one, every creature dies)
  'Kindred Dominance': wipe('other-types'),
  'Fell the Mighty': wipe('bigger'),
  Evacuation: wipe('bounce', true),
  Aetherize: wipe('attackers', true),
  // CHECK WHEN ANOTHER DECK PLAYS IT: a pod doesn't cast it (it needs an opponent's creature entering this turn, and
  // the free cast off our turn by exiling a black card); it is not cast after our turn either: that would kill ours
  'Force of Despair': wipe('entered', true),
};
/**
 * Protection a deck casts just before going for the win, so the others can't answer it.
 * - Silence: no opponent can cast spells this turn.
 * - Orim's Chant: one target player can't cast spells (the opponent holding the most interaction).
 * - Autumn's Veil: blue and black spells can't counter our spells or target our creatures.
 * `cost` is the mana cost (Orim's Chant is not kicked).
 */
export interface Protection {
  cost: string;
  stops: 'all-opponents' | 'one-opponent' | 'blue-black-cards';
}
export const PROTECTIONS: Record<string, Protection> = {
  Silence: { cost: '{W}', stops: 'all-opponents' },
  "Orim's Chant": { cost: '{W}', stops: 'one-opponent' },
  "Autumn's Veil": { cost: '{G}', stops: 'blue-black-cards' },
  'Veil of Summer': { cost: '{G}', stops: 'blue-black-cards' },
};
/** Shriekmaw's enters-the-battlefield trigger (Meren). */
export const SHRIEKMAW: Answer = {
  kind: 'removal',
  instant: false,
  hits: ['creature'],
  how: 'destroy',
  not: ['artifact', 'black'],
};

/** Spells that matter more than their mana value says (added to 10 x mana value when an opponent decides whether to counter).
 *  Anyone counters a spell at 85 or more (counter_any); from 60 (counter_at) a player counters it if it holds two counterspells
 *  and the caster is its biggest threat. */
export const KEY_SPELLS: Record<string, number> = {
  // Meren
  'Gray Merchant of Asphodel': 40,
  'Grave Titan': 15,
  'Sepulchral Primordial': 10,
  'Lotleth Giant': 30,
  'Protean Hulk': 15,
  'Junji, the Midnight Sky': 15,
  // Mike
  'Laboratory Maniac': 55,
  'Jace, Wielder of Mysteries': 35,
  'Psychosis Crawler': 35,
  'Twenty-Toed Toad': 40,
  "Teferi's Ageless Insight": 30,
  // Aesi
  'Retreat to Coralhelm': 55,
  "Blue Sun's Zenith": 20,
  'Lotus Cobra': 30,
  'Eternal Dominion': 10,
  // Gale
  Traumatize: 35,
  'Duskmantle Guildmage': 50,
  'The Mindskinner': 25,
  'Syr Konrad, the Grim': 15,
  'Riverchurn Monument': 30,
  // Sam & Frodo
  'Pippin, Warden of Isengard': 20,
  'Toxic Deluge': 30,
};

/** A counter ability of a permanent (it counts as a hard counter, as the "unless its controller pays" counterspells in
 *  hand do: a deck going for the win is tapped out). */
export interface BoardCounter {
  cost: string;
  spells: Answer['spells'];
  /** The permanent is sacrificed to pay for it. */
  sacrifice?: boolean;
  /** A land we control returns to our hand to pay for it. */
  returnLand?: boolean;
}
export const BOARD_COUNTERS: Record<string, BoardCounter> = {
  // {U}, sacrifice it: counter target instant or sorcery spell unless its controller pays {3}
  'Diversion Unit': { cost: '{U}', spells: 'instant-sorcery', sacrifice: true },
  // {U}, sacrifice it: counter target noncreature spell (persist then brings it back once)
  'Glen Elendra Archmage': {
    cost: '{U}',
    spells: 'noncreature',
    sacrifice: true,
  },
  // {3}, return a land you control to its owner's hand: counter target spell unless its controller pays {3}
  'Soratami Savant': { cost: '{3}', spells: 'any', returnLand: true },
};
