/** The search for a round that repeats, on copies of the game. */
import { Permanent } from '../../../engine/game/game-types';
import type { SisayGame } from '../game';
import {
  type LoopMove,
  biggestManaSources,
  quietCopy,
  playMoves,
  movesNow,
  playMove,
} from './moves';
import {
  loopPositionKey,
  piecesState,
  positionOf,
  type Position,
} from './position';
import {
  loopPieces,
  loopAbilitiesOf,
  COUNTERS,
  isDamageAbility,
  withPiecesKept,
} from './pieces';

/** What a round is for: more mana, the opponents lower, or more +1/+1 counters (Katilda). */
type Goal = 'mana' | 'damage' | 'counters';

/** A round found on a copy: the moves to play once, then the moves that repeat. */
export interface Round {
  setup: LoopMove[];
  repeat: LoopMove[];
}

const MOST_MOVES_IN_A_ROUND = 4;

/** A damage round may need a setup first and more moves (Mount Doom as a creature: Ioreth and Marvin take turns
 *  untapping it and each other): searched with this many moves when the short search finds none. */
const MOST_MOVES_IN_A_LONG_DAMAGE_ROUND = 6;

const MOST_POSITIONS_TRIED = 3000;

/** A round from this position, by a search on copies: for 'mana', one that comes back to the same pieces with more
 *  mana (after a setup); for 'damage', one that comes back to the start with the opponents lower. A position is
 *  searched once (SisayGame.roundsFound). */
export function findRound(game: SisayGame, goal: Goal): Round | null {
  if (goal !== 'mana' && !hasProgressAbility(game, goal)) return null;
  // (the damage round is looked for with mana to spare: which sources are tapped does not matter, only the pieces)
  const key =
    goal === 'mana'
      ? `mana|${loopPositionKey(game)}`
      : `${goal}|${game.turn}:${game.battlefield.map((permanent) => permanent.card.name).join('|')}:${piecesState(game)}`;
  if (game.roundsFound.has(key)) return game.roundsFound.get(key)!;
  const round =
    searchRound(game, goal, MOST_MOVES_IN_A_ROUND) ??
    (goal !== 'mana'
      ? (rotationRound(game, goal) ??
        creatureUntapRotationRound(game, goal) ??
        searchRound(game, goal, MOST_MOVES_IN_A_LONG_DAMAGE_ROUND))
      : null);
  game.roundsFound.set(key, round);
  return round;
}

/** Three legends with both of Ioreth's untaps (the Cauldron's, Marvin's, Deadpool's): a round built, not searched
 *  (too wide with many untappers). One of them, C, starts tapped (the setup: it untaps a land). Each round: the
 *  damage, A untaps its source, B untaps A and C, C untaps B. Checked on a copy: two rounds come back to the same
 *  pieces with the opponents lower. */
function rotationRound(game: SisayGame, goal: Goal): Round | null {
  const pieces = loopPieces(game);
  const damageSource = pieces.find((piece) =>
    loopAbilitiesOf(game, piece).some((name) => isProgressAbility(name, goal)),
  );
  const land = game.battlefield.find(
    (permanent) => permanent.land !== null && !pieces.includes(permanent),
  );
  if (!damageSource || !land) return null;
  const rotating = pieces.filter((piece) => {
    const abilities = loopAbilitiesOf(game, piece);
    return (
      piece !== damageSource &&
      piece.isCreature &&
      piece.card.types.has('legendary') &&
      abilities.includes('untap one') &&
      abilities.includes('untap two legends')
    );
  });
  if (rotating.length < 3) return null;
  const [first, second, third] = rotating.map((piece) => piece.card.name);
  const damage = loopAbilitiesOf(game, damageSource).find((name) =>
    isProgressAbility(name, goal),
  )!;
  const move = (source: string, ability: string, targets: string[]) => ({
    source,
    ability,
    targets,
    untapOnEnter: null,
  });
  const round: Round = {
    setup: [move(third, 'untap one', [land.card.name])],
    repeat: [
      move(damageSource.card.name, damage, []),
      move(first, 'untap one', [damageSource.card.name]),
      move(second, 'untap two legends', [first, third]),
      move(third, 'untap two legends', [second]),
    ],
  };
  return isRoundChecked(game, round, goal) ? round : null;
}

/** Ioreth, Marvin and Fleet Captain Christopher Pike: a round built, not searched (Marvin copies every untap, too
 *  wide). C (Pike, whose untap reaches any creature) starts tapped (the setup: it untaps an untapper left tapped, or
 *  our biggest mana source).
 *  Each round: the damage, A untaps its source, B untaps C and A, C untaps B and the mana source. */
