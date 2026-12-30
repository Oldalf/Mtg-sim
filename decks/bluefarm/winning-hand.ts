/**
 * The hand to keep after a big draw (Necropotence, Necrodominance): the cards that win next turn, found by trying
 * hands on copies of the game (engine/game/win-line.ts). A win line's pieces or tutors for them, a land, all the fast
 * mana that fits; then counterspells take the place of the mana the win can do without.
 */
import {
  COUNTERSPELLS,
  FAST_MANA,
  INTUITION,
  JESKAS_WILL,
  TUTORS_TO_HAND,
} from './cards';
import type { BlueFarmGame } from './game';
import * as C from '../../engine/cards/cards';
import { CardDef } from '../../engine/cards/cards';
import {
  BREACH_LOOP_PIECES,
  LIBRARY_EXILERS,
  THASSAS_ORACLE,
} from '../../engine/game/oracle-combo-deck';
import { findWinLine } from '../../engine/game/win-line';

/** Hands tried before we give up: each is a search. */
const MOST_HANDS_TRIED = 80;
const MOST_LANDS_TRIED = 3;
/** They cost another card as they enter (a land, a coloured card): taken last. */
const MOXES_THAT_COST_A_CARD = ['Mox Diamond', 'Chrome Mox'];
const RITUALS_AND_GUIDE = [
  'Dark Ritual',
  'Cabal Ritual',
  'Rite of Flame',
  'Simian Spirit Guide',
];
const ROCKS = FAST_MANA.filter(
  (name) =>
    !MOXES_THAT_COST_A_CARD.includes(name) && !RITUALS_AND_GUIDE.includes(name),
);
/** The orders the mana cards are taken in: rocks stay on the battlefield, rituals make coloured mana. */
const MANA_CARD_ORDERS = [
  [...ROCKS, ...RITUALS_AND_GUIDE, JESKAS_WILL, ...MOXES_THAT_COST_A_CARD],
  [...RITUALS_AND_GUIDE, ...ROCKS, JESKAS_WILL, ...MOXES_THAT_COST_A_CARD],
];

/** The hand of `size` cards that wins next turn, or null when none is found. */
export function handThatWinsNextTurn(
  game: BlueFarmGame,
  size: number,
): CardDef[] | null {
  let handsTried = 0;
  const wins = (hand: CardDef[]) =>
    handsTried++ < MOST_HANDS_TRIED && winsNextTurnWith(game, hand);
  for (const core of winLineCores(game))
    for (const land of landsWorthTrying(game)) {
      const base = land ? [...core, land] : core;
      if (base.length > size) continue;
      for (const manaCardNames of MANA_CARD_ORDERS) {
        const manaCards = cardsInHandNamed(game, manaCardNames);
        const hand = [...base, ...manaCards].slice(0, size);
        if (wins(hand)) return withCounterspells(game, base, hand, size, wins);
        if (handsTried >= MOST_HANDS_TRIED) return null;
      }
    }
  return null;
}

/** Counterspells for the empty places, then for the last mana cards while the hand still wins. */
function withCounterspells(
  game: BlueFarmGame,
  base: CardDef[],
  winningHand: CardDef[],
  size: number,
  wins: (hand: CardDef[]) => boolean,
): CardDef[] {
  let hand = winningHand;
  let manaCount = hand.length - base.length;
  for (const counterspell of cardsInHandNamed(game, COUNTERSPELLS)) {
    if (hand.length < size) {
      hand = [...hand, counterspell];
      continue;
    }
    if (manaCount === 0) break;
    const lastManaCard = base.length + manaCount - 1;
    const protectedHand = hand.map((card, i) =>
      i === lastManaCard ? counterspell : card,
    );
    if (!wins(protectedHand)) break;
    hand = protectedHand;
    manaCount--;
  }
  return hand;
}

/** The cards at the heart of a hand that can win: pieces, and a tutor for each one missing. */
function winLineCores(game: BlueFarmGame): CardDef[][] {
  const tutors = cardsInHandNamed(game, TUTORS_TO_HAND);
  const oracle = cardsInHandNamed(game, [THASSAS_ORACLE]);
  const exiler = cardsInHandNamed(game, LIBRARY_EXILERS).slice(0, 1);
  const intuition = cardsInHandNamed(game, [INTUITION]);
  const cores: CardDef[][] = [];
  if (oracle.length && exiler.length) cores.push([...oracle, ...exiler]);
  if (!game.isGraveyardReplacedByExile())
    cores.push(...breachCores(game, tutors));
  for (const piece of [...oracle, ...exiler])
    for (const tutor of tutors) cores.push([piece, tutor]);
  if (intuition.length) cores.push(intuition);
  for (const [i, first] of tutors.entries())
    for (const second of tutors.slice(i + 1)) cores.push([first, second]);
  return cores;
}

function breachCores(game: BlueFarmGame, tutors: CardDef[]): CardDef[][] {
  const pieces = cardsInHandNamed(game, BREACH_LOOP_PIECES);
  const missingCount = game.breachLoopPiecesMissing().length;
  if (missingCount === 0) return [pieces];
  return missingCount === 1 ? tutors.map((tutor) => [...pieces, tutor]) : [];
}

/** One of each: lands that make blue first (Thassa's Oracle is {U}{U}); no land at all when we hold none. */
function landsWorthTrying(game: BlueFarmGame): (CardDef | null)[] {
  const colourCount = (card: CardDef) =>
    ['U', 'B', 'R', 'W'].filter((colour) => C.landMakes(card, colour)).length +
    (C.landMakes(card, 'U') ? 4 : 0);
  const lands = game.hand
    .filter((card) => card.land !== null)
    .sort((first, second) => colourCount(second) - colourCount(first));
  return lands.length ? lands.slice(0, MOST_LANDS_TRIED) : [null];
}

/** One of each name, in the order of the names. */
function cardsInHandNamed(
  game: BlueFarmGame,
  names: readonly string[],
): CardDef[] {
  return names.flatMap(
    (name) => game.hand.find((card) => card.name === name) ?? [],
  );
}

function winsNextTurnWith(game: BlueFarmGame, hand: CardDef[]): boolean {
  const copy = game.copyForSearch();
  copy.hand = [...hand];
  const nextTurn = copy.copyAtNextTurn();
  nextTurn.playLand();
  return findWinLine(nextTurn) !== null;
}
