/**
 * The Hullbreaker Horror loop (primer: backup 2). With Hullbreaker Horror out, every spell we cast returns a permanent:
 * the trigger (GaleDoomsdayMillGame.ownPermanentToReturnWithHullbreaker, the engine's hook) taps Sol Ring or Mana Vault
 * for its mana and returns it, and recasting it (one mana) returns the other. Each recast nets mana, so the mana is
 * endless and each cast is storm for Brain Freeze. Brain Freeze mills us first when Thassa's Oracle is in hand (then
 * Oracle wins with the library gone), else it mills every opponent out.
 *
 * The loop is played on a copy of the game first; it is played for real only when the copy wins.
 */
import { Candidate, Permanent } from '../../../engine/game/game-types';
import { CardDef } from '../../../engine/cards/cards';
import {
  BRAIN_FREEZE,
  COMBO_SCORE,
  THASSAS_ORACLE,
} from '../../../engine/game/oracle-combo-deck';
import type { GaleDoomsdayMillGame } from './game';
import { isWinAllowedNow } from './win-timing';

export const HULLBREAKER_HORROR = 'Hullbreaker Horror';
const LOOP_ROCKS = ['Sol Ring', 'Mana Vault'];
const MOST_LOOP_CASTS = 300;
/** Brain Freeze mills three per copy: a few copies more than the libraries need. */
const SPARE_MILL_COPIES = 3;
const MILL_PER_COPY = 3;
const BLUE_NEEDED_TO_MILL_OPPONENTS = 1;
const BLUE_NEEDED_TO_MILL_US = 3; // Brain Freeze {U}, Thassa's Oracle {U}{U}

/** The rock the trigger returns: one of ours in the loop, tapped for its mana first when it is not tapped yet. */
export function rockToReturnInTheLoop(
  game: GaleDoomsdayMillGame,
): Permanent | null {
  const rocks = game.battlefield.filter((permanent) =>
    LOOP_ROCKS.includes(permanent.card.name),
  );
  const rock = rocks.find((other) => other.tapped) ?? rocks[0];
  if (rock && !rock.tapped) game.tap(rock, 'N');
  return rock ?? null;
}

function isLoopPieceReachable(game: GaleDoomsdayMillGame, name: string) {
  return (
    game.isOnBattlefield(name) || game.hand.some((card) => card.name === name)
  );
}

export function hullbreakerLoopCandidates(
  game: GaleDoomsdayMillGame,
): Candidate[] {
  const hullbreaker = game.hand.find(
    (card) => card.name === HULLBREAKER_HORROR,
  );
  const hasBrainFreeze = game.hand.some((card) => card.name === BRAIN_FREEZE);
  if (
    !hullbreaker ||
    !hasBrainFreeze ||
    !LOOP_ROCKS.every((name) => isLoopPieceReachable(game, name)) ||
    !isWinAllowedNow(game)
  )
    return [];
  return [
    {
      score: COMBO_SCORE,
      cost: game.effectiveCost(hullbreaker),
      isInstantOrSorcery: false,
      isPaidInItsAction: true,
      action: () => {
        const millsUs = loopThatWins(game);
        return millsUs !== null && playHullbreakerLoop(game, millsUs);
      },
    },
  ];
}

/** Which way the loop wins on a copy of the game (true: mills us for Oracle), or null when neither does. */
function loopThatWins(game: GaleDoomsdayMillGame): boolean | null {
  for (const millsUs of [true, false]) {
    if (millsUs && !game.oracleInHand()) continue;
    const copy = game.clone();
    copy.verbose = false;
    copy.inRollout = true;
    if (playHullbreakerLoop(copy, millsUs) && copy.hasWon()) return millsUs;
  }
  return null;
}

/** Sources that can make {U} and are not the loop's (kept untapped for Brain Freeze and Oracle). */
function blueSources(game: GaleDoomsdayMillGame): Permanent[] {
  return game.battlefield.filter((permanent) => {
    if (permanent.tapped || LOOP_ROCKS.includes(permanent.card.name))
      return false;
    const kind = game.manaSourceKind(permanent) ?? '';
    return (
      kind === 'U' ||
      kind === 'A' ||
      (/^[WUBRG]{2}$/.test(kind) && kind.includes('U'))
    );
  });
}

