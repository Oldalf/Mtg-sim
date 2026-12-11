/**
 * Sisay's endless loops: endless mana, then endless untaps of Mount Doom. The check asks what the board can do, not
 * which named combo is out. It tries short rounds of the loop pieces' abilities (an untap, Emiel's blink, Mount Doom's
 * damage: their rules are the engine's, engine/card-rules/untappers.ts) on copies of the game:
 *
 * - a mana round comes back to the same pieces tapped and untapped with more mana than before (Derevi blinked by
 *   Emiel untapping a big Selvala; Ioreth and Marvin untapping each other and a legend that makes mana);
 * - a damage round comes back to the same pieces with the opponents lower.
 *
 * Then it plays them for real: mana rounds until a damage round can be paid, then the damage round, three times. If
 * each real round did what the copy said, the rest is shortcut: the opponents lose the life they have left to Mount
 * Doom. With endless mana and no damage round yet, Sisay fetches legends first (her search costs WUBRG).
 *
 * With endless mana and still no damage round, the Deadpool draw-out (Pontus, 2026-12-06), only under a Silence
 * effect: Emiel blinks Deadpool, who exchanges text boxes with Sisay as he enters; Sisay sacrifices herself with his
 * text ({3}: each opponent draws a card) and goes to the command zone; we cast her again. Three rounds for real, then
 * the opponents draw their libraries out. Goldfish games only for now (a pod's table would deal every card).
 *
 * A piece's mana is never spent on a cost while a round is played (SisayGame.loopPieceNames): an untapper tapped for
 * mana would break the round. Shang-Chi's mana (only for creatures' abilities) counts in a round: Ioreth and Marvin
 * untapping him and each other make endless mana for Sisay's search, Emiel's blink and Selvala. What he taps for
 * before an untap goes into the pool and may pay anything (an overstatement: Sisay fetches Selvala first).
 */
import { rulesOf, rulesOfPermanent } from '../../engine/card-rules/card-rules';
import { DEADPOOL } from '../../engine/card-rules/copies';
import { MOUNT_DOOM } from '../../engine/card-rules/untappers';
import { ORCISH_BOWMASTERS } from '../../engine/card-rules/permanents';
import { CardDef, Cost } from '../../engine/cards/cards';
import {
  abilityOfPermanent,
  activatedAbilitiesOf,
  canActivateAbility,
} from '../../engine/game/activated-abilities';
import { Permanent } from '../../engine/game/game-types';
import { canMake } from '../../engine/game/payment-search';
import { manaSourceKindIfFedGreen } from '../../engine/game/mana-payment';
import {
  CHATTERFANG,
  DEATHRITE,
  LILIANA,
  RANGER_CAPTAIN,
  SILENCE_PERMANENTS,
  SILENCE_SPELLS,
  SISAY,
  WARREN_SOULTRADER,
} from './cards';
import { EMIEL, IORETH, KINNAN, SELVALA, SHANG_CHI } from './fetch-order';
import { firstMin } from '../../engine/util/lists';
import type { SisayGame } from './game';

/** One step of a round: a permanent's ability with its picks, by card name (the pieces are legends). */
export interface LoopMove {
  source: string;
  ability: string;
  targets: string[];
  /** For a blink: what the blinked creature untaps as it enters (Derevi). */
  untapOnEnter: string | null;
}

/** A round found on a copy: the moves to play once, then the moves that repeat. */
/** What a round is for: more mana, the opponents lower, or more +1/+1 counters (Katilda). */
type Goal = 'mana' | 'damage' | 'counters';

export interface Round {
  setup: LoopMove[];
  repeat: LoopMove[];
}

/** The abilities a round is made of (by the engine's names): untaps, Emiel's blink, Warren Soultrader's Treasure
 *  (a Squirrel sacrificed: Chatterfang makes another), and the damage of Mount Doom and Deathrite Shaman's drain. */
const isLoopAbility = (abilityName: string) =>
  abilityName.startsWith('untap') ||
  abilityName === 'blink' ||
  abilityName === 'treasure' ||
  isDamageAbility(abilityName);

/** Katilda's {4}{G}{W},{T}: a +1/+1 counter on each of our creatures (a loop ability only while game.isLookingForCounters). */
const COUNTERS = 'counters';

const isDamageAbility = (abilityName: string) =>
  abilityName === 'damage' || abilityName === 'drain';

const MOST_MOVES_IN_A_ROUND = 4;
/** The most untappers the search tries (more make it too wide to find a round). */
const MOST_UNTAPPERS_SEARCHED = 4;
/** A damage round may need a setup first and more moves (Mount Doom as a creature: Ioreth and Marvin take turns
 *  untapping it and each other): searched with this many moves when the short search finds none. */
const MOST_MOVES_IN_A_LONG_DAMAGE_ROUND = 6;
const MOST_POSITIONS_TRIED = 3000;
/** How many mana rounds may be played to pay for one damage round or one search. */
const MOST_MANA_ROUNDS_FOR_ONE_PAYMENT = 30;
const DAMAGE_ROUNDS_PLAYED_FOR_REAL = 3;
/** Deathrite's drain: 2 a round from each opponent, so 20 rounds beat 40 life. */
const MOST_DRAIN_ROUNDS = 25;
/** The damage round is looked for with mana to spare: this many mana rounds first (on a copy). */
const MANA_ROUNDS_BEFORE_DAMAGE_SEARCH = 10;
const MOST_SISAY_SEARCHES = 10;

