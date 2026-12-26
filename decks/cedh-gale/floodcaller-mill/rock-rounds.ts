/**
 * One round of a loop: a cheap artifact is returned to our hand and cast again, one more spell cast each time.
 *   - Valley Floodcaller with Banishing Knack: it taps to return the artifact, and casting that untaps it.
 *   - Hullbreaker Horror: casting one artifact returns the other.
 * The artifact is tapped for its mana before it is returned, so some gain mana each round (LOOP_ROCKS).
 */
import { CardDef } from '../../../engine/cards/cards';
import { RETURN_NONLAND_PERMANENT } from '../../../engine/card-rules/banishing-knack';
import { Permanent } from '../../../engine/game/game-types';
import {
  COLOURING_ROCKS,
  FLOODCALLER_PIECES,
  HULLBREAKER_HORROR,
  LOOP_ROCKS,
  VALLEY_FLOODCALLER,
} from './cards';
import type { GaleFloodcallerMillGame } from './game';
import { cardInHand } from './gale-casts';

const MANA_TO_CAST_A_COLOURING_ROCK = 3;
const ROUNDS_TO_COLOUR_A_MANA = 3;

export interface RockLoop {
  /** The creature that returns the artifacts. */
  creature: typeof VALLEY_FLOODCALLER | typeof HULLBREAKER_HORROR;
  /** One artifact with the Floodcaller, two with Hullbreaker Horror. */
  rocks: string[];
}

/** The blue and black mana the pool should hold; what comes after that is of any type. */
export interface ColouredMana {
  blue: number;
  black: number;
}

/** Our Floodcaller with the ability to return a permanent, able to use it, or undefined. */
export const floodcallerWithKnack = (
  game: GaleFloodcallerMillGame,
): Permanent | undefined =>
  game.battlefield.find(
    (permanent) =>
      permanent.card.name === VALLEY_FLOODCALLER &&
      !permanent.sick &&
      permanent.untilEndOfTurn?.abilities?.some(
        (ability) => ability.name === RETURN_NONLAND_PERMANENT,
      ),
  );

const isReachable = (game: GaleFloodcallerMillGame, name: string): boolean =>
  !!cardInHand(game, name) || game.isOnBattlefield(name);

/** The artifacts for a loop on our battlefield or in our hand, the best first. */
export const loopRocksAtHand = (game: GaleFloodcallerMillGame): string[] =>
  LOOP_ROCKS.filter((name) => isReachable(game, name));

export const manaInPool = (game: GaleFloodcallerMillGame): number =>
  Object.values(game.pool).reduce((total, amount) => total + amount, 0);

const makesColour = (
  game: GaleFloodcallerMillGame,
  permanent: Permanent,
  colour: 'U' | 'B',
): boolean => {
  const kind = game.manaSourceKind(permanent) ?? '';
  return kind === 'A' || (kind.includes(colour) && /^[WUBRG/]+$/.test(kind));
};

export const makesBlue = (
  game: GaleFloodcallerMillGame,
  permanent: Permanent,
): boolean => makesColour(game, permanent, 'U');

function tapForItsMana(
  game: GaleFloodcallerMillGame,
  rock: Permanent,
  wanted: ColouredMana,
): void {
  if (
    rock.tapped ||
    game.isExpendableManaSource(rock) ||
    game.manaSourceKind(rock) === null
  )
    return;
  const isBlueWanted = game.pool.U < wanted.blue && makesBlue(game, rock);
  const isBlackWanted =
    game.pool.B < wanted.black && makesColour(game, rock, 'B');
  const isBlue = isBlueWanted || (!isBlackWanted && makesBlue(game, rock));
  game.tap(rock, isBlue ? 'U' : isBlackWanted ? 'B' : 'N');
}

function castRock(game: GaleFloodcallerMillGame, name: string): boolean {
  const card = cardInHand(game, name);
  return !!card && game.castPermanent(card) && game.isOnBattlefield(card.name);
}

/** The Floodcaller taps to return this permanent; we cast it again, which untaps the Floodcaller. */
export function recastWithFloodcaller(
  game: GaleFloodcallerMillGame,
  name: string,
  wanted: ColouredMana,
): boolean {
  const rock = game.findPermanent(name);
  if (rock) {
    const floodcaller = floodcallerWithKnack(game);
    if (!floodcaller) return false;
    tapForItsMana(game, rock, wanted);
    if (!game.activateAbility(floodcaller, RETURN_NONLAND_PERMANENT, [rock]))
      return false;
  }
  return castRock(game, name);
}

/** The cheapest card in hand that no win needs: Hullbreaker Horror's trigger needs a spell when both artifacts are
 *  out. */
function castAnySpell(game: GaleFloodcallerMillGame): boolean {
  const isNeeded = (card: CardDef) =>
    FLOODCALLER_PIECES.includes(card.name) || game.isHeldPieceOfOurWin(card);
  const [starter] = game.hand
    .filter(
      (card) =>
        card.land === null &&
        !isNeeded(card) &&
        game.canPay(game.effectiveCost(card), card.isInstantOrSorcery),
    )
    .sort(
      (first, second) =>
        game.effectiveCost(first).manaValue -
        game.effectiveCost(second).manaValue,
    );
  if (!starter) return false;
  return starter.isInstantOrSorcery
    ? game.castInstantOrSorcery(starter)
    : game.castPermanent(starter);
}

function recastWithHullbreaker(
  game: GaleFloodcallerMillGame,
  rocks: string[],
  wanted: ColouredMana,
): boolean {
  if (!game.isOnBattlefield(HULLBREAKER_HORROR)) return false;
  for (const name of rocks) {
    const rock = game.findPermanent(name);
    if (rock) tapForItsMana(game, rock, wanted);
  }
  const inHand = rocks.find((name) => cardInHand(game, name));
  return inHand ? castRock(game, inHand) : castAnySpell(game);
}

/** One more round of the loop. False when it can't go on. */
export const playRound = (
  game: GaleFloodcallerMillGame,
  loop: RockLoop,
  wanted: ColouredMana,
): boolean =>
  loop.creature === VALLEY_FLOODCALLER
    ? recastWithFloodcaller(game, loop.rocks[0], wanted)
    : recastWithHullbreaker(game, loop.rocks, wanted);

/** The pool's colourless mana becomes blue or black, a mana at a time. False when we can't, or need no more. */
export function makeColouredMana(
  game: GaleFloodcallerMillGame,
  loop: RockLoop,
  wanted: ColouredMana,
): boolean {
  const colouredManaNow = () =>
    Math.min(game.pool.U, wanted.blue) + Math.min(game.pool.B, wanted.black);
  const colouredManaBefore = colouredManaNow();
  if (
    colouredManaBefore === wanted.blue + wanted.black ||
    manaInPool(game) < MANA_TO_CAST_A_COLOURING_ROCK
  )
    return false;
  for (const rock of COLOURING_ROCKS) {
    if (loop.rocks.includes(rock) || !isReachable(game, rock)) continue;
    const colouringLoop: RockLoop = {
      creature: loop.creature,
      rocks: [rock, loop.rocks[0]].slice(0, loop.rocks.length),
    };
    game.loopBeingPlayed = colouringLoop;
    // (its first round may only put the artifact out)
    for (let round = 0; round < ROUNDS_TO_COLOUR_A_MANA; round++) {
      if (!playRound(game, colouringLoop, wanted)) break;
      if (colouredManaNow() > colouredManaBefore) break;
    }
    game.loopBeingPlayed = loop;
    if (colouredManaNow() > colouredManaBefore) return true;
  }
  return false;
}
