/** One step of a round: which moves can be tried now, and playing them. */
import { rulesOf } from '../../../engine/card-rules/card-rules';
import {
  abilityOfPermanent,
  canActivateAbility,
} from '../../../engine/game/activated-abilities';
import { Permanent } from '../../../engine/game/game-types';
import { canMake } from '../../../engine/game/payment-search';
import { manaSourceKindIfFedGreen } from '../../../engine/game/mana-payment';
import type { SisayGame } from '../game';
import { manaKindForAbilities, manaAmount, asLoopMove } from './position';
import {
  loopPieces,
  loopAbilitiesOf,
  isDamageAbility,
  COUNTERS,
  creatureToSacrificeForTreasure,
} from './pieces';

/** One step of a round: a permanent's ability with its picks, by card name (the pieces are legends). */
export interface LoopMove {
  source: string;
  ability: string;
  targets: string[];
  /** For a blink: what the blinked creature untaps as it enters (Derevi). */
  untapOnEnter: string | null;
}

/** Does a source of this kind make mana of any colour ('A', 'A3', Shang-Chi's 'AA')? */
const makesAnyColour = (kind: string) => /^A(\d+|A)?$/.test(kind);

/** Our three biggest mana sources: those that make two or more of any colour first (Selvala before a bigger Gaea's
 *  Cradle: Mount Doom needs {B}{R}, and the search keeps the first round it finds), then the biggest. */
export function biggestManaSources(game: SisayGame): Permanent[] {
  const sources: { permanent: Permanent; amount: number; isAny: boolean }[] =
    [];
  for (const permanent of game.battlefield) {
    const kind = manaKindForAbilities(game, permanent, true);
    if (kind !== null)
      sources.push({
        permanent,
        amount: manaAmount(kind),
        isAny: makesAnyColour(kind) && manaAmount(kind) >= 2,
      });
  }
  return sources
    .sort(
      (first, second) =>
        +second.isAny - +first.isAny || second.amount - first.amount,
    )
    .slice(0, 3)
    .map((source) => source.permanent);
}

/** The moves that can be tried now. An untap aims at a tapped piece or one of our two biggest mana sources (an
 *  untapped one is tapped for its mana first). */
export function movesNow(game: SisayGame): LoopMove[] {
  const moves: LoopMove[] = [];
  const pieces = loopPieces(game);
  const manaSources = biggestManaSources(game);
  const untapTargets = (source: Permanent) => [
    ...pieces.filter((piece) => piece !== source && piece.tapped),
    ...manaSources.filter((permanent) => permanent !== source).slice(0, 2),
  ];
  for (const source of pieces) {
    for (const ability of loopAbilitiesOf(game, source)) {
      const add = (targets: Permanent[], untapOnEnter: string | null = null) =>
        moves.push({
          source: source.card.name,
          ability,
          targets: targets.map((target) => target.card.name),
          untapOnEnter,
        });
      if (isDamageAbility(ability) || ability === COUNTERS) add([]);
      else if (ability === 'treasure') {
        const squirrel = creatureToSacrificeForTreasure(game, pieces);
        if (squirrel) add([squirrel]);
      } else if (ability === 'blink') {
        // (always a planned untap: the default choice may untap something else in another round)
        const enterUntaps = untapTargets(source);
        for (const creature of game.creatures())
          if (creature !== source && rulesOf(creature.card)?.onEnter)
            for (const untapped of enterUntaps)
              if (untapped !== creature) add([creature], untapped.card.name);
      } else if (
        ability === 'untap two legends' ||
        ability === 'untap two creatures'
      ) {
        const creatures = untapTargets(source).filter(
          (permanent) =>
            permanent.isCreature &&
            (ability === 'untap two creatures' ||
              permanent.card.types.has('legendary')),
        );
        for (let first = 0; first < creatures.length; first++) {
          add([creatures[first]]);
          for (let second = first + 1; second < creatures.length; second++)
            add([creatures[first], creatures[second]]);
        }
      } else for (const target of untapTargets(source)) add([target]);
    }
  }
  return moves;
}

