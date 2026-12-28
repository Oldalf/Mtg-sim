/**
 * Gifts Ungiven in the search for this turn's winning line (engine/game/win-line.ts): from hand, escaped, or cast by
 * Beseech the Mirror, for a pile that wins however the opponent splits it (gifts-piles.ts).
 */
import { FAST_MANA, GIFTS_UNGIVEN } from './cards';
import type { KefkaGame } from './game';
import {
  canCastGifts,
  castGiftsFor,
  giftsPilesForAWin,
  missingHalfOfGiftsAndBreach,
  waysToSplit,
} from './gifts-piles';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';
import { BESEECH_THE_MIRROR } from '../../engine/game/bargained-beseech';
import { THASSAS_ORACLE } from '../../engine/game/oracle-combo-deck';
import {
  ORACLE_WIN_COST,
  REANIMATE_WIN_COST,
  WinLineMove,
  setManaAside,
} from '../../engine/game/win-line';

/** Underworld Breach from hand: Lion's Eye Diamond pays for the rest of the loop. */
const BREACH_COST = '{1}{R}';

/** Gifts Ungiven and what follows with Underworld Breach in hand. */
export const GIFTS_WIN_COST = '{4}{U}{R}';
/** A tutor for Gifts Ungiven and that: with less mana the search doesn't try it. */
const MANA_TO_TUTOR_FOR_GIFTS = 8;
/** Roughly what a fast mana card or ritual in hand adds. */
const MANA_FROM_A_MANA_CARD = 2;

/** Is Gifts Ungiven the card a tutor in a line should find, and may there be mana for all of it? */
export function canTutorForGifts(game: KefkaGame): boolean {
  if (missingHalfOfGiftsAndBreach(game) !== GIFTS_UNGIVEN) return false;
  const manaCardsInHand = game.hand.filter((card) =>
    FAST_MANA.includes(card.name),
  ).length;
  return (
    game.library.some((card) => card.name === GIFTS_UNGIVEN) &&
    game.openMana() + MANA_FROM_A_MANA_CARD * manaCardsInHand >=
      MANA_TO_TUTOR_FOR_GIFTS
  );
}

/** For each pile, a move for each way the opponent can split it. */
export function giftsMoves(game: KefkaGame): WinLineMove[][] {
  if (!canCastGifts(game)) return [];
  return giftsPilesForAWin(game).map((pile) =>
    waysToSplit(pile).map((keptCards) => ({
      kind: 'own move',
      card: GIFTS_UNGIVEN,
      pile,
      keptCards,
    })),
  );
}

export function playGiftsMove(game: KefkaGame, move: WinLineMove): boolean {
  const planned = { pile: move.pile!, keptCards: move.keptCards! };
  const spellPaidFor = [GIFTS_UNGIVEN, BESEECH_THE_MIRROR]
    .map((name) => game.hand.find((card) => card.name === name))
    .find((card) => card !== undefined);
  // (with Underworld Breach out the loop makes its own mana)
  if (spellPaidFor && !game.isOnBattlefield(UNDERWORLD_BREACH))
    setManaAside(game, spellPaidFor, [winCostAfter(game, planned.pile)]);
  return castGiftsFor(game, planned);
}

function winCostAfter(game: KefkaGame, pile: string[]): string {
  if (game.hasBreach()) return BREACH_COST;
  return pile.includes(THASSAS_ORACLE) ? REANIMATE_WIN_COST : ORACLE_WIN_COST;
}