// ================================================================ the pieces
/** The loop abilities a permanent has now: its own (after a text box exchange: Deadpool's), those Agatha's Soul
 *  Cauldron gives it, and for Marvin those of our other creatures. */
export function loopAbilitiesOf(
  game: SisayGame,
  permanent: Permanent,
): string[] {
  const names = new Set<string>();
  for (const ability of activatedAbilitiesOf(game, permanent))
    if (
      ability.loyalty === undefined &&
      (isLoopAbility(ability.name) ||
        (game.isLookingForCounters && ability.name === COUNTERS))
    )
      names.add(ability.name);
  return [...names];
}

/** Our permanents with a loop ability (Ioreth, Marvin, Emiel, Formidable Speaker, Warren Soultrader, Deathrite,
 *  Mount Doom). */
function loopPieces(game: SisayGame): Permanent[] {
  const pieces = game.battlefield.filter(
    (permanent) =>
      !permanent.token && loopAbilitiesOf(game, permanent).length > 0,
  );
  const isUntapper = (permanent: Permanent) =>
    loopAbilitiesOf(game, permanent).some((name) => name.startsWith('untap'));
  const untappers = pieces.filter(isUntapper);
  if (untappers.length <= MOST_UNTAPPERS_SEARCHED) return pieces;
  // many untappers (Katilda's counters with Ioreth in the Cauldron): the search tries a few, those with untaps of
  // their own first (Deadpool with Ioreth's text box), then legends (Ioreth's second untap reaches them); never by
  // tapped state (the pieces must stay the same through a round)
  const rank = (permanent: Permanent) =>
    (rulesOfPermanent(permanent)?.activatedAbilities?.some((ability) =>
      ability.name.startsWith('untap'),
    )
      ? 2
      : 0) + (permanent.card.types.has('legendary') ? 1 : 0);
  const kept = new Set(
    untappers
      .map((permanent, index) => ({ permanent, index }))
      .sort(
        (first, second) =>
          rank(second.permanent) - rank(first.permanent) ||
          first.index - second.index,
      )
      .slice(0, MOST_UNTAPPERS_SEARCHED)
      .map((entry) => entry.permanent),
  );
  return pieces.filter((piece) => !isUntapper(piece) || kept.has(piece));
}

/** Could a round repeat at all: two untappers (they untap each other), a blink and a creature with an enter
 *  trigger (Emiel and Derevi), or the Squirrel Treasures (Soultrader, Chatterfang and Liliana); and Mount Doom,
 *  Deathrite or Sisay to use the mana? A cheap check before the search. */
export function mayHaveLoop(game: SisayGame): boolean {
  if (
    !game.isOnBattlefield(MOUNT_DOOM) &&
    !game.isOnBattlefield(DEATHRITE) &&
    !game.isOnBattlefield(ORCISH_BOWMASTERS) &&
    !game.sisay()
  )
    return false;
  if (hasSquirrelTreasures(game) || canTreasuresPayForLiliana(game))
    return true;
  let untappers = 0;
  let hasBlink = false;
  for (const permanent of game.battlefield) {
    const abilities = loopAbilitiesOf(game, permanent);
    if (abilities.some((abilityName) => abilityName.startsWith('untap')))
      untappers++;
    if (abilities.includes('blink')) hasBlink = true;
  }
  const hasCreatureWithEnterTrigger = () =>
    game.creatures().some((creature) => !!rulesOf(creature.card)?.onEnter);
  return untappers >= 2 || (hasBlink && hasCreatureWithEnterTrigger());
}

/** Soultrader, Chatterfang and Liliana: each Squirrel sacrificed makes a Treasure and a Squirrel, and the life paid
 *  comes back (Pontus, 2026-12-07). */
function hasSquirrelTreasures(game: SisayGame): boolean {
  return (
    game.isOnBattlefield(WARREN_SOULTRADER) &&
    game.isOnBattlefield(CHATTERFANG) &&
    game.isOnBattlefield(LILIANA)
  );
}

/** Creatures Soultrader never sacrifices: they make the mana or the combo go (Pontus, 2026-12-07). */
const KEPT_FROM_SACRIFICE = new Set([
  SISAY,
  CHATTERFANG,
  LILIANA,
  WARREN_SOULTRADER,
  SHANG_CHI,
  KINNAN,
  SELVALA,
  'Katilda, Dawnhart Prime',
  DEADPOOL,
]);

/** The creature Soultrader sacrifices: a token that is no piece (a Squirrel); without one, to start the Squirrels,
 *  the creature we want least that no line needs (Gran-Gran in Pontus's game 2). Never a piece. */
function creatureToSacrificeForTreasure(
  game: SisayGame,
  pieces: Permanent[],
): Permanent | null {
  const others = game
    .creatures()
    .filter((creature) => !pieces.includes(creature));
  const token = others.find((creature) => creature.token);
  if (token) return token;
  // a creature that is no token only to start the Squirrels
  if (!game.isOnBattlefield(CHATTERFANG)) return null;
  const spare = others.filter(
    (creature) =>
      !KEPT_FROM_SACRIFICE.has(creature.card.name) && !creature.isEarthbent,
  );
  return spare.length
    ? firstMin(spare, (creature) => game.battlefieldValue(creature.card))
    : null;
}

