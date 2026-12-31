/** What a round is measured by: the pieces tapped or not, the mana we could have, the life and the counters. */
import { Permanent } from '../../../engine/game/game-types';
import { manaSourceKindIfFedGreen } from '../../../engine/game/mana-payment';
import type { SisayGame } from '../game';
import { loopPieces } from './pieces';

/** How much mana a source makes in one tap ('A3' three, '+WG' two, 'C2' and Shang-Chi's 'AA' two, others one). */
export function manaAmount(kind: string): number {
  if (kind === 'AA') return 2;
  const counted = /^[AC](\d+)$/.exec(kind);
  if (counted) return Number(counted[1]);
  if (kind.startsWith('+')) return kind.length - 1;
  return 1;
}

/** What a source makes for a creature's ability (Shang-Chi's mana counts), or null. Selvala counts as if her {G} were
 *  paid: payGreenToTapForMana finds it when she taps. */
export function manaKindForAbilities(
  game: SisayGame,
  permanent: Permanent,
  ignoreSick = false,
): string | null {
  return asLoopMove(game, () =>
    manaSourceKindIfFedGreen(game, permanent, ignoreSick),
  );
}

/** Runs `play` as a loop move's own use of mana: Shang-Chi's mana counts (for creatures' abilities), and Selvala
 *  taps (in a loop she taps only for the moves, never for a payment: SisayGame.manaSourceKind). */
export function asLoopMove<T>(game: SisayGame, play: () => T): T {
  const wasPaying = game.isPayingForCreatureAbility;
  const wasLoopMove = game.isTappingForLoopMove;
  game.isPayingForCreatureAbility = true;
  game.isTappingForLoopMove = true;
  try {
    return play();
  } finally {
    game.isPayingForCreatureAbility = wasPaying;
    game.isTappingForLoopMove = wasLoopMove;
  }
}

/** The mana we could have now: the pool, and what our untapped sources (not the pieces) make. */
function manaAvailable(game: SisayGame): number {
  let mana = Object.values(game.pool).reduce((total, amount) => total + amount);
  for (const permanent of game.battlefield) {
    if (permanent.tapped) continue;
    const kind = manaKindForAbilities(game, permanent);
    if (kind !== null) mana += manaAmount(kind);
  }
  return mana;
}

/** The pieces, tapped or not: a round must bring them back as they were. */
export function piecesState(game: SisayGame): string {
  return loopPieces(game)
    .map((piece) => `${piece.card.name}:${piece.tapped ? 'T' : 'U'}`)
    .sort()
    .join('|');
}

/** What a search for the loops depends on: the turn, our permanents (tapped, summoning sick) and the mana in the
 *  pool. */
export function loopPositionKey(game: SisayGame): string {
  return (
    `${game.turn}:` +
    game.battlefield
      .map(
        (permanent) =>
          `${permanent.card.name}:${+permanent.tapped}${+permanent.sick}`,
      )
      .join('|') +
    JSON.stringify(game.pool)
  );
}

export const totalLife = (game: SisayGame) =>
  game.life.reduce((total, life) => total + Math.max(0, life), 0);

export interface Position {
  pieces: string;
  mana: number;
  /** The opponents' life. */
  life: number;
  ourLife: number;
  /** The +1/+1 counters on our creatures (Katilda's round). */
  counters: number;
}

export const positionOf = (game: SisayGame): Position => ({
  pieces: piecesState(game),
  mana: manaAvailable(game),
  life: totalLife(game),
  ourLife: game.myLife,
  counters: game
    .creatures()
    .reduce((total, creature) => total + Math.max(0, creature.counters), 0),
});