/** The cheapest spell in hand that is not a piece of the win: it starts the loop when both rocks are out. */
function castLoopStarter(game: GaleDoomsdayMillGame): boolean {
  const isPiece = (card: CardDef) =>
    card.name === BRAIN_FREEZE ||
    card.name === THASSAS_ORACLE ||
    card.name === HULLBREAKER_HORROR ||
    LOOP_ROCKS.includes(card.name);
  const starters = game.hand
    .filter(
      (card) =>
        card.land === null &&
        !isPiece(card) &&
        game.canPay(game.effectiveCost(card), card.isInstantOrSorcery),
    )
    .sort(
      (first, second) =>
        game.effectiveCost(first).manaValue -
        game.effectiveCost(second).manaValue,
    );
  const starter = starters[0];
  if (!starter) return false;
  return starter.isInstantOrSorcery
    ? game.castInstantOrSorcery(starter)
    : game.castPermanent(starter);
}

function millNeeded(game: GaleDoomsdayMillGame, millsUs: boolean): number {
  if (millsUs) return game.library.length;
  return game.opponentLibrarySizes.reduce(
    (total, size, slot) => total + (game.isOpponentAlive(slot) ? size : 0),
    0,
  );
}

/** Hullbreaker Horror, the loop, Brain Freeze (and Thassa's Oracle when it mills us). True when it was all cast. */
export function playHullbreakerLoop(
  game: GaleDoomsdayMillGame,
  millsUs: boolean,
): boolean {
  const hullbreaker = game.hand.find(
    (card) => card.name === HULLBREAKER_HORROR,
  );
  if (!hullbreaker) return false;
  if (!game.castAsTheStartOfOurWin(() => game.castPermanent(hullbreaker)))
    return false;
  if (!game.isOnBattlefield(HULLBREAKER_HORROR)) return true; // (cast, answered)
  const reserved = blueSources(game).slice(
    0,
    millsUs ? BLUE_NEEDED_TO_MILL_US : BLUE_NEEDED_TO_MILL_OPPONENTS,
  );
  if (reserved.length < (millsUs ? BLUE_NEEDED_TO_MILL_US : 1)) return false;
  for (const source of reserved) source.tapped = true;
  game.isHullbreakerLoopActive = true;
  try {
    runLoopUntilStormIsEnough(game, millsUs);
  } finally {
    game.isHullbreakerLoopActive = false;
    for (const source of reserved) source.tapped = false;
  }
  return castBrainFreezeAndFinish(game, millsUs);
}

function runLoopUntilStormIsEnough(
  game: GaleDoomsdayMillGame,
  millsUs: boolean,
): void {
  const copiesNeeded =
    Math.ceil(millNeeded(game, millsUs) / MILL_PER_COPY) + SPARE_MILL_COPIES;
  for (let cast = 0; cast < MOST_LOOP_CASTS; cast++) {
    if (game.spellsCast >= copiesNeeded) return;
    const rock = LOOP_ROCKS.map((name) =>
      game.hand.find((card) => card.name === name),
    ).find(
      (card): card is CardDef =>
        card !== undefined && game.canPay(game.effectiveCost(card)),
    );
    const isCast = rock ? game.castPermanent(rock) : castLoopStarter(game);
    if (!isCast) return;
  }
}

function castBrainFreezeAndFinish(
  game: GaleDoomsdayMillGame,
  millsUs: boolean,
): boolean {
  const brainFreeze = game.hand.find((card) => card.name === BRAIN_FREEZE);
  if (!brainFreeze) return false;
  game.breachLoopMillsUs = millsUs;
  try {
    if (
      !game.castAsTheStartOfOurWin(() => game.castInstantOrSorcery(brainFreeze))
    )
      return false;
  } finally {
    game.breachLoopMillsUs = false;
  }
  if (millsUs) {
    const oracle = game.oracleInHand();
    if (!oracle || game.library.length > 0) return false;
    game.oracleCameBy = 'cast';
    return game.castPermanent(oracle);
  }
  if (game.countOpponentsAlive() === 0) game.hasMilledOpponentsOut = true;
  return true;
}