// ================================================================ a position
/** How much mana a source makes in one tap ('A3' three, '+WG' two, 'C2' and Shang-Chi's 'AA' two, others one). */
function manaAmount(kind: string): number {
  if (kind === 'AA') return 2;
  const counted = /^[AC](\d+)$/.exec(kind);
  if (counted) return Number(counted[1]);
  if (kind.startsWith('+')) return kind.length - 1;
  return 1;
}

/** What a source makes for a creature's ability (Shang-Chi's mana counts), or null. Selvala counts as if her {G} were
 *  paid: payGreenToTapForMana finds it when she taps. */
function manaKindForAbilities(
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
function asLoopMove<T>(game: SisayGame, play: () => T): T {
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
function piecesState(game: SisayGame): string {
  return loopPieces(game)
    .map((piece) => `${piece.card.name}:${piece.tapped ? 'T' : 'U'}`)
    .sort()
    .join('|');
}

/** What a search for the loops depends on: the turn, our permanents (tapped, summoning sick) and the mana in the
 *  pool. */
function loopPositionKey(game: SisayGame): string {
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

const totalLife = (game: SisayGame) =>
  game.life.reduce((total, life) => total + Math.max(0, life), 0);

interface Position {
  pieces: string;
  mana: number;
  /** The opponents' life. */
  life: number;
  ourLife: number;
  /** The +1/+1 counters on our creatures (Katilda's round). */
  counters: number;
}

const positionOf = (game: SisayGame): Position => ({
  pieces: piecesState(game),
  mana: manaAvailable(game),
  life: totalLife(game),
  ourLife: game.myLife,
  counters: game
    .creatures()
    .reduce((total, creature) => total + Math.max(0, creature.counters), 0),
});

// ================================================================ moves
/** Does a source of this kind make mana of any colour ('A', 'A3', Shang-Chi's 'AA')? */
const makesAnyColour = (kind: string) => /^A(\d+|A)?$/.test(kind);

/** Our three biggest mana sources: those that make two or more of any colour first (Selvala before a bigger Gaea's
 *  Cradle: Mount Doom needs {B}{R}, and the search keeps the first round it finds), then the biggest. */
function biggestManaSources(game: SisayGame): Permanent[] {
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
function movesNow(game: SisayGame): LoopMove[] {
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
function canActivateNow(
  game: SisayGame,
  permanent: Permanent | null,
  abilityName: string,
  chosen: Permanent[] = [],
): boolean {
  const ability = permanent && abilityOfPermanent(game, permanent, abilityName);
  return !!ability && canActivateAbility(game, permanent, ability, chosen);
}

function playMoves(game: SisayGame, moves: LoopMove[]): boolean {
  return moves.every((move) => playMove(game, move));
}

// ================================================================ the search
/** A copy to try moves on, without a log. */
function quietCopy(game: SisayGame): SisayGame {
  const copy = game.clone();
  copy.verbose = false;
  return copy;
}

/** A round from this position, by a search on copies: for 'mana', one that comes back to the same pieces with more
 *  mana (after a setup); for 'damage', one that comes back to the start with the opponents lower. A position is
 *  searched once (SisayGame.roundsFound). */
function findRound(game: SisayGame, goal: Goal): Round | null {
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

/** Ioreth, Marvin and Fleet Captain Christopher Pike (C2m): a round built, not searched (Marvin copies every untap, too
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

/** Runs `play` with the loop pieces kept out of payments. */
function withPiecesKept<T>(game: SisayGame, play: () => T): T {
  const before = game.loopPieceNames;
  game.loopPieceNames = [...loopPieces(game).map((piece) => piece.card.name)];
  try {
    return play();
  } finally {
    game.loopPieceNames = before;
  }
}

// ================================================================ playing it
/** Plays mana rounds until `canPayNow` (on a copy: a damage round, a search). False if it never can. */
function makeManaUntil(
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
function playManaRound(game: SisayGame, manaRound: LoopMove[]): boolean {
  for (let tries = 0; tries < 2; tries++) {
    const before = positionOf(game);
    if (!playMoves(game, manaRound)) return false;
    const after = positionOf(game);
    if (after.pieces === before.pieces) return after.mana > before.mana;
  }
  return false;
}

/** Does this round work from here (tried on a copy)? */
function worksFromHere(game: SisayGame, moves: LoopMove[]): boolean {
  return playMoves(quietCopy(game), moves);
}

/** With endless mana: Sisay fetches the legends she can, one search at a time. */
function searchWithSisay(game: SisayGame, manaRound: LoopMove[]): void {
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

/** Looks for the loops and plays them (the win is then the engine's check). False when there was no endless mana. */
export function goForTheLoops(game: SisayGame): boolean {
  // the planner's look-ahead games skip the loops: the real game always tries them first (the top score), and a
  // search in every look-ahead made games nine times slower
  if (game.inRollout) return false;
  // once per board: without a damage round, playing the mana again changes nothing (and floods the log); the
  // tokens are left out (the Squirrel Treasures make more each round)
  const board = `${game.turn}|${game.battlefield
    .filter((permanent) => !permanent.token)
    .map((permanent) => permanent.card.name)
    .sort()
    .join(',')}`;
  if (game.boardLoopsWerePlayedOn === board) return false;
  fetchLilianaWithTreasures(game);
  const manaRound = findRound(game, 'mana');
  if (!manaRound) return false;
  game.boardLoopsWerePlayedOn = board;
  game.noteIfTheOpponentsAreLockedOut();
  // the interactive goldfish: what the opponents may answer, and their life to put back if they stop the win
  const pieces = loopPieces(game);
  game.loopWinPieceNames = pieces
    .filter((piece) => piece.isCreature)
    .map((piece) => piece.card.name);
  game.loopAbilityPieceNames = pieces.map((piece) => piece.card.name);
  game.podPre = [
    game.life.slice(),
    game.opponentLibrarySizes.slice(),
    game.poison.slice(),
  ];
  withPiecesKept(game, () => {
    if (!playMoves(game, manaRound.setup)) return;
    if (!playManaRound(game, manaRound.repeat)) return;
    game.say('endless mana:', describeMoves(manaRound.repeat));
    searchWithSisay(game, manaRound.repeat);
    if (playDamageRounds(game, manaRound.repeat)) return;
    const supply: ManaSupply = { round: manaRound.repeat };
    if (playBowmastersBlinks(game, supply)) return;
    const hasNewUntappers = addUntappers(game, supply);
    if (hasNewUntappers) {
      // (the new untappers are pieces too, kept out of payments; a mana round that lost a piece is looked for again)
      const isWon = withPiecesKept(game, () => {
        if (!worksFromHere(game, supply.round)) {
          const found = findRound(game, 'mana');
          if (!found || !playMoves(game, found.setup)) return false;
          supply.round = found.repeat;
        }
        return playDamageRounds(game, supply.round);
      });
      if (isWon) return;
    }
    // no damage round: Katilda's endless counters, then the attack (C2k)
    if (withPiecesKept(game, () => playCounterRounds(game, supply))) return;
    playDrawOut(game, manaRound.repeat);
  });
  return true;
}

/** Soultrader out: is Chatterfang the legend that wins? With Liliana out he makes the Treasures endless; without
 *  her, the Treasures may pay Sisay's next search, for her (Pontus's game 3). Tried on a copy of the game. */
export function doesChatterfangStartTheTreasures(
  game: SisayGame,
  chatterfang: CardDef,
): boolean {
  if (
    !game.isOnBattlefield(WARREN_SOULTRADER) ||
    game.isOnBattlefield(CHATTERFANG)
  )
    return false;
  if (game.isOnBattlefield(LILIANA)) return true;
  const copy = quietCopy(game);
  copy.putOntoBattlefield(new Permanent(chatterfang, null, false));
  fetchLilianaWithTreasures(copy);
  return copy.isOnBattlefield(LILIANA);
}

/** Soultrader and Chatterfang out, and enough life and creatures for the Treasures that pay Sisay's search for
 *  Liliana. */
function canTreasuresPayForLiliana(game: SisayGame): boolean {
  if (
    !game.isOnBattlefield(WARREN_SOULTRADER) ||
    !game.isOnBattlefield(CHATTERFANG) ||
    game.isOnBattlefield(LILIANA)
  )
    return false;
  const copy = quietCopy(game);
  fetchLilianaWithTreasures(copy);
  return copy.isOnBattlefield(LILIANA);
}

/** Our life kept when Soultrader pays life for Treasures without Liliana. */
const LIFE_KEPT_FOR_TREASURES = 10;

/** Soultrader and Chatterfang without Liliana: each Squirrel sacrificed is a Treasure for 1 life. Enough of them pay
 *  Sisay's search for Liliana, and then the Treasures cost no life (Pontus, 2026-12-07). */
function fetchLilianaWithTreasures(game: SisayGame): void {
  const sisay = game.sisay();
  if (
    !sisay ||
    game.isOnBattlefield(LILIANA) ||
    !game.isOnBattlefield(WARREN_SOULTRADER) ||
    !game.isOnBattlefield(CHATTERFANG) ||
    !canSisayFetch(game, LILIANA)
  )
    return;
  const canSearch = (position: SisayGame) =>
    canActivateNow(position, position.sisay(), 'search');
  // on a copy first: are there life and Squirrels enough?
  if (!makeTreasuresUntil(quietCopy(game), canSearch)) return;
  makeTreasuresUntil(game, canSearch);
  game.legendToFetch = LILIANA;
  try {
    game.activateAbility(sisay, 'search');
  } finally {
    game.legendToFetch = null;
  }
}

/** Soultrader sacrifices Squirrels for Treasures (1 life each) until `canPayNow`. False if it never can. */
function makeTreasuresUntil(
  game: SisayGame,
  canPayNow: (position: SisayGame) => boolean,
): boolean {
  const soultrader = game.findPermanent(WARREN_SOULTRADER);
  if (!soultrader) return false;
  while (!canPayNow(game)) {
    const squirrel = creatureToSacrificeForTreasure(game, loopPieces(game));
    if (!squirrel || game.myLife <= LIFE_KEPT_FOR_TREASURES) return false;
    if (!game.activateAbility(soultrader, 'treasure', [squirrel])) return false;
  }
  return true;
}

/** The damage rounds: three for real, then the rest shortcut. */
function playDamageRounds(game: SisayGame, manaRound: LoopMove[]): boolean {
  // the damage round is looked for with mana to spare (some mana rounds first, on a copy)
  const withMana = quietCopy(game);
  for (let rounds = 0; rounds < MANA_ROUNDS_BEFORE_DAMAGE_SEARCH; rounds++)
    playMoves(withMana, manaRound);
  const damageRound = findRound(withMana, 'damage');
  if (!damageRound) return false;
  if (damageRound.setup.length) {
    const piecesBeforeSetup = piecesState(withMana);
    const canPlaySetup = () =>
      piecesState(game) === piecesBeforeSetup &&
      worksFromHere(game, [
        ...damageRound.setup,
        ...damageRound.repeat,
        ...manaRound,
      ]);
    if (!makeManaUntil(game, manaRound, canPlaySetup)) return false;
    if (!playMoves(game, damageRound.setup)) return false;
    playMoves(withMana, damageRound.setup);
  }
  // the pieces as the damage round starts (where the mana rounds and the setup leave them)
  const damageRoundStart = piecesState(withMana);
  // Mount Doom's rounds repeat for ever; Deathrite's drain needs an instant or sorcery card each time, so its
  // rounds are all played for real
  const isEndless = damageRound.repeat.some(
    (move) => move.ability === 'damage',
  );
  const roundsForReal = isEndless
    ? DAMAGE_ROUNDS_PLAYED_FOR_REAL
    : MOST_DRAIN_ROUNDS;
  for (let round = 0; round < roundsForReal; round++) {
    if (game.hasWon()) break;
    const before = positionOf(game);
    // with mana to start the next mana round after it (Selvala's {G}: a round that spends it all stops the loop)
    const canPlayRound = () =>
      piecesState(game) === damageRoundStart &&
      worksFromHere(game, [...damageRound.repeat, ...manaRound]);
    if (!makeManaUntil(game, manaRound, canPlayRound)) return false;
    if (!playMoves(game, damageRound.repeat)) return false;
    const after = positionOf(game);
    if (after.pieces !== damageRoundStart || after.life >= before.life)
      return game.hasWon();
  }
  if (game.hasWon() || !isEndless) {
    if (game.hasWon() && !isEndless)
      game.sayHighlight(
        `Deathrite drains: ${describeMoves(damageRound.repeat)}`,
      );
    game.wonWithLoop = game.hasWon();
    return game.wonWithLoop;
  }
  game.sayHighlight(
    `endless Mount Doom: ${describeMoves(damageRound.repeat)}, repeated`,
  );
  game.wonWithLoop = true;
  game.withCardDealingDamage(MOUNT_DOOM, () => {
    for (let i = 0; i < game.life.length; i++)
      if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
  });
  return game.hasWon();
}

// ================================================================ Orcish Bowmasters
const BOWMASTERS_BLINKS_PLAYED_FOR_REAL = 3;

/** With endless mana: Emiel blinks Orcish Bowmasters for ever, 1 damage each time it enters (Pontus, 2026-12-11).
 *  Emiel is fetched or cast if needed, Bowmasters cast from hand. Three blinks for real, then the rest shortcut. */
function playBowmastersBlinks(game: SisayGame, supply: ManaSupply): boolean {
  const inHand = (name: string) => game.hand.find((card) => card.name === name);
  if (!game.isOnBattlefield(ORCISH_BOWMASTERS) && !inHand(ORCISH_BOWMASTERS))
    return false;
  const cast = (name: string) => {
    const card = inHand(name);
    if (!card) return false;
    const cost = game.effectiveCost(card);
    return (
      makeManaFrom(game, supply, () => game.canPay(cost)) && game.castPerm(card)
    );
  };
  if (!game.isOnBattlefield(EMIEL) && !cast(EMIEL))
    fetchWithSisay(game, EMIEL, supply);
  if (!game.isOnBattlefield(EMIEL)) return false;
  if (!game.isOnBattlefield(ORCISH_BOWMASTERS) && !cast(ORCISH_BOWMASTERS))
    return false;
  for (let blinks = 0; blinks < BOWMASTERS_BLINKS_PLAYED_FOR_REAL; blinks++) {
    if (game.hasWon()) break;
    const lifeBefore = totalLife(game);
    const canBlink = () => {
      const bowmasters = game.findPermanent(ORCISH_BOWMASTERS);
      return (
        !!bowmasters &&
        canActivateNow(game, game.findPermanent(EMIEL), 'blink', [bowmasters])
      );
    };
    if (!makeManaFrom(game, supply, canBlink)) return false;
    game.activateAbility(game.findPermanent(EMIEL)!, 'blink', [
      game.findPermanent(ORCISH_BOWMASTERS)!,
    ]);
    if (totalLife(game) >= lifeBefore) return false;
  }
  if (!game.hasWon()) {
    game.sayHighlight(
      'endless Orcish Bowmasters: Emiel blinks it, 1 damage each time, repeated',
    );
    game.withCardDealingDamage(ORCISH_BOWMASTERS, () => {
      for (let i = 0; i < game.life.length; i++)
        if (game.isOpponentAlive(i)) game.damageOpponent(i, game.life[i]);
    });
  }
  game.wonWithLoop = game.hasWon();
  return game.wonWithLoop;
}

// ================================================================ more untappers (C2j)
const BADGERMOLE_CUB = 'Badgermole Cub';
const KATILDA = 'Katilda, Dawnhart Prime';
const NEOFORM = 'Neoform';
const SOUL_CAULDRON = "Agatha's Soul Cauldron";
/** Deadpool's sacrifice ability, on whichever creature has his text box. */
const DEADPOOL_TEXT_SACRIFICE = 'each other player draws';

/** With endless mana and no damage round: more copies of Ioreth's untaps, or Mount Doom as a creature (Pontus's
 *  game 2 and the Discord's lines, 2026-12-07). Deadpool enters as Badgermole Cub, whose earthbend makes Mount Doom
 *  a legendary creature (Ioreth's second untap reaches it); else Ioreth goes to the graveyard (Deadpool takes her
 *  text box and she sacrifices herself with his, or Neoform sacrifices her), Agatha's Soul Cauldron exiles her, and
 *  Katilda's counters give her untaps to each creature. True when the board changed. */
function addUntappers(game: SisayGame, supply: ManaSupply): boolean {
  // Katilda and the Cauldron tap for their own abilities: no payment taps them first
  const before = game.loopPieceNames;
  game.loopPieceNames = [...before, KATILDA, SOUL_CAULDRON];
  try {
    const isDoomACreature = earthbendMountDoom(game, supply);
    const isIorethExiled = exileIorethWithCauldron(game, supply);
    const haveCounters =
      hasIorethInCauldron(game) && putKatildasCounters(game, supply);
    return isDoomACreature || isIorethExiled || haveCounters;
  } finally {
    game.loopPieceNames = before;
  }
}

/** The mana round addUntappers pays with: it may break (Ioreth's text box goes to Deadpool), then another is
 *  looked for. */
interface ManaSupply {
  round: LoopMove[];
}

/** Mana rounds until `canPayNow`; when the round no longer works, the search finds a new one first. */
function makeManaFrom(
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

/** Deadpool enters as Badgermole Cub (it is out): earthbend on Mount Doom. */
function earthbendMountDoom(game: SisayGame, supply: ManaSupply): boolean {
  const mountDoom = game.findPermanent(MOUNT_DOOM);
  if (!mountDoom || mountDoom.isCreature) return false;
  if (!game.isOnBattlefield(BADGERMOLE_CUB)) return false;
  if (!bringDeadpoolAs(game, BADGERMOLE_CUB, supply)) return false;
  return mountDoom.isCreature;
}

/** Deadpool enters (fetched by Sisay, or cast from hand) with this creature's text box. */
function bringDeadpoolAs(
  game: SisayGame,
  name: string,
  supply: ManaSupply,
): boolean {
  game.textBoxForDeadpool = name;
  try {
    const deadpoolInHand = game.hand.find((card) => card.name === DEADPOOL);
    if (deadpoolInHand) {
      const cost = game.effectiveCost(deadpoolInHand);
      return (
        makeManaFrom(game, supply, () => game.canPay(cost)) &&
        game.castPerm(deadpoolInHand)
      );
    }
    return fetchWithSisay(game, DEADPOOL, supply);
  } finally {
    game.textBoxForDeadpool = null;
  }
}

/** Sisay fetches this legend, with mana rounds to pay for her search. */
function fetchWithSisay(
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

/** Has the Cauldron exiled Ioreth? */
function hasIorethInCauldron(game: SisayGame): boolean {
  return game.battlefield.some((permanent) =>
    permanent.cardsExiledWithIt?.some((card) => card.name === IORETH),
  );
}

/** Ioreth into the graveyard (Deadpool's text box, else Neoform), then the Cauldron exiles her. */
function exileIorethWithCauldron(game: SisayGame, supply: ManaSupply): boolean {
  if (hasIorethInCauldron(game) || !game.isOnBattlefield(IORETH)) return false;
  if (!game.isOnBattlefield(SOUL_CAULDRON))
    fetchWithSisay(game, SOUL_CAULDRON, supply);
  const cauldron = game.findPermanent(SOUL_CAULDRON);
  if (!cauldron || cauldron.tapped) return false;
  if (!putIorethInGraveyard(game, supply)) return false;
  const counterTarget = creatureForIorethsCounter(game);
  return (
    game.activateAbility(
      cauldron,
      'exile',
      counterTarget ? [counterTarget] : [],
    ) && hasIorethInCauldron(game)
  );
}

/** Deadpool takes Ioreth's text box and she sacrifices herself with his ({3}); else Neoform sacrifices her. */
function putIorethInGraveyard(game: SisayGame, supply: ManaSupply): boolean {
  const isInGraveyard = () =>
    game.graveyard.some((card) => card.name === IORETH);
  const canBringDeadpool =
    game.hand.some((card) => card.name === DEADPOOL) ||
    canSisayFetch(game, DEADPOOL);
  if (canBringDeadpool && bringDeadpoolAs(game, IORETH, supply)) {
    const ioreth = game.findPermanent(IORETH);
    const canSacrifice = () =>
      canActivateNow(game, game.findPermanent(IORETH), DEADPOOL_TEXT_SACRIFICE);
    if (ioreth && makeManaFrom(game, supply, canSacrifice))
      game.activateAbility(ioreth, DEADPOOL_TEXT_SACRIFICE);
    return isInGraveyard();
  }
  const neoform = game.hand.find((card) => card.name === NEOFORM);
  const ioreth = game.findPermanent(IORETH);
  if (!neoform || !ioreth) return false;
  const cost = game.effectiveCost(neoform);
  if (!makeManaFrom(game, supply, () => game.canPay(cost, true))) return false;
  game.castInstantOrSorceryChoosing(neoform, ioreth);
  return isInGraveyard();
}

/** The Cauldron's counter: a legend with no loop ability (so it becomes a new untapper), Sisay last. */
function creatureForIorethsCounter(game: SisayGame): Permanent | null {
  const legends = game
    .creatures()
    .filter(
      (creature) =>
        creature.card.types.has('legendary') &&
        creature.counters <= 0 &&
        loopAbilitiesOf(game, creature).length === 0,
    );
  return (
    legends.find((creature) => creature.card.name !== SISAY) ??
    legends[0] ??
    null
  );
}

/** How many counters "endless" counters are when the rounds are shortcut. */
const ENDLESS_COUNTERS = 1000;
const COUNTER_ROUNDS_PLAYED_FOR_REAL = 3;

/** Katilda's counters for ever (Pontus, 2026-12-07): her ability untapped by Ioreth's copies (she is a legendary
 *  creature, so Ioreth and Marvin taking turns is enough). Three rounds for real, then each creature gets
 *  ENDLESS_COUNTERS; the attack (combat, Samut's haste) does the rest. True when the counters were made. */
function playCounterRounds(game: SisayGame, supply: ManaSupply): boolean {
  if (!game.isOnBattlefield(KATILDA)) return false;
  if (!worksFromHere(game, supply.round)) {
    const found = findRound(game, 'mana');
    if (!found || !playMoves(game, found.setup)) return false;
    supply.round = found.repeat;
  }
  const manaRound = supply.round;
  game.isLookingForCounters = true;
  const before = game.loopPieceNames;
  game.loopPieceNames = [...before, KATILDA];
  try {
    const withMana = quietCopy(game);
    for (let rounds = 0; rounds < MANA_ROUNDS_BEFORE_DAMAGE_SEARCH; rounds++)
      playMoves(withMana, manaRound);
    const counterRound = findRound(withMana, 'counters');
    if (!counterRound) return false;
    if (!playMoves(game, counterRound.setup)) return false;
    for (let round = 0; round < COUNTER_ROUNDS_PLAYED_FOR_REAL; round++) {
      const canPlayRound = () =>
        worksFromHere(game, [...counterRound.repeat, ...manaRound]);
      if (!makeManaUntil(game, manaRound, canPlayRound)) return false;
      const countersBefore = positionOf(game).counters;
      if (!playMoves(game, counterRound.repeat)) return false;
      if (positionOf(game).counters <= countersBefore) return false;
    }
    for (const creature of game.creatures())
      game.addCounters(creature, ENDLESS_COUNTERS);
    game.sayHighlight(
      `endless +1/+1 counters: ${describeMoves(counterRound.repeat)}, repeated`,
    );
    game.madeEndlessCounters = true;
    return true;
  } finally {
    game.isLookingForCounters = false;
    game.loopPieceNames = before;
  }
}

/** Katilda (fetched if needed) puts a +1/+1 counter on each creature: each gets the Cauldron's Ioreth. */
function putKatildasCounters(game: SisayGame, supply: ManaSupply): boolean {
  if (!game.isOnBattlefield(KATILDA)) fetchWithSisay(game, KATILDA, supply);
  const katilda = game.findPermanent(KATILDA);
  if (!katilda) return false;
  const canActivate = () =>
    canActivateNow(game, game.findPermanent(KATILDA), COUNTERS);
  if (!makeManaFrom(game, supply, canActivate)) return false;
  return game.activateAbility(katilda, COUNTERS);
}

// ================================================================ the Deadpool draw-out
const DRAW_ROUNDS_PLAYED_FOR_REAL = 3;
const DEADPOOL_SACRIFICE = 'each other player draws';
/** The legends that stop the opponents' spells, fetched by Sisay when no Silence effect is at hand. */
const SILENCE_LEGENDS = ['Lavinia, Azorius Renegade', 'Teferi, Time Raveler'];

/** With endless mana and no damage round: the Deadpool draw-out under a Silence effect. False when it can't be
 *  played (a piece missing, no Silence effect, the mana short of a colour). */
export function playDrawOut(game: SisayGame, manaRound: LoopMove[]): boolean {
  if (game.inArena()) return false;
  fetchDrawOutPieces(game, manaRound);
  const emiel = game.findPermanent(EMIEL);
  if (!emiel || !game.findPermanent(DEADPOOL) || !game.sisay()) return false;
  if (!useSilenceEffect(game, manaRound)) return false;
  for (let round = 0; round < DRAW_ROUNDS_PLAYED_FOR_REAL; round++) {
    if (game.hasWon()) return true;
    if (!playDrawRound(game, manaRound)) return false;
  }
  game.sayHighlight(
    'endless Deadpool draws: Emiel blinks Deadpool, Sisay sacrifices herself with his text and is cast again, repeated',
  );
  game.wonWithLoop = true;
  game.wonWithDrawOut = true;
  game.eachOpponentDraws(Math.max(...game.opponentLibrarySizes));
  return game.hasWon();
}

/** Sisay fetches what the draw-out lacks: Emiel, a legend that silences (when no Silence effect is at hand), then
 *  Deadpool last (his exchange would cost Sisay her search); a Deadpool in hand is cast instead. */
function fetchDrawOutPieces(game: SisayGame, manaRound: LoopMove[]): void {
  const wanted: string[] = [];
  if (!game.isOnBattlefield(EMIEL)) wanted.push(EMIEL);
  if (!hasSilenceEffect(game)) {
    const legend = SILENCE_LEGENDS.find((name) => canSisayFetch(game, name));
    if (legend) wanted.push(legend);
  }
  const deadpoolInHand = game.hand.find((card) => card.name === DEADPOOL);
  if (!game.isOnBattlefield(DEADPOOL) && !deadpoolInHand) wanted.push(DEADPOOL);
  for (const name of wanted) {
    if (!canSisayFetch(game, name)) return;
    const canPay = () => canActivateNow(game, game.sisay(), 'search');
    if (!makeManaUntil(game, manaRound, canPay)) return;
    game.legendToFetch = name;
    try {
      game.activateAbility(game.sisay()!, 'search');
    } finally {
      game.legendToFetch = null;
    }
  }
  if (deadpoolInHand && game.hand.includes(deadpoolInHand)) {
    const cost = game.effectiveCost(deadpoolInHand);
    if (makeManaUntil(game, manaRound, () => game.canPay(cost)))
      game.castPerm(deadpoolInHand);
  }
}

/** Is this legend in our library, and can Sisay (with her search) find it now? */
function canSisayFetch(game: SisayGame, name: string): boolean {
  const sisay = game.sisay();
  const card = game.library.find((candidate) => candidate.name === name);
  return (
    !!sisay &&
    !!card &&
    game.sisayCanSearch() &&
    card.manaValue < game.power(sisay)
  );
}

/** A Silence effect out, or one in hand. */
function hasSilenceEffect(game: SisayGame): boolean {
  return (
    SILENCE_PERMANENTS.some((name) => game.isOnBattlefield(name)) ||
    game.hand.some((card) => SILENCE_SPELLS.includes(card.name))
  );
}

/** Puts a Silence effect in place for the turn: one out already works (Ranger-Captain is sacrificed), else a spell
 *  from hand is cast. False when there is none. */
function useSilenceEffect(game: SisayGame, manaRound: LoopMove[]): boolean {
  const ranger = game.findPermanent(RANGER_CAPTAIN);
  const otherOut = SILENCE_PERMANENTS.find(
    (name) => name !== RANGER_CAPTAIN && game.isOnBattlefield(name),
  );
  if (otherOut) {
    game.say(otherOut, 'stops the opponents casting spells');
    return true;
  }
  if (ranger) {
    game.sacrifice(ranger);
    game.say(RANGER_CAPTAIN, ": the opponents can't cast noncreature spells");
    return true;
  }
  const spell = game.hand.find((card) => SILENCE_SPELLS.includes(card.name));
  if (!spell) return false;
  const cost = game.effectiveCost(spell);
  if (!makeManaUntil(game, manaRound, () => game.canPay(cost, true)))
    return false;
  return game.castInstantOrSorcery(spell);
}

/** One round: Deadpool's text onto Sisay (Emiel blinks him) unless she has it, her sacrifice, then she is cast again.
 *  False unless each opponent drew one and Sisay is back. */
function playDrawRound(game: SisayGame, manaRound: LoopMove[]): boolean {
  const librariesBefore = game.opponentLibrarySizes.slice();
  const pay = (cost: Cost) =>
    makeManaUntil(game, manaRound, () => game.canPay(cost, true));
  const payAbility = (
    permanent: Permanent,
    abilityName: string,
    chosen: Permanent[] = [],
  ) =>
    makeManaUntil(game, manaRound, () =>
      canActivateNow(game, permanent, abilityName, chosen),
    );
  if (game.sisay()?.textBoxOf?.name !== DEADPOOL) {
    const emiel = game.findPermanent(EMIEL);
    const deadpool = game.findPermanent(DEADPOOL);
    if (!emiel || !deadpool || !payAbility(emiel, 'blink', [deadpool]))
      return false;
    game.isDeadpoolExchangingWithSisay = true;
    try {
      game.activateAbility(emiel, 'blink', [deadpool]);
    } finally {
      game.isDeadpoolExchangingWithSisay = false;
    }
  }
  const sisay = game.sisay();
  if (sisay?.textBoxOf?.name !== DEADPOOL) return false;
  if (!payAbility(sisay, DEADPOOL_SACRIFICE)) return false;
  if (!game.activateAbility(sisay, DEADPOOL_SACRIFICE)) return false;
  const sisayCard = game.command.find((card) => card.name === SISAY);
  if (!sisayCard) return false;
  if (!pay(game.commanderCost(sisayCard, game.effectiveCost(sisayCard))))
    return false;
  if (!game.castPerm(sisayCard, true)) return false;
  return game.opponentLibrarySizes.every(
    (size, i) => !game.isOpponentAlive(i) || size < librariesBefore[i],
  );
}

function describeMoves(moves: LoopMove[]): string {
  return moves
    .map((move) => {
      const targets = [...move.targets, move.untapOnEnter ?? '']
        .filter(Boolean)
        .join(', ');
      return `${move.source} ${move.ability}${targets ? ` (${targets})` : ''}`;
    })
    .join(', then ');
}