/** Plays one move. False when it can't be played now. */
export function playMove(game: SisayGame, move: LoopMove): boolean {
  const source = game.findPermanent(move.source);
  const targets = move.targets.map((name) => game.findPermanent(name));
  if (!source || targets.some((target) => target === null)) return false;
  const untapped = [...(targets as Permanent[])];
  if (move.untapOnEnter) {
    const onEnter = game.findPermanent(move.untapOnEnter);
    if (!onEnter) return false;
    untapped.push(onEnter);
  }
  const ability = abilityOfPermanent(game, source, move.ability);
  if (!ability) return false;
  // an untapped mana source we untap (or sacrifice) gives its mana first
  if (!isDamageAbility(move.ability) && move.ability !== COUNTERS)
    for (const permanent of move.ability === 'blink'
      ? untapped.slice(1)
      : untapped)
      if (!permanent.tapped && manaKindForAbilities(game, permanent) !== null) {
        // (Selvala with no {G} to pay: untapping her would make nothing)
        if (!payGreenToTapForMana(game, permanent)) return false;
        tapForAbilities(game, permanent);
      }
  game.plannedUntap = move.untapOnEnter;
  try {
    const isActivated = game.activateAbility(
      source,
      move.ability,
      targets as Permanent[],
    );
    // a blinked creature must have untapped what was planned (Derevi): another enter trigger (a tutor) is no round
    const wasUntapUsed = game.plannedUntap === null;
    return isActivated && wasUntapUsed;
  } finally {
    game.plannedUntap = null;
  }
}

/** Can this source tap for mana now? Selvala's {G}: with none in the pool, another untapped source of ours taps for it
 *  first (a land before a creature). */
function payGreenToTapForMana(game: SisayGame, permanent: Permanent): boolean {
  return asLoopMove(game, () => {
    if (game.manaSourceKind(permanent) !== null) return true;
    // (Selvala only, and not while she can't tap: summoning sick, say)
    if (!rulesOf(permanent.card)?.manaAbilityCostsGreen) return false;
    if (manaSourceKindIfFedGreen(game, permanent) === null) return false;
    const greenSources = game.battlefield.filter(
      (other) =>
        other !== permanent &&
        !other.tapped &&
        !rulesOf(other.card)?.manaAbilityCostsGreen &&
        game.manaSourceKind(other) !== null &&
        canMake(game, other, 'G'),
    );
    if (greenSources.length) {
      const feeder =
        greenSources.find((source) => source.land !== null) ?? greenSources[0];
      game.tap(feeder, 'G');
      return game.pool.G > 0;
    }
    return takeLoopManaAsGreen(game);
  });
}

/** In a loop Selvala makes the colours we ask for, so a player keeps a {G} for her next activation: with none in the
 *  pool, one mana of the colour we have most of is taken as that {G} (the AI's colour choices didn't keep one). */
function takeLoopManaAsGreen(game: SisayGame): boolean {
  if (!game.loopPieceNames.length) return false;
  const pool = game.pool;
  const colour = (['W', 'U', 'B', 'R', 'C'] as const).reduce((most, other) =>
    pool[other] > pool[most] ? other : most,
  );
  if (pool[colour] < 1) return false;
  pool[colour] -= 1;
  pool.G += 1;
  return true;
}

/** Taps a source for its mana, Shang-Chi's too. */
function tapForAbilities(game: SisayGame, permanent: Permanent): void {
  asLoopMove(game, () => game.tap(permanent, 'N'));
}

/** Can this ability of ours be activated now, its mana paid (Shang-Chi's counts for a creature)? */
export function canActivateNow(
  game: SisayGame,
  permanent: Permanent | null,
  abilityName: string,
  chosen: Permanent[] = [],
): boolean {
  const ability = permanent && abilityOfPermanent(game, permanent, abilityName);
  return !!ability && canActivateAbility(game, permanent, ability, chosen);
}

export function playMoves(game: SisayGame, moves: LoopMove[]): boolean {
  return moves.every((move) => playMove(game, move));
}

/** A copy to try moves on, without a log. */
export function quietCopy(game: SisayGame): SisayGame {
  const copy = game.clone();
  copy.verbose = false;
  return copy;
}

export function describeMoves(moves: LoopMove[]): string {
  return moves
    .map((move) => {
      const targets = [...move.targets, move.untapOnEnter ?? '']
        .filter(Boolean)
        .join(', ');
      return `${move.source} ${move.ability}${targets ? ` (${targets})` : ''}`;
    })
    .join(', then ');
}
