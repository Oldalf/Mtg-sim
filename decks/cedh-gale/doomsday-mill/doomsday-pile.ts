/**
 * The Doomsday pile of the Gale deck: which five cards to keep and in what order (primer: PRIMER.txt, win lines 1-3).
 * The pile is chosen by playing the finish on names only (finishWinsOnNames), for the hand we hold, once for "this
 * turn" and once for "after our next draw step" (Scion of Halaster with Gale out bins one of the top two cards).
 * The win: Thassa's Oracle with our library at most our devotion to blue; Thought Scour (mill two, draw) and the
 * cheap draws get it there.
 */
import { CardDef } from '../../../engine/cards/cards';
import { THASSAS_ORACLE } from '../../../engine/game/oracle-combo-deck';

export const DOOMSDAY = 'Doomsday';
export const THOUGHT_SCOUR = 'Thought Scour';
/** Draws that never look at or move the library: safe to cast with a pile in it. */
export const SAFE_DRAW_SPELLS = ['Gitaxian Probe', "Night's Whisper"];
const CARDS_DRAWN_BY: Record<string, number> = {
  'Gitaxian Probe': 1,
  "Night's Whisper": 2,
  [THOUGHT_SCOUR]: 1,
};
const SCOUR_MILLS = 2;
const PILE_SIZE = 5;
const MOST_FINISH_SPELLS = 12;
/** A card the pile has no use for, filled in from the cards left (the best of them). */
const FILLER = 'filler';
const FILLERS_TRIED = 2;

export interface PileSituation {
  handNames: string[];
  /** Names we may put in the pile (library and graveyard), each as often as we have it. */
  candidateNames: string[];
  /** Our devotion to blue with Thassa's Oracle on the battlefield. */
  devotionWithOracle: number;
  /** Gale and Scion of Halaster are out: our next draw step bins one of the top two cards. */
  isScionDrawActive: boolean;
}

export interface PilePlan {
  /** The five (or fewer) cards, top first. */
  pile: string[];
  /** Does it win with what we hold now? */
  winsThisTurn: boolean;
  /** Does it win after our next draw step? */
  winsNextTurn: boolean;
  /** The spells it casts: the finish costs this much. */
  spellsCast: string[];
}

/** How much the pile needs a card, for the Scion bin: the lowest goes (the fillers). */
export function pileNeed(name: string): number {
  if (name === THASSAS_ORACLE) return 100;
  if (name === THOUGHT_SCOUR) return 90;
  if (name in CARDS_DRAWN_BY) return 80;
  return 10;
}

/** The finish on names: Oracle when the library is small enough, else the next draw spell. Null when stuck. */
export function nextFinishSpell(
  handNames: string[],
  libraryLength: number,
): string | null {
  const isOracleInHand = handNames.includes(THASSAS_ORACLE);
  // (with Oracle in hand the mill comes first: it shrinks the library by three)
  const order = isOracleInHand
    ? [THOUGHT_SCOUR, ...SAFE_DRAW_SPELLS]
    : [...SAFE_DRAW_SPELLS, THOUGHT_SCOUR];
  if (libraryLength === 0) return null;
  return order.find((name) => handNames.includes(name)) ?? null;
}

/** Plays the finish on names: the spells cast, or null when Oracle never wins. */
function finishWinsOnNames(
  libraryNames: string[],
  handNames: string[],
  devotionWithOracle: number,
): string[] | null {
  const library = libraryNames.slice();
  const hand = handNames.slice();
  const spellsCast: string[] = [];
  for (let step = 0; step < MOST_FINISH_SPELLS; step++) {
    if (hand.includes(THASSAS_ORACLE) && devotionWithOracle >= library.length)
      return spellsCast;
    const spell = nextFinishSpell(hand, library.length);
    if (!spell) return null;
    hand.splice(hand.indexOf(spell), 1);
    spellsCast.push(spell);
    if (spell === THOUGHT_SCOUR) library.splice(0, SCOUR_MILLS);
    for (let draw = 0; draw < CARDS_DRAWN_BY[spell]; draw++) {
      const card = library.shift();
      if (card === undefined) return null;
      hand.push(card);
    }
  }
  return null;
}

