/**
 * The turbo win with Necropotence or Necrodominance (the primer: with two or more mana left, pay most of the life): the
 * draw engine with mana left for Borne Upon a Wind, a draw of 20 to 30 cards at our end step, and the win right there,
 * before the cleanup discard, with everything at flash speed. Not modelled: Valley Floodcaller in Borne's place.
 */
import { NECRODOMINANCE, NECROPOTENCE, RAIN_OF_FILTH } from './cards';
import type { BlueFarmGame } from './game';
import * as C from '../../engine/cards/cards';
import { CardDef } from '../../engine/cards/cards';
import {
  BORNE_UPON_A_WIND,
  usesOurEndStep,
} from '../../engine/game/instant-speed';
import { castForMana, findWinLine } from '../../engine/game/win-line';

/** Mana at instant speed: castable before Borne Upon a Wind resolves. Those that sacrifice a creature
 *  or all our lands last. */
const INSTANT_MANA = [
  'Simian Spirit Guide',
  'Dark Ritual',
  'Cabal Ritual',
  'Culling the Weak',
  RAIN_OF_FILTH,
];
/** Below this life the big draw is behind us. */
const LIFE_FOR_A_BIG_DRAW = 22;
/** The life kept by a big draw, and without the mana for a win after it (the primer: tapped out, pay about 10). */
const LIFE_KEPT_BY_A_BIG_DRAW = 8;
const LIFE_KEPT_WHEN_TAPPED_OUT = 28;
/** Our hand is filled up each turn while we keep this much. */
const LIFE_KEPT_BY_A_REFILL = 5;
const FULL_HAND = 7;

/** Is a draw engine out with the life for a big draw this turn, and Borne Upon a Wind payable if we find it? */
export function isBigDrawComing(game: BlueFarmGame): boolean {
  return (
    usesOurEndStep(game) &&
    [NECROPOTENCE, NECRODOMINANCE].some((name) => game.isOnBattlefield(name)) &&
    game.myLife >= LIFE_FOR_A_BIG_DRAW &&
    canPayForBorne(game)
  );
}

/** The life Necropotence or Necrodominance takes at our end step, a card each. `fullHand`: five under Necrodominance. */
export function lifeToPayForDrawEngine(
  game: BlueFarmGame,
  fullHand = FULL_HAND,
): number {
  const lifeKept = isBigDrawComing(game)
    ? LIFE_KEPT_BY_A_BIG_DRAW
    : LIFE_KEPT_WHEN_TAPPED_OUT;
  const lifeToFillTheHand = Math.min(
    fullHand - game.hand.length,
    game.myLife - LIFE_KEPT_BY_A_REFILL,
  );
  const life = Math.max(lifeToFillTheHand, game.myLife - lifeKept, 0);
  return Math.min(life, game.library.length);
}

export function canPayForBorne(game: BlueFarmGame): boolean {
  return game.canPay(C.get(BORNE_UPON_A_WIND).cost, true);
}

/** The fewest instant mana cards to cast before Borne Upon a Wind so that a line wins after it; null when none does. */
export function manaBeforeBorneThatWins(game: BlueFarmGame): string[] | null {
  if (!game.hand.some((card) => card.name === BORNE_UPON_A_WIND)) return null;
  const inHand = INSTANT_MANA.filter((name) =>
    game.hand.some((card) => card.name === name),
  );
  for (const manaCards of subsetsSmallestFirst(inHand)) {
    const copy = game.copyForSearch();
    copy.rng.shuffle(copy.library); // (Borne draws a card we don't know)
    if (castBorneWith(copy, manaCards) && findWinLine(copy)) return manaCards;
  }
  return null;
}

export function castBorneWith(
  game: BlueFarmGame,
  manaCards: string[],
): boolean {
  const inHand = (name: string): CardDef | undefined =>
    game.hand.find((card) => card.name === name);
  for (const name of manaCards) {
    const card = inHand(name);
    if (!card || !castForMana(game, card)) return false;
  }
  const borne = inHand(BORNE_UPON_A_WIND);
  return (
    !!borne &&
    game.canPay(game.effectiveCost(borne), true) &&
    game.castInstantOrSorcery(borne)
  );
}

export function subsetsSmallestFirst(names: string[]): string[][] {
  const subsets = names.reduce<string[][]>(
    (found, name) => [...found, ...found.map((subset) => [...subset, name])],
    [[]],
  );
  return subsets.sort((first, second) => first.length - second.length);
}