function creatureUntapRotationRound(game: SisayGame, goal: Goal): Round | null {
  const pieces = loopPieces(game);
  const damageSource = pieces.find((piece) =>
    loopAbilitiesOf(game, piece).some((name) => isProgressAbility(name, goal)),
  );
  // Pike untaps two: besides an untapper, our biggest mana creature, or any creature when the mana comes from
  // elsewhere (the Squirrel Treasures, Pontus's game 3)
  const isSpare = (permanent: Permanent) =>
    permanent.isCreature && !pieces.includes(permanent);
  const manaSource =
    biggestManaSources(game).find(isSpare) ??
    game.battlefield.find(
      (permanent) => isSpare(permanent) && !permanent.token,
    );
  if (!damageSource || !manaSource) return null;
  const damage = loopAbilitiesOf(game, damageSource).find((name) =>
    isProgressAbility(name, goal),
  )!;
  const untappers = pieces.filter(
    (piece) => piece !== damageSource && piece.isCreature,
  );
  const has = (piece: Permanent, ability: string) =>
    loopAbilitiesOf(game, piece).includes(ability);
  const move = (source: Permanent, ability: string, targets: Permanent[]) => ({
    source: source.card.name,
    ability,
    targets: targets.map((target) => target.card.name),
    untapOnEnter: null,
  });
  for (const third of untappers.filter((piece) =>
    has(piece, 'untap two creatures'),
  ))
    for (const first of untappers.filter(
      (piece) => piece !== third && has(piece, 'untap one'),
    ))
      for (const second of untappers.filter(
        (piece) => piece !== third && piece !== first,
      )) {
        const secondUntap = has(second, 'untap two creatures')
          ? 'untap two creatures'
          : 'untap two legends';
        if (!has(second, secondUntap)) continue;
        // the setup also untaps an untapper the mana rounds left tapped; a damage source tapped for mana (Mount
        // Doom) is untapped by A, whom C then untaps
        const setupTargets = [
          ...(damageSource.tapped ? [first] : []),
          ...untappers.filter(
            (piece) => piece !== third && piece !== first && piece.tapped,
          ),
          ...(!damageSource.tapped && first.tapped ? [first] : []),
          manaSource,
        ].slice(0, 2);
        const round: Round = {
          setup: [
            ...(damageSource.tapped
              ? [move(first, 'untap one', [damageSource])]
              : []),
            move(third, 'untap two creatures', setupTargets),
          ],
          repeat: [
            move(damageSource, damage, []),
            move(first, 'untap one', [damageSource]),
            move(second, secondUntap, [third, first]),
            move(third, 'untap two creatures', [second, manaSource]),
          ],
        };
        if (isRoundChecked(game, round, goal)) return round;
      }
  return null;
}

/** Checked on a copy: after the setup, two rounds come back to the same pieces with the goal advanced. */
function isRoundChecked(game: SisayGame, round: Round, goal: Goal): boolean {
  const copy = quietCopy(game);
  if (!playMoves(copy, round.setup)) return false;
  const start = positionOf(copy);
  for (let rounds = 0; rounds < 2; rounds++) {
    const before = positionOf(copy);
    if (!playMoves(copy, round.repeat)) return false;
    const after = positionOf(copy);
    if (after.pieces !== start.pieces || !isProgress(before, after, goal))
      return false;
  }
  return true;
}

/** Is this the ability a round of this goal repeats (Mount Doom's damage, Deathrite's drain, Katilda's counters)? */
const isProgressAbility = (abilityName: string, goal: Goal) =>
  goal === 'counters' ? abilityName === COUNTERS : isDamageAbility(abilityName);

/** Did a damage or counters round get somewhere: the opponents lower, more counters? */
const isProgress = (before: Position, after: Position, goal: Goal) =>
  goal === 'counters'
    ? after.counters > before.counters
    : after.life < before.life;

/** Does a permanent of ours have the ability a round of this goal repeats? */
function hasProgressAbility(game: SisayGame, goal: Goal): boolean {
  return game.battlefield.some((permanent) =>
    loopAbilitiesOf(game, permanent).some((name) =>
      isProgressAbility(name, goal),
    ),
  );
}

function searchRound(
  game: SisayGame,
  goal: Goal,
  mostMoves: number,
): Round | null {
  let positionsTried = 0;
  const path: LoopMove[] = [];
  const positions: Position[] = [positionOf(game)];
  const search = (position: SisayGame): Round | null => {
    if (path.length >= mostMoves) return null;
    for (const move of movesNow(position)) {
      if (++positionsTried > MOST_POSITIONS_TRIED) return null;
      const next = quietCopy(position);
      if (!playMove(next, move)) continue;
      path.push(move);
      const reached = positionOf(next);
      const round = roundEndingHere(reached, goal);
      if (round) return round;
      positions.push(reached);
      const found = search(next);
      positions.pop();
      path.pop();
      if (found) return found;
    }
    return null;
  };
  const roundEndingHere = (reached: Position, goal: Goal): Round | null => {
    // a round may start after a setup (the moves before it); a short damage round comes back to the start
    const lastStart =
      goal === 'mana' || mostMoves > MOST_MOVES_IN_A_ROUND
        ? positions.length - 1
        : 0;
    for (let start = 0; start <= lastStart; start++) {
      const before = positions[start];
      if (before.pieces !== reached.pieces) continue;
      const isRound =
        goal === 'mana'
          ? reached.mana > before.mana &&
            reached.life <= before.life &&
            reached.ourLife >= before.ourLife
          : isProgress(before, reached, goal);
      if (isRound)
        return { setup: path.slice(0, start), repeat: path.slice(start) };
    }
    return null;
  };
  return withPiecesKept(game, () => search(game));
}