/** Our draw step on the pile: with Scion the lowest-need card of the top two goes to the graveyard first. */
function drawForTurn(
  library: string[],
  hand: string[],
  isScionDrawActive: boolean,
): boolean {
  if (isScionDrawActive && library.length >= 2) {
    const binned = pileNeed(library[0]) <= pileNeed(library[1]) ? 0 : 1;
    library.splice(binned, 1);
  } else if (isScionDrawActive) library.splice(0, 1);
  const card = library.shift();
  if (card === undefined) return false;
  hand.push(card);
  return true;
}

function permutationsOfSubsets(items: string[], size: number): string[][] {
  if (size === 0) return [[]];
  const results: string[][] = [[]];
  items.forEach((item, index) => {
    const rest = items.filter((_other, otherIndex) => otherIndex !== index);
    for (const tail of permutationsOfSubsets(rest, size - 1))
      results.push([item, ...tail]);
  });
  return results;
}

/** Fills the FILLER places with the best of the cards left (`fillersBestFirst`), each name as often as we have it. */
function fillPile(
  arrangement: string[],
  candidateNames: string[],
  fillersBestFirst: string[],
): string[] | null {
  const left = candidateNames.slice();
  for (const name of arrangement.filter((item) => item !== FILLER))
    left.splice(left.indexOf(name), 1);
  const fillers = fillersBestFirst.filter((name) => left.includes(name));
  const pile: string[] = [];
  for (const item of arrangement) {
    if (item !== FILLER) {
      pile.push(item);
      continue;
    }
    const filler = fillers.shift();
    if (filler === undefined) return null;
    pile.push(filler);
  }
  // (the rest of the five: more fillers at the bottom)
  while (pile.length < PILE_SIZE && fillers.length)
    pile.push(fillers.shift() as string);
  return pile.length >= Math.min(PILE_SIZE, candidateNames.length)
    ? pile
    : null;
}

/** A pile that wins both now and after the next draw step is the safest, then one that wins now. */
function planRank(plan: PilePlan): number {
  return (plan.winsThisTurn ? 2 : 0) + (plan.winsNextTurn ? 1 : 0);
}

/** The best pile for this hand, or null when none wins (this turn, or after the next draw step). */
export function planDoomsdayPile(
  situation: PileSituation,
  fillersBestFirst: string[],
): PilePlan | null {
  const { handNames, candidateNames } = situation;
  const isOracleInHand = handNames.includes(THASSAS_ORACLE);
  if (!isOracleInHand && !candidateNames.includes(THASSAS_ORACLE)) return null;
  const keyNames = [
    ...(isOracleInHand ? [] : [THASSAS_ORACLE]),
    ...[THOUGHT_SCOUR, ...SAFE_DRAW_SPELLS].filter(
      (name) => candidateNames.includes(name) && !handNames.includes(name),
    ),
  ];
  const items = [...keyNames, ...new Array<string>(FILLERS_TRIED).fill(FILLER)];
  let best: PilePlan | null = null;
  let bestKeyCount = Infinity;
  for (const arrangement of permutationsOfSubsets(items, PILE_SIZE)) {
    const pile = fillPile(arrangement, candidateNames, fillersBestFirst);
    if (!pile) continue;
    const spellsThisTurn = finishWinsOnNames(
      pile,
      handNames,
      situation.devotionWithOracle,
    );
    const library = pile.slice();
    const hand = handNames.slice();
    const spellsNextTurn = drawForTurn(
      library,
      hand,
      situation.isScionDrawActive,
    )
      ? finishWinsOnNames(library, hand, situation.devotionWithOracle)
      : null;
    const spellsCast = spellsThisTurn ?? spellsNextTurn;
    if (!spellsCast) continue;
    const plan = {
      pile,
      winsThisTurn: spellsThisTurn !== null,
      winsNextTurn: spellsNextTurn !== null,
      spellsCast,
    };
    const keyCount = arrangement.filter((item) => item !== FILLER).length;
    const isBetter =
      !best ||
      planRank(plan) > planRank(best) ||
      (planRank(plan) === planRank(best) && keyCount < bestKeyCount);
    if (isBetter) {
      best = plan;
      bestKeyCount = keyCount;
    }
  }
  return best;
}

/** The cards of `names`, picked out of `cards` in order (a name twice needs two cards). */
export function cardsNamed(names: string[], cards: CardDef[]): CardDef[] {
  const left = cards.slice();
  const picked: CardDef[] = [];
  for (const name of names) {
    const index = left.findIndex((card) => card.name === name);
    if (index >= 0) picked.push(...left.splice(index, 1));
  }
  return picked;
}
