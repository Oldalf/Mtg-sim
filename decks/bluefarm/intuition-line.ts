/**
 * Blue Farm's own moves in the search for this turn's winning line (engine/game/win-line.ts): Intuition for a pile
 * (intuition-piles.ts), from hand, escaped or cast by Beseech the Mirror, and Sevinne's Reclamation for Underworld
 * Breach.
 */
import { FAST_MANA, INTUITION, SEVINNES_RECLAMATION } from './cards';
import type { BlueFarmGame } from './game';
import {
  canBeseechForIntuition,
  castIntuitionFor,
  intuitionPiles,
} from './intuition-piles';
import { CardDef, Cost } from '../../engine/cards/cards';
import { RITUALS } from '../../engine/cards/card-facts';
import { UNDERWORLD_BREACH } from '../../engine/game/alternative-casts';
import { BESEECH_THE_MIRROR } from '../../engine/game/bargained-beseech';
import {
  DEMONIC_CONSULTATION,
  LIONS_EYE_DIAMOND,
} from '../../engine/game/oracle-combo-deck';
import {
  ORACLE_WIN_COST,
  WinLineMove,
  setManaAside,
} from '../../engine/game/win-line';

/** After Intuition: Underworld Breach cast or returned by Sevinne's Reclamation. */
const BREACH_OR_RECLAMATION_COST = '{1}{R}{W}';
const RECLAMATION_FLASHBACK_COST = '{4}{W}';
/** Intuition and what follows. */
export const INTUITION_WIN_COST = '{3}{U}{R}{W}';
/** A tutor for Intuition and that: with less mana the search doesn't try it. */
const MANA_TO_TUTOR_FOR_INTUITION = 8;
/** Roughly what a fast mana card or ritual in hand adds. */
const MANA_FROM_A_MANA_CARD = 2;

/** Both win lines miss two pieces or more, and there may be mana for a tutor, Intuition and the win. */
export function canTutorForIntuition(game: BlueFarmGame): boolean {
  const manaCardsInHand = game.hand.filter(
    (card) => FAST_MANA.includes(card.name) || RITUALS.has(card.name),
  ).length;
  return (
    !game.hasBreach() &&
    game.countOraclePiecesMissing() >= 2 &&
    game.breachLoopPiecesMissing().length >= 2 &&
    game.library.some((card) => card.name === INTUITION) &&
    game.openMana() + MANA_FROM_A_MANA_CARD * manaCardsInHand >=
      MANA_TO_TUTOR_FOR_INTUITION
  );
}

export function canCastIntuition(game: BlueFarmGame): boolean {
  const isIntuition = (card: CardDef) => card.name === INTUITION;
  return (
    game.hand.some(isIntuition) ||
    canBeseechForIntuition(game) ||
    (game.isOnBattlefield(UNDERWORLD_BREACH) &&
      game.graveyard.some(isIntuition))
  );
}

/** Underworld Breach in our graveyard, and Sevinne's Reclamation for it in hand or graveyard. */
export function canReturnBreach(game: BlueFarmGame): boolean {
  return (
    game.graveyard.some((card) => card.name === UNDERWORLD_BREACH) &&
    [...game.hand, ...game.graveyard].some(
      (card) => card.name === SEVINNES_RECLAMATION,
    )
  );
}

export function movesToReturnBreach(game: BlueFarmGame): WinLineMove[] {
  if (game.isOnBattlefield(UNDERWORLD_BREACH) || !canReturnBreach(game))
    return [];
  if (game.hand.some((card) => card.name === SEVINNES_RECLAMATION))
    return [{ kind: 'cast', card: SEVINNES_RECLAMATION }];
  return [
    { kind: 'own move', card: SEVINNES_RECLAMATION },
    // (its mana pays for the flashback)
    { kind: 'crack the Diamond', card: LIONS_EYE_DIAMOND },
  ];
}

/** For each pile, a move for each card the opponent may give us. */
export function intuitionMoves(game: BlueFarmGame): WinLineMove[][] {
  if (!canCastIntuition(game)) return [];
  return intuitionPiles(game).map((pile) =>
    pile.map((target) => ({
      kind: 'own move',
      card: INTUITION,
      target,
      pile,
    })),
  );
}

export function playIntuitionLineMove(
  game: BlueFarmGame,
  move: WinLineMove,
): boolean {
  if (move.card === SEVINNES_RECLAMATION) return flashBackReclamation(game);
  if (!game.hasBreach()) {
    const spellPaidFor = [INTUITION, BESEECH_THE_MIRROR]
      .map((name) => game.hand.find((card) => card.name === name))
      .find((card) => card !== undefined);
    // (Gamble may have discarded it at random)
    if (!spellPaidFor) return false;
    const isPileForAnExiler =
      !!game.oracleInHand() && move.pile!.includes(DEMONIC_CONSULTATION);
    setManaAside(game, spellPaidFor, [
      isPileForAnExiler ? ORACLE_WIN_COST : BREACH_OR_RECLAMATION_COST,
    ]);
  }
  return castIntuitionFor(game, { pile: move.pile!, gift: move.target! });
}

function flashBackReclamation(game: BlueFarmGame): boolean {
  const reclamation = game.graveyard.find(
    (card) => card.name === SEVINNES_RECLAMATION,
  );
  return (
    !!reclamation &&
    game.castInstantOrSorcery(
      reclamation,
      true,
      Cost.parse(RECLAMATION_FLASHBACK_COST),
    )
  );
}
