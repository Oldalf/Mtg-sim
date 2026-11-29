/**
 * Firebending N: "Whenever this creature attacks, add N {R}. This mana lasts until end of combat." The engine's
 * combat adds it before the deck's attack triggers (onAttack), so the deck can spend it on spells during combat;
 * the pool empties when the turn moves on to the second main phase. Firebending a card gives until end of turn
 * (Sozin's Comet) is the permanent's untilEndOfTurn.
 */
import { CardDef } from '../cards/cards';
import type { GameCore } from './game-core';
import { Permanent } from './game-types';

/** The N of a card's printed "Firebending N" (0 if it has none). */
export function printedFirebending(card: CardDef): number {
  const match = /\bFirebending (\d+)/i.exec(card.oracle);
  return match ? parseInt(match[1], 10) : 0;
}

/** A permanent's firebending N: printed, plus what it gained until end of turn. */
export function firebendingOf(permanent: Permanent): number {
  return (
    printedFirebending(permanent.card) +
    (permanent.untilEndOfTurn?.firebending ?? 0)
  );
}

/** The attackers' firebending: each one adds its {R}. */
export function addFirebendingMana(
  game: GameCore<unknown>,
  attackers: Permanent[],
): void {
  for (const attacker of attackers) {
    const amount = firebendingOf(attacker);
    if (amount === 0) continue;
    game.pool.R += amount;
    game.say(`  firebending ${amount}:`, attacker.card, `adds {R} x${amount}`);
  }
}
