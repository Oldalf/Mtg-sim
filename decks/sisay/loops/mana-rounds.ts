/** Playing mana rounds for real until something can be paid, and paying Sisay's searches with them. */
import { DEADPOOL } from '../../../engine/card-rules/copies';
import type { SisayGame } from '../game';
import { type LoopMove, playMoves, quietCopy, canActivateNow } from './moves';
import { positionOf } from './position';
import { withPiecesKept } from './pieces';
import { findRound } from './find-round';

/** How many mana rounds may be played to pay for one damage round or one search. */
const MOST_MANA_ROUNDS_FOR_ONE_PAYMENT = 30;

/** The damage round is looked for with mana to spare: this many mana rounds first (on a copy). */
export const MANA_ROUNDS_BEFORE_DAMAGE_SEARCH = 10;

const MOST_SISAY_SEARCHES = 10;

/** Plays mana rounds until `canPayNow` (on a copy: a damage round, a search). False if it never can. */
export function makeManaUntil(
  game: SisayGame,
  manaRound: LoopMove[],
  canPayNow: () => boolean,
): boolean {
  for (let rounds = 0; rounds <= MOST_MANA_ROUNDS_FOR_ONE_PAYMENT; rounds++) {
    if (canPayNow()) return true;
    if (!playManaRound(game, manaRound)) return false;
  }
  return false;
}

/** Plays a mana round for real: false unless it came back to the same pieces with more mana, as the copy said. A
 *  round that starts from other pieces (something untapped one in between: Derevi entering) is played once more. */
export function playManaRound(game: SisayGame, manaRound: LoopMove[]): boolean {
  for (let tries = 0; tries < 2; tries++) {
    const before = positionOf(game);
    if (!playMoves(game, manaRound)) return false;
    const after = positionOf(game);
    if (after.pieces === before.pieces) return after.mana > before.mana;
  }
  return false;
}

/** Does this round work from here (tried on a copy)? */
export function worksFromHere(game: SisayGame, moves: LoopMove[]): boolean {
  return playMoves(quietCopy(game), moves);
}

/** With endless mana: Sisay fetches the legends she can, one search at a time. */
export function searchWithSisay(game: SisayGame, manaRound: LoopMove[]): void {
  for (let searches = 0; searches < MOST_SISAY_SEARCHES; searches++) {
    const sisay = game.sisay();
    if (!sisay || !game.sisayCanSearch()) return;
    // Deadpool waits for a line that uses his text box exchange (addUntappers, the draw-out)
    const legendsLeft = game.library.filter(
      (card) =>
        card.types.has('legendary') &&
        card.name !== DEADPOOL &&
        card.manaValue < game.power(sisay),
    );
    if (!legendsLeft.length) return;
    const canPay = () => canActivateNow(game, game.sisay(), 'search');
    if (!makeManaUntil(game, manaRound, canPay)) return;
    if (!game.activateAbility(sisay, 'search')) return;
  }
}

/** The mana round addUntappers pays with: it may break (Ioreth's text box goes to Deadpool), then another is
 *  looked for. */
export interface ManaSupply {
  round: LoopMove[];
}

/** Mana rounds until `canPayNow`; when the round no longer works, the search finds a new one first. */
export function makeManaFrom(
  game: SisayGame,
  supply: ManaSupply,
  canPayNow: () => boolean,
): boolean {
  if (makeManaUntil(game, supply.round, canPayNow)) return true;
  if (worksFromHere(game, supply.round)) return false;
  const found = withPiecesKept(game, () => findRound(game, 'mana'));
  if (!found || !playMoves(game, found.setup)) return false;
  supply.round = found.repeat;
  return makeManaUntil(game, supply.round, canPayNow);
}

/** Sisay fetches this legend, with mana rounds to pay for her search. */
export function fetchWithSisay(
  game: SisayGame,
  name: string,
  supply: ManaSupply,
): boolean {
  if (!canSisayFetch(game, name)) return false;
  const canPay = () => canActivateNow(game, game.sisay(), 'search');
  if (!makeManaFrom(game, supply, canPay)) return false;
  game.legendToFetch = name;
  try {
    return (
      game.activateAbility(game.sisay()!, 'search') &&
      game.isOnBattlefield(name)
    );
  } finally {
    game.legendToFetch = null;
  }
}

/** Is this legend in our library, and can Sisay (with her search) find it now? */
export function canSisayFetch(game: SisayGame, name: string): boolean {
  const sisay = game.sisay();
  const card = game.library.find((candidate) => candidate.name === name);
  return (
    !!sisay &&
    !!card &&
    game.sisayCanSearch() &&
    card.manaValue < game.power(sisay)
  );
}
