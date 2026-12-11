/**
 * Mulligan rules: which opening hands a deck keeps. A rule is plain data, so it is easy to read and to change.
 *
 * Mulligans in the pod: the first one is free (a new 7), then London (draw 7, bottom the extras):
 *   attempt 0: the first 7        attempt 1: a new 7 (the free mulligan)
 *   attempt 2: 7 cards, keep 6    attempt 3: 7 cards, keep 5 (always kept)
 * `keep[i]` lists the ways to keep attempt i; the last list is used for every later attempt, so a short rule
 * can be loosened by giving fewer lists. A hand is kept if ANY clause of its list matches.
 *
 * A clause:   { lands: [min, max], need: ["G", "ramp"] }
 *   lands    how many lands the hand has (modal double-faced lands count)
 *   sources  instead of lands (cEDH): how many mana sources, the lands plus the rule's `fastMana` cards
 *   mana     (a turbo deck) the mana the hand makes on the rule's `manaOnTurn.turn`: one per land, at most one land
 *            per turn, plus each card's mana in `manaOnTurn.cards` (a ritual's net gain, a rock's mana)
 *   need   every item must hold (default none). An item is
 *            "G"          at least one land that makes that colour (W, U, B, R or G; fetch lands count for all)
 *            "G>=2"       at least two of them
 *            "ramp"       at least one card of the tag called ramp (tags below)
 *            "ramp>=2"    at least two cards of that tag
 *            "cheap"      a spell costing 1-2 (built in)
 *            "colours"    the hand's lands make every colour of its spells costing 1-3 (built in)
 *
 * Example (a deck that needs green): keep 3-5 lands with a green source, or 2 lands with green and cheap ramp.
 *   { tags: { ramp: ["Sol Ring", "Rampant Growth"] },
 *     keep: [[{ lands: [3, 5], need: ["G"] }, { lands: [2, 2], need: ["G", "ramp"] }], [{ lands: [2, 6], need: ["G"] }]],
 *     alwaysKeep: 5 }
 */
import * as C from '../cards/cards';

export interface Clause {
  lands?: [number, number];
  sources?: [number, number];
  mana?: [number, number];
  need?: string[];
}

/** What a hand's `mana` counts: the lands it can have played by this turn, plus these cards' mana (the extra mana
 *  of a land that makes two goes here too). */
export interface ManaOnTurn {
  turn: number;
  cards: Record<string, number>;
}

export interface MulliganRule {
  /** Named groups of cards, for the "need" items. */
  tags?: Record<string, string[]>;
  /** Cards that count as a mana source for a clause's `sources`, like a land (moxes, Sol Ring, mana dorks). */
  fastMana?: string[];
  /** What a clause's `mana` counts (see above). */
  manaOnTurn?: ManaOnTurn;
  /** One list of clauses per attempt (see above). */
  keep: Clause[][];
  /** A hand of this many cards or fewer is always kept (default 5). */
  alwaysKeep?: number;
}

/** What every deck did before rules existed: keep 2 to 5 lands. */
export const DEFAULT_MULLIGAN: MulliganRule = {
  keep: [[{ lands: [2, 5] }]],
  alwaysKeep: 5,
};

const isLand = (card: C.CardDef) =>
  card.land !== null || card.mdfcLand !== null;

/** Does this hand satisfy one "need" item? */
function meets(rule: MulliganRule, hand: C.CardDef[], need: string): boolean {
  const match = /^([A-Za-z0-9]+)(?:>=(\d+))?$/.exec(need);
  if (!match) throw new Error(`bad mulligan need "${need}"`);
  const min = match[2] ? parseInt(match[2], 10) : 1;
  const name = match[1];
  if (/^[WUBRG]$/.test(name))
    return hand.filter((card) => C.landMakes(card, name)).length >= min;
  if (name === 'colours') return landsMakeColoursOfCheapSpells(hand);
  if (name === 'cheap')
    return (
      hand.filter(
        (card) => !isLand(card) && card.manaValue >= 1 && card.manaValue <= 2,
      ).length >= min
    );
  const names = rule.tags?.[name];
  if (!names) throw new Error(`mulligan need "${need}": no tag called ${name}`);
  return hand.filter((card) => names.includes(card.name)).length >= min;
}

/** Do the hand's lands make every colour of its spells costing 1 to 3? (Mana dorks count as spells: a green
 *  dork needs a green land.) */
function landsMakeColoursOfCheapSpells(hand: C.CardDef[]): boolean {
  const cheapSpells = hand.filter(
    (card) => !isLand(card) && card.manaValue >= 1 && card.manaValue <= 3,
  );
  return cheapSpells.every((spell) =>
    C.coloursOf(spell).every((colour) =>
      hand.some((card) => C.landMakes(card, colour)),
    ),
  );
}

/** How many mana sources the hand has: its lands and the rule's fast mana. */
export function countManaSources(
  rule: MulliganRule,
  hand: C.CardDef[],
): number {
  const fastMana = rule.fastMana ?? [];
  return hand.filter((card) => isLand(card) || fastMana.includes(card.name))
    .length;
}

/** The mana the hand makes on the rule's manaOnTurn turn (0 when the rule has none). */
export function manaOnTurnOf(rule: MulliganRule, hand: C.CardDef[]): number {
  if (!rule.manaOnTurn) return 0;
  const { turn, cards } = rule.manaOnTurn;
  const lands = Math.min(turn, hand.filter(isLand).length);
  return hand.reduce((mana, card) => mana + (cards[card.name] ?? 0), lands);
}

/** Keep this opening hand (attempt 0, 1, 2, ...)? */
export function keepsHand(
  rule: MulliganRule,
  attempt: number,
  hand: C.CardDef[],
): boolean {
  const clauses = rule.keep[Math.min(attempt, rule.keep.length - 1)];
  const lands = hand.filter(isLand).length;
  const sources = countManaSources(rule, hand);
  const mana = manaOnTurnOf(rule, hand);
  const isWithin = (count: number, range?: [number, number]) =>
    range === undefined || (count >= range[0] && count <= range[1]);
  return clauses.some(
    (clause) =>
      isWithin(lands, clause.lands) &&
      isWithin(sources, clause.sources) &&
      isWithin(mana, clause.mana) &&
      (clause.need ?? []).every((need) => meets(rule, hand, need)),
  );
}
